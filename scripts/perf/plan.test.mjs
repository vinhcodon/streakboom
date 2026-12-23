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

test("the T5 scenario covers solo idle, a visit, after the visit, repeated visits and teardown, and every Paws move is checked", () => {
  const s = load("t5-duo.json");
  const st = steps(s);
  const phases = [...new Set(st.filter((x) => x.kind === "interval").map((x) => x.phase))];
  assert.deepEqual(phases, ["1_solo_idle", "2_visit_idle", "3_visit_talk", "4_after_dismiss", "5a_repeat_visit", "5b_repeat_after", "6_teardown"]);
  const cmds = st.filter((x) => x.kind === "cmd");
  assert.equal(cmds.filter((c) => c.cmd === "type:@paws hi").length, 6, "one visit, then five");
  assert.equal(cmds.filter((c) => c.cmd === "press:tray").length, 6, "each visit is ended");
  assert.ok(cmds.every((c) => c.expect), "every command that moves Paws waits for the program's own line");
  // the visits alternate: never two invitations or two tray presses in a row (a tray press outside a visit would hide Peak)
  const seq = cmds.map((c) => (c.cmd === "press:tray" ? "out" : "in"));
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1], `command ${i}`);
  // after each dismissal the settle is past the box's 20 s fade
  st.forEach((x, i) => { if (x.kind === "cmd" && x.cmd === "press:tray") assert.ok(st[i + 1].kind === "wait" && st[i + 1].sec > 20); });
  assert.deepEqual(st.filter((x) => x.phase === "5b_repeat_after").map((x) => x.label), ["1.1", "2.1", "3.1", "4.1", "5.1"]);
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
