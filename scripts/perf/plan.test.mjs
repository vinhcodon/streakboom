// node --test "scripts/perf/*.test.mjs"   The segment plan (plan.mjs) and the scenario files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validate, steps, launchSeconds, segment, SEGMENT_MAX_MIN, COST, PAD } from "./plan.mjs";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "scenarios");
const load = (f) => JSON.parse(readFileSync(join(DIR, f), "utf8"));
const base = { name: "x", env: {}, warmupSec: 30, commandGapSec: 5 };

test("every scenario file is valid and says which build it measures", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const s = load(f);
    assert.deepEqual(validate(s), [], f);
    assert.ok(["t5", "baseline"].includes(s.build), `${f}: build`);
  }
});

test("the T5 scenario on the T4 build: a visit is invite, talk, Paws home with the box open, the close, then solo idle; five whole visits; every move checked", () => {
  const s = load("t5-duo.json");
  const st = steps(s);
  const phases = [...new Set(st.filter((x) => x.kind === "interval").map((x) => x.phase))];
  assert.deepEqual(phases, ["1_solo_idle", "2_visit_idle", "3_visit_talk", "4_box_open_paws_gone", "5a_closed_kept", "5b_after_destroy", "6a_repeat_visit", "6b_repeat_paws_gone", "6c_repeat_after_close", "7_teardown"]);
  const cmds = st.filter((x) => x.kind === "cmd");
  for (const c of ["pawsinvite", "pawsleave", "boxclose"]) assert.equal(cmds.filter((x) => x.cmd === c).length, 6, `${c}: one visit, then five`);
  assert.ok(cmds.every((c) => c.expect), "every command that moves Paws or the box waits for the program's own line");
  // each visit is the same cycle, in order: never a leave without an invitation, never a close before Paws has gone home
  const seq = cmds.map((c) => c.cmd).join(" ");
  assert.equal(seq, Array(6).fill("pawsinvite pawsleave boxclose").join(" "));
  assert.deepEqual(st.filter((x) => x.phase === "6c_repeat_after_close").map((x) => x.label), ["1.1", "2.1", "3.1", "4.1", "5.1"]);
  assert.equal(load("t5-repeats.json").phases[1].phases.map((p) => p.commands[0].cmd).join(" "), "pawsinvite pawsleave boxclose", "the optional segment repeats the same visit");
  // ADR-0203 (C1 on #9): the destroy 45 s after the first close falls between 5a and 5b with a margin on both sides, at the planner's own costs
  const i = st.findIndex((x) => x.kind === "cmd" && x.cmd === "boxclose");
  let t = 0, end5a = 0, start5b = 0;
  for (const x of st.slice(i + 1)) {
    if (x.kind === "interval" && x.phase === "5b_after_destroy" && !start5b) start5b = t;
    t += x.kind === "cmd" ? COST.commandS : x.kind === "wait" ? x.sec : x.sec + COST.intervalOverheadS;
    if (x.kind === "interval" && x.phase === "5a_closed_kept") end5a = t;
    if (x.kind === "interval" && x.phase === "6a_repeat_visit") break;
  }
  assert.ok(end5a <= 45 - 5 && start5b >= 45 + 5, `5a ends ${end5a} s and 5b starts ${start5b} s after the close: the 45 s destroy needs 5 s on each side`);
});

test("validate names the problems", () => {
  assert.deepEqual(validate({ ...base, phases: [{ name: "a", intervals: 1, intervalSec: 15 }] }), []);
  const p = validate({ ...base, env: { API_KEY: "x" }, warmupSec: 5, phases: [
    { name: "a", intervals: 0, intervalSec: 5, commands: ["press:tray"], during: ["type:@paws hi", "b", "c", "d"] },
    { name: "a", intervals: 1, intervalSec: 15, commands: [{ cmd: "x", expect: "(" }] },
  ] });
  for (const re of [/no key/, /warm-up/, /intervals must/, /at least 10 s/, /'press:tray' moves Paws and needs an expect/, /'type:@paws hi' moves Paws; put it in commands/, /do not fit/, /unique/, /not a pattern/]) {
    assert.ok(p.some((x) => re.test(x)), `${re}: ${p.join(" | ")}`);
  }
  assert.ok(validate({ ...base, phases: [{ group: "g", repeat: 0, phases: [] }] }).length >= 2);
});

test("steps expand groups in order with cycle labels, and a string command has no expect", () => {
  const s = { ...base, phases: [
    { name: "a", commands: ["dump"], settleSec: 2, intervals: 2, intervalSec: 10 },
    { group: "g", repeat: 2, phases: [{ name: "b", intervals: 1, intervalSec: 10 }, { name: "c", settleSec: 3, intervals: 1, intervalSec: 10 }] },
  ] };
  const st = steps(s);
  assert.deepEqual(st.map((x) => x.kind === "interval" ? `${x.phase}:${x.label}` : x.kind), ["cmd", "wait", "a:1", "a:2", "b:1.1", "wait", "c:1.1", "b:2.1", "wait", "c:2.1"]);
  assert.equal(st[0].expect, "");
});

test("the time budget: launch seconds, padding, and the 85-minute limit of ADR-0192", () => {
  const s = { ...base, phases: [{ name: "a", commands: ["dump"], settleSec: 4, intervals: 2, intervalSec: 10 }] };
  assert.equal(launchSeconds(s), COST.startS + 30 + COST.stopS + COST.commandS + 4 + 2 * (10 + COST.intervalOverheadS));
  const seg = segment([{ scenario: s, launches: 3 }]);
  assert.equal(seg.minutes, Math.ceil(((COST.runOverheadS + 3 * launchSeconds(s)) * PAD) / 60));
  assert.equal(seg.needLeaseMinutes, seg.minutes + 3);
  assert.equal(seg.fits, true);
  const long = { ...base, phases: [{ name: "a", intervals: 400, intervalSec: 15 }] };
  assert.equal(segment([{ scenario: long, launches: 1 }]).fits, false);
  assert.equal(SEGMENT_MAX_MIN, 85);
});

test("the planned T5 segments fit in one booked slot each", () => {
  const seg1 = segment([{ scenario: load("baseline-solo.json"), launches: 3 }, { scenario: load("t5-duo.json"), launches: 3 }, { scenario: load("baseline-solo.json"), launches: 3 }]);
  assert.ok(seg1.fits && seg1.needLeaseMinutes <= 90, JSON.stringify(seg1));
  const seg2 = segment([{ scenario: load("t5-repeats.json"), launches: 2 }]);
  assert.ok(seg2.fits && seg2.needLeaseMinutes <= 90, JSON.stringify(seg2));
});

test("every T5 scenario starts as a returning user and needs the build that logs its cards (C1, 2026-12-24)", () => {
  for (const f of ["baseline-solo.json", "t5-duo.json", "t5-repeats.json"]) {
    const s = load(f);
    assert.equal(s.seedPet, "returning", f);
    assert.equal(s.startLine, "^panel log on$", f);
    assert.deepEqual(validate(s), [], f);
  }
  assert.ok(validate({ ...load("t5-duo.json"), seedPet: "seed.json" }).some((x) => /seedPet/.test(x)), "only the shared helper");
  assert.ok(validate({ ...load("t5-duo.json"), startLine: "(" }).some((x) => /startLine/.test(x)));
});

test("a baseline switches the duo off explicitly, since 0.12.0 has it on without a variable (ADR-0205)", () => {
  assert.equal(load("baseline-solo.json").env.STREAKBOOM_DUO, "0");
  assert.deepEqual(validate(load("baseline-solo.json")), []);
  assert.ok(validate({ ...base, build: "baseline", phases: [{ name: "a", intervals: 1, intervalSec: 10 }] }).some((x) => x.includes("STREAKBOOM_DUO")), "a baseline without it is refused");
  assert.ok(validate({ ...base, build: "baseline", env: { STREAKBOOM_DUO: "1" }, phases: [{ name: "a", intervals: 1, intervalSec: 10 }] }).some((x) => x.includes("STREAKBOOM_DUO")), "a baseline with the duo on is refused");
  for (const f of ["t5-duo.json", "t5-repeats.json"]) assert.equal(load(f).env.STREAKBOOM_DUO, "1", f);
});
