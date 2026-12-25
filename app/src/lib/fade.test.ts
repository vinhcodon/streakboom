// Run with: node --test src/lib/fade.test.ts
// T3a (ADR-0165 decision 2, ADR-0166 Q3, ADR-0167 rows 16 to 19, ADR-0184): the page's pending work, its reports to the native clock, and its answer to a
// completed fade, run on the page's own code (extracted from +page.svelte and run with its calls stubbed), not on a mirror. The native clock is tested in fade.rs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
(globalThis as Record<string, unknown>).__TRIAL__ = false; // the page as every build but the trial's has it (vite.config.js)
import { HOLD_ACTS_ON_FADE, HoldReporter, answerFadeDone, held, type Pending } from "./fade.ts";
import { SendQueue } from "./send-queue.ts";
import { soloIsStable, SoloGate, fakeSoloReply } from "./delivery.ts";

const PAGE = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
function slice(from: string, to: string): string {
  const a = PAGE.indexOf(from);
  const b = PAGE.indexOf(to, a + from.length);
  assert.ok(a > 0 && b > a, `found ${from.slice(0, 50)}`);
  return PAGE.slice(a, b + to.length);
}
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0)); };

const KEYS = ["queued", "dispatching", "entering", "turns", "chain", "deliveries", "thinking"] as const;
const ALL = 1 << KEYS.length;
const none: Pending = { queued: 0, dispatching: false, entering: false, turns: 0, chain: 0, deliveries: 0, thinking: false };
function withBits(bits: number): Pending {
  const p = { ...none };
  KEYS.forEach((k, i) => { if (bits & (1 << i)) (p as Record<string, unknown>)[k] = typeof none[k] === "boolean" ? true : 1; });
  return p;
}

test("the switch is on (after the author has looked: the motion rule), here and in fade.rs", () => {
  assert.equal(HOLD_ACTS_ON_FADE, true);
  const rs = readFileSync(new URL("../../src-tauri/src/fade.rs", import.meta.url), "utf8");
  assert.ok(rs.includes("pub const HOLD_ACTS_ON_FADE: bool = true;"));
  assert.ok(rs.includes("pub const TRAY_HIDES_IN_VISIT: bool = true;"));
});

test("P: each kind of pending work alone holds, every combination holds, and nothing pending does not (128 combinations)", () => {
  for (let bits = 0; bits < ALL; bits++) assert.equal(held(withBits(bits)), bits !== 0, JSON.stringify(withBits(bits)));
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

test("the page's fadePending reads each pending source (queue, the message being handled, entry, turn, line chain, solo deliveries, solo call), all 128 combinations", () => {
  const src = stripTypeScriptTypes(slice("  function fadePending(): FadePending {", "\n  }"));
  for (let bits = 0; bits < ALL; bits++) {
    const b = (i: number) => (bits & (1 << i)) !== 0;
    const fn = new Function("sendQueue", "entries", "busy", "chainSteps", "deliveries", "chatPhase", `${src}; return fadePending();`);
    const p = fn({ waiting: () => (b(0) ? [{}] : []), active: () => b(1) }, { busy: () => b(2) }, b(3), b(4) ? 2 : 0, { pending: () => (b(5) ? 1 : 0) }, b(6) ? "thinking" : "compose") as Pending;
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
  const fn = new Function("presenter", "syncLog", "invoke", "wordsLog", "presentable", "quiet", "away", "talk", "pose", "enter", "moodBeat", "data", "sayAs", "clipReply", "readBeat", "pause",
    `let lineGen = 0; let lineChain = Promise.resolve(); let chainSteps = 0; ${src}; return { enqueueLine, steps: () => chainSteps, chain: () => lineChain };`);
  const pause = () => new Promise<void>((r) => resolveRead.push(r));
  const api = fn(
    { written() {}, present: () => true, drop: () => ({ dropped: 0 }) }, () => {}, () => Promise.resolve(), () => {}, () => true, false, false, { room: {} }, "idle", () => {},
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
  assert.ok(duo.includes("FADE.lock().unwrap().tick(matters || chat_member(), crate::fade::HOLD_ACTS_ON_FADE, now)"), "the watcher runs the tested clock; no fade in a chat visit (ADR-0200 decision 4)");
  assert.ok(!/hide_box\(&win\);[^\n]*box faded away"\); continue;/.test(duo), "the watcher no longer ends the visit by itself");
  // Codex's R1: the native handlers pass the guards the clock checks at once (fade.rs tests the clock itself)
  assert.ok(duo.includes("f.report(held, seq, crate::fade::HOLD_ACTS_ON_FADE)"), "a report taken is activity at once");
  assert.ok(duo.includes(".end(round, matters, crate::fade::HOLD_ACTS_ON_FADE)"), "the end reads whether the box matters now");
  assert.ok(duo.includes("let matters = box_matters(inside, &win);"), "the watcher and the end share one reading of what makes the box matter");
});

// ---------------------------------------------------------------- Codex's R2: the message being handled is P from its acceptance

/** A promise the test releases: an await of the page held open */
function gate<T = void>() { let open!: (v: T) => void; const p = new Promise<T>((r) => { open = r; }); return { p, open }; }

/** The page's own sendChat, sendChatNow, send queue, fadePending and fade-done listener, run together with their calls stubbed: the duo with canned replies, so
 *  the dispatch goes through the presence query, the command readers (the entry is one of them), the gate and the charge, then says the canned line. */
function pageDispatch(soloPanel = "none", startPhase = "compose") {
  const g = { presence: gate(), command: gate<boolean>(), charge: gate<boolean>() };
  const log: string[] = [];
  const reports: [boolean, number][] = [];
  // sendChatNow as written, up to the end of its canned-reply branch (with the experiment's fake mode the dispatch ends there, after the gate and the charge)
  const nowSrc = slice("  async function sendChatNow(raw: string) {", '      else soloSay(line);\n      return;\n    }') + "\n  }";
  const queueSrc = slice("  const sendQueue = new SendQueue(", "\n  );");
  const pendingSrc = slice("  function fadePending(): FadePending {", "\n  }");
  const chatSrc = slice("  function sendChat(raw: string, mid?: string, at?: number) {", "\n    });\n  }");
  const listener = slice('cleanups.push(await win.listen<number>("chatbox-fade-done", (e) => {', "\n      }));");
  const inner = listener.slice(listener.indexOf("(e) => {") + "(e) => {".length, listener.lastIndexOf("}));"));
  const body = `let lineChain = Promise.resolve(); let busy = false; let chainSteps = 0; let chatPhase = ${JSON.stringify(startPhase)}; let chatUser = ""; let chatReply = ${JSON.stringify(startPhase === "reply" ? "an earlier answer" : "")}; let data = { ai: { chat: 0 } };
    ${stripTypeScriptTypes(nowSrc)}
    ${stripTypeScriptTypes(queueSrc)}
    ${stripTypeScriptTypes(pendingSrc)}
    ${stripTypeScriptTypes(chatSrc)}
    const fadeDone = (round) => { const e = { payload: round }; ${stripTypeScriptTypes(inner)} };
    return { sendChat, sendQueue, fadePending, fadeDone, phase: () => chatPhase, giveBack: () => soloGiveBack };`;
  const stubs: Record<string, unknown> = {
    SendQueue, $state: (v: unknown) => v,
    panel: soloPanel, pawsOutNow: false, soloIsStable, SoloGate, fakeSoloReply, pause: async () => {}, // the box's own sends (not the bubble's chat): the queue, as these tests exercise
    duoOn: true, duoFake: true, pawsMode: "chat", canChat: true, noBrain: false, quiet: false, away: false, ui: {}, duoQuota: {},
    invoke: (cmd: string, args: { line?: string; round?: number; held?: boolean }) => {
      if (cmd === "duo_log") log.push(String(args.line)); else log.push(`${cmd} ${args.round ?? ""}`.trim());
      return Promise.resolve();
    },
    wordsLog: (line: string) => { log.push(line); }, // the page's gate for lines with words, open here as in the test build
    refreshPawsOut: () => g.presence.p,
    outNow: () => ({ peak: true, paws: false }),
    isDuoCommand: () => false, parseCallMe: () => null, summons: () => [], parseRelay: () => null, addressees: () => ["peak"],
    talk: { notePerson: (t: string) => { log.push(`note: ${t}`); }, gestureFor() {} },
    syncLog: () => {},
    tryDuoFromChat: () => g.command.p, tryTalkFromChat: async () => false, tryLeaveFromChat: async () => false, answerDay: () => false,
    aiGate: () => "ok", soloLineText: () => "", soloSay: () => {}, resetMenuTimer: () => {},
    soloWork: { begin: () => ({}) }, soloTurn: () => g.charge.p, chargeNotSaved: () => {}, recordAi: (d: unknown) => d, mirrorPeak: () => {},
    isInvitation: () => false, deliveries: { pending: () => 0, idle: () => Promise.resolve() },
    entries: { busy: () => false },
    routeBoxSend: (_gate: unknown, item: { text: string }, h: { queue: (t: string) => void }) => h.queue(item.text), sendGate: {}, restorer: { give() {} },
    holdReporter: new HoldReporter((h, s) => reports.push([h, s])),
    fadeHeld: held, answerFadeDone, HOLD_ACTS_ON_FADE: true,
  };
  const fn = new Function(...Object.keys(stubs), body);
  const api = fn(...Object.values(stubs));
  return { ...api, g, log, reports, isHeld: () => held(api.fadePending()) };
}

test("R2: a message is P from its acceptance, before its first await, through the presence query, the command readers and the charge, until it settles", async () => {
  const pg = pageDispatch();
  pg.sendChat("@paws hi");
  assert.equal(pg.sendQueue.waiting().length, 0, "the active message has left the waiting list");
  assert.equal(pg.isHeld(), true, "held at acceptance, before the first await");
  assert.deepEqual(pg.reports, [[true, 1]], "the native clock hears the hold at once, not at the next 200 ms report");
  pg.fadeDone(7);
  assert.ok(!pg.log.includes("chatbox_end 7"), "a completion outstanding while the presence query is held ends nothing");
  pg.g.presence.open(); await flush();
  assert.equal(pg.isHeld(), true, "held while a command reader (the entry is one) is awaited");
  pg.fadeDone(8); assert.ok(!pg.log.includes("chatbox_end 8"));
  pg.g.command.open(false); await flush();
  assert.equal(pg.isHeld(), true, "held while the charge is awaited");
  pg.fadeDone(9); assert.ok(!pg.log.includes("chatbox_end 9"));
  pg.g.charge.open(true); await flush();
  assert.equal(pg.isHeld(), false, "settled and presented: P is empty again");
  pg.fadeDone(10);
  assert.ok(pg.log.includes("chatbox_end 10"), "only then does a completion end the visit");
});

test("R2: a dispatch that ends early (a cancelled charge: work moved on) or fails releases P once it settles; FIFO kept; an explicit close gives back only the waiting", async () => {
  for (const how of ["cancelled", "failed"] as const) {
    const pg = pageDispatch();
    pg.sendChat("A");
    pg.sendChat("B");
    assert.equal(pg.sendQueue.waiting().length, 1, "B waits behind A (FIFO)");
    assert.equal(pg.isHeld(), true);
    const back = pg.sendQueue.takeAll(); // the explicit close gives back what waits; the message being handled is not taken back
    assert.deepEqual(back, ["B"]);
    assert.equal(pg.isHeld(), true, "A is still being handled after the close: still P until it settles");
    pg.g.presence.open(); await flush();
    pg.g.command.open(false); await flush();
    if (how === "cancelled") pg.g.charge.open(false); else (pg.g.charge as unknown as { open: (v: unknown) => void }).open(Promise.reject(new Error("charge failed")));
    await flush();
    assert.equal(pg.isHeld(), false, `${how}: P is empty once the dispatch settled`);
    assert.equal(pg.log.filter((l: string) => l.startsWith("dispatch: ")).join("|"), "dispatch: A", "B was given back, never dispatched");
  }
});

test("R2: with the experiment off the page does not use the queue: sendChat goes straight to sendChatNow and reports nothing", () => {
  const chat = slice("  function sendChat(raw: string, mid?: string, at?: number) {", "\n    });\n  }");
  assert.ok(/if \(!duoOn\) \{ void sendChatNow\(text\); return; \}/.test(chat), "the old path, before any queue or report");
  assert.ok(chat.indexOf("holdReporter.report") > chat.indexOf("if (!duoOn)"), "the report is only on the experiment's path");
});

test("X1 #1 on the page's own sendChat: two submits from the solo bubble with the presence read held are handled one at a time, in order; a handoff to the queue keeps order", async () => {
  const pg = pageDispatch("chat");
  pg.sendChat("first");
  pg.sendChat("second"); // while the presence read of the first is held
  pg.g.presence.open(); await flush();
  pg.g.command.open(false); await flush();
  pg.g.charge.open(true); await flush();
  const notes = pg.log.filter((l: string) => l.startsWith("note: "));
  assert.deepEqual(notes, ["note: first"], "only the first was handled, the second was not taken (never ahead of the first)");
  assert.ok(pg.log.some((l: string) => l.includes("second message while the first")), "the refusal is logged");
  assert.equal(pg.sendQueue.waiting().length, 0, "and nothing is waiting in the queue");
});

test("Codex re-review of #28 point 1: after an existing reply the reservation shows thinking at once, and a refused second message is given back, never lost", async () => {
  const pg = pageDispatch("chat", "reply");
  pg.sendChat("first");
  assert.equal(pg.phase(), "thinking", "from the reply phase too: the busy view is set before the presence read returns");
  pg.sendChat("second draft"); // a submit emitted before the busy view reached the bubble
  assert.deepEqual(pg.giveBack(), [{ n: 1, text: "second draft" }], "the refused text is handed back to the bubble");
  pg.g.presence.open(); await flush(); pg.g.command.open(false); await flush(); pg.g.charge.open(true); await flush();
  assert.deepEqual(pg.log.filter((l: string) => l.startsWith("note: ")), ["note: first"], "only the first was handled");
});

test("Codex fix3 on #28, the page: two submits refused before the busy view arrives are both kept in the give-back list, in order", async () => {
  const pg = pageDispatch("chat", "reply");
  pg.sendChat("first");
  pg.sendChat("second"); pg.sendChat("third"); // held presence read: both reach the page before the bubble applies the busy view
  assert.deepEqual(pg.giveBack(), [{ n: 1, text: "second" }, { n: 2, text: "third" }], "no refused text replaces another");
  pg.g.presence.open(); await flush(); pg.g.command.open(false); await flush(); pg.g.charge.open(true); await flush();
  assert.deepEqual(pg.log.filter((l: string) => l.startsWith("note: ")), ["note: first"], "the one-send gate still holds");
  pg.sendChat("fourth"); // a new accepted send clears the list (no stale draft later)
  assert.equal(pg.giveBack(), undefined, "cleared when the next send is accepted");
});
