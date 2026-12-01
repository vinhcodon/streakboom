// Run with: node --test src/lib/fade.test.ts
// T3a (ADR-0165 decision 2, ADR-0166 Q3, ADR-0167 rows 16 to 19, ADR-0184): the page's pending work, its reports to the native clock, and its answer to a
// completed fade, run on the page's own code (extracted from +page.svelte and run with its calls stubbed), not on a mirror. The native clock is tested in fade.rs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { HOLD_ACTS_ON_FADE, HoldReporter, answerFadeDone, held, type Pending } from "./fade.ts";

const PAGE = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
function slice(from: string, to: string): string {
  const a = PAGE.indexOf(from);
  const b = PAGE.indexOf(to, a + from.length);
  assert.ok(a > 0 && b > a, `found ${from.slice(0, 50)}`);
  return PAGE.slice(a, b + to.length);
}
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0)); };

const KEYS = ["queued", "entering", "turns", "chain", "deliveries", "thinking"] as const;
const none: Pending = { queued: 0, entering: false, turns: 0, chain: 0, deliveries: 0, thinking: false };
function withBits(bits: number): Pending {
  const p = { ...none };
  KEYS.forEach((k, i) => { if (bits & (1 << i)) (p as Record<string, unknown>)[k] = typeof none[k] === "boolean" ? true : 1; });
  return p;
}

test("the switch is off in the committed code (the motion rule: on only after the author has looked), here and in fade.rs", () => {
  assert.equal(HOLD_ACTS_ON_FADE, false);
  const rs = readFileSync(new URL("../../src-tauri/src/fade.rs", import.meta.url), "utf8");
  assert.ok(rs.includes("pub const HOLD_ACTS_ON_FADE: bool = false;"));
  assert.ok(rs.includes("pub const TRAY_HIDES_IN_VISIT: bool = false;"));
});

test("P: each kind of pending work alone holds, every combination holds, and nothing pending does not (64 combinations)", () => {
  for (let bits = 0; bits < 64; bits++) assert.equal(held(withBits(bits)), bits !== 0, JSON.stringify(withBits(bits)));
});

test("the answer to a completed fade: end for that completion, or hold only when the hold acts and work is pending", () => {
  for (const acts of [false, true]) for (const pending of [false, true]) for (const round of [0, 1, 7]) {
    const a = answerFadeDone(round, pending, acts);
    if (acts && pending) assert.deepEqual(a, { end: false });
    else assert.deepEqual(a, { end: true, gen: round });
  }
});

test("the reporter says a change once, numbered, and again after forget", () => {
  const sent: [boolean, number][] = [];
  const r = new HoldReporter((h, s) => sent.push([h, s]));
  for (const h of [false, false, true, true, false, true]) r.report(h);
  r.forget(); r.report(true);
  assert.deepEqual(sent, [[false, 1], [true, 2], [false, 3], [true, 4], [true, 5]]);
});

// ---------------------------------------------------------------- the page's own code

test("the page's fadePending reads each pending source (queue, entry, turn, line chain, solo deliveries, solo call), all 64 combinations", () => {
  const src = stripTypeScriptTypes(slice("  function fadePending(): FadePending {", "\n  }"));
  for (let bits = 0; bits < 64; bits++) {
    const b = (i: number) => (bits & (1 << i)) !== 0;
    const fn = new Function("sendQueue", "entries", "busy", "chainSteps", "deliveries", "chatPhase", `${src}; return fadePending();`);
    const p = fn({ waiting: () => (b(0) ? [{}] : []) }, { busy: () => b(1) }, b(2), b(3) ? 2 : 0, { pending: () => (b(4) ? 1 : 0) }, b(5) ? "thinking" : "compose") as Pending;
    assert.equal(held(p), bits !== 0, `bits ${bits}`);
  }
});

/** The page's listener for a completed fade, as written, with its calls recorded */
function fadeDoneListener(holdActs: boolean, pending: boolean) {
  const body = slice('cleanups.push(await win.listen<number>("chatbox-fade-done", (e) => {', "\n      }));");
  const inner = body.slice(body.indexOf("(e) => {") + "(e) => {".length, body.lastIndexOf("}));"));
  const calls: string[] = [];
  const reporter = new HoldReporter((h, s) => calls.push(`hold ${h} #${s}`));
  const fn = new Function("e", "fadeHeld", "fadePending", "answerFadeDone", "HOLD_ACTS_ON_FADE", "invoke", "holdReporter", stripTypeScriptTypes(inner));
  const invoke = (cmd: string, args: { round?: number; line?: string }) => { if (cmd !== "duo_log") calls.push(`${cmd} ${args.round}`); return Promise.resolve(); };
  return (round: number) => { fn({ payload: round }, held, () => (pending ? withBits(1) : none), answerFadeDone, holdActs, invoke, reporter); return calls; };
}

test("the page's own answer to a completed fade: it ends exactly that completion, or holds it (and says so) once the hold acts and work is pending", () => {
  for (const acts of [false, true]) for (const pending of [false, true]) for (const round of [0, 3]) {
    const calls = fadeDoneListener(acts, pending)(round);
    if (acts && pending) assert.deepEqual(calls, ["hold true #1"], "held: no end, the native side hears the hold at once");
    else assert.deepEqual(calls, [`chatbox_end ${round}`], "the end of that completion, and of no other");
  }
});

/** The page's enqueueLine as written, its effects stubbed: the line chain and the count of its steps */
function lineChainOf(throwAt?: number) {
  const src = stripTypeScriptTypes(slice("  function enqueueLine(l: Line) {", "\n      .finally(() => { chainSteps--; });\n  }"));
  let resolveRead: (() => void)[] = [];
  let n = 0;
  const fn = new Function("presenter", "syncLog", "invoke", "presentable", "quiet", "away", "talk", "pose", "enter", "moodBeat", "data", "sayAs", "clipReply", "readBeat", "pause",
    `let lineGen = 0; let lineChain = Promise.resolve(); let chainSteps = 0; ${src}; return { enqueueLine, steps: () => chainSteps, chain: () => lineChain };`);
  const pause = () => new Promise<void>((r) => resolveRead.push(r));
  const api = fn(
    { written() {}, present: () => true, drop: () => ({ dropped: 0 }) }, () => {}, () => Promise.resolve(), () => true, false, false, { room: {} }, "idle", () => {},
    () => ({ steps: [{ pose: null }] }), { settings: { gentle: false } },
    async () => { n++; if (n === throwAt) throw new Error("bubble failed"); return true; }, (t: string) => t, () => 1000, pause);
  return { api, release: () => { const r = resolveRead; resolveRead = []; r.forEach((f) => f()); } };
}

test("the page's line chain counts its steps until each line's read beat has passed, also when a step fails, and back to zero", async () => {
  for (const throwAt of [undefined, 1, 2]) {
    const { api, release } = lineChainOf(throwAt);
    const line = (pet: string) => ({ act: "say", pet, to: ["person"], text: "hello there", turnId: 1, mood: "" });
    api.enqueueLine(line("peak"));
    api.enqueueLine(line("paws"));
    assert.equal(api.steps(), 2, "two lines to present: pending at once");
    for (let i = 0; i < 6 && api.steps() > 0; i++) { await flush(); release(); await flush(); }
    assert.equal(api.steps(), 0, `the chain is still again (failing step ${throwAt})`);
  }
});

test("the page wires it: the reporter runs on a timer with the page's own P, and the native commands are registered", () => {
  assert.ok(PAGE.includes("holdReporter.report(fadeHeld(fadePending()))"));
  const lib = readFileSync(new URL("../../src-tauri/src/lib.rs", import.meta.url), "utf8");
  assert.ok(lib.includes("duo::chatbox_hold,") && lib.includes("duo::chatbox_end,"));
  const duo = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8");
  assert.ok(duo.includes("FADE.lock().unwrap().tick(matters, crate::fade::HOLD_ACTS_ON_FADE, now)"), "the watcher runs the tested clock");
  assert.ok(!/hide_box\(&win\);[^\n]*box faded away"\); continue;/.test(duo), "the watcher no longer ends the visit by itself");
});
