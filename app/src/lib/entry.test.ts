import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { DeferredPress, ENTRY_DEADLINE_MS, Entries, onDeferredEvent, Membership, Restorer, RestoreInbox, HeldReturns, BoxMirror, answerIdle, boxEvents, loseDraft, entryTurn, nativeEntryHost, tuckPaws, type EntryPage, type MemberAnswer } from "./entry.ts";
import { SendQueue } from "./send-queue.ts";

// T2a of ADR-0167 (issue 23), with the return of comment 7235779508. The page's whole continuation is entryTurn, its host is nativeEntryHost and its
// membership is the Membership chain (lib/entry.ts; the page passes only its native calls). These tests drive exactly those, with a native side whose
// every call can be held, answered late, refused or never answered, a fake clock, the real SendQueue, the real Restorer and the box's RestoreInbox.

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const ticks = async (n = 12) => { for (let i = 0; i < n; i++) await tick(); };

/** The program's native side, as the page's calls reach it: a membership on disk, a box, a clock; each call recorded and controllable. */
function program() {
  let now = 0;
  const timers: { at: number; r: () => void }[] = [];
  const sleep = (ms: number) => new Promise<void>((r) => timers.push({ at: now + ms, r }));
  let member = false;
  let boxVisible = false;
  let entryGen = 0; // what the native side was told (duo_entry_gen)
  let composing = false;
  let endComposition: (() => void)[] = [];
  const calls: string[] = [];
  const log: string[] = [];
  // the native membership answers: "auto" answers at once with the truth; "hold" keeps each answer for the test; "error" refuses (a write that fails)
  let memberMode: "auto" | "hold" | "error" = "auto";
  const heldMember: { out: boolean; done: (a: MemberAnswer) => void }[] = [];
  const native = (out: boolean): Promise<MemberAnswer> => {
    calls.push(out ? "join" : "leave");
    if (memberMode === "error") return Promise.resolve("error");
    if (memberMode === "hold") return new Promise<MemberAnswer>((r) => heldMember.push({ out, done: r }));
    if (member === out) return Promise.resolve("unchanged");
    member = out;
    return Promise.resolve("changed");
  };
  let queryMode: "auto" | "hold" = "auto";
  const heldQueries: ((v: boolean) => void)[] = [];
  const membership = new Membership(native, sleep, (l) => log.push(l));
  const showQueue: number[] = []; // native show threads not run yet
  // the native focus, as in the program: the command is accepted now, its worker does the effect later and reports it; the worker checks the generation and
  // the arming at that moment (EntryGate.guarded)
  let armed = 0;
  let focused = false;
  let focusMode: "auto" | "hold" = "auto";
  let focusBroken = false; // the window call itself fails
  const focusWorkers: { g: number; done: (ok: boolean) => void }[] = [];
  const runWorker = (w: { g: number; done: (ok: boolean) => void }) => {
    const ok = !focusBroken && w.g !== 0 && w.g === entryGen && armed === w.g;
    if (ok) { boxVisible = true; focused = true; } else log.push(`native: focus of g=${w.g} refused`);
    w.done(ok);
  };
  let quietFlag = false;
  const base = {
    composing: () => composing,
    compositionEnded: () => new Promise<void>((r) => { if (!composing) r(); else endComposition.push(r); }),
    showing: () => { calls.push("query"); if (queryMode === "hold") return new Promise<boolean>((r) => heldQueries.push(r)); return Promise.resolve(boxVisible); },
    show: (g: number) => { calls.push(`show g=${g}`); showQueue.push(g); },
    arm: async (g: number) => { calls.push(`arm g=${g}`); if (entryGen === g) armed = g; },
    focus: (g: number) => new Promise<boolean>((done) => {
      calls.push(`focus g=${g}`);
      const w = { g, done };
      if (focusMode === "auto") setTimeout(() => runWorker(w), 0); else focusWorkers.push(w);
    }),
    membership,
    sleep,
    quiet: () => quietFlag,
    log: (l: string) => log.push(l),
  };
  return {
    membership, calls, log,
    get member() { return member; },
    get boxVisible() { return boxVisible; }, set boxVisible(v: boolean) { boxVisible = v; },
    setGen: (g: number) => { entryGen = g; if (g === 0) armed = 0; },
    endGen: (g: number) => { if (entryGen === g) { entryGen = 0; armed = 0; } },
    /** the page's disarm (Quiet on, a composition) */
    disarm: () => { armed = 0; },
    set focusMode(m: "auto" | "hold") { focusMode = m; },
    set focusBroken(b: boolean) { focusBroken = b; },
    releaseFocus: () => { const w = focusWorkers.shift(); if (!w) throw new Error("no held focus worker"); runWorker(w); },
    heldFocusCount: () => focusWorkers.length,
    /** the native show threads run now: each shows the box only if its generation is still the entry in progress (duo_entry_show) */
    runShows: () => { while (showQueue.length) { const g = showQueue.shift()!; if (g === entryGen) boxVisible = true; else log.push(`native: show of g=${g} refused`); } },
    get focused() { return focused; },
    set memberMode(m: "auto" | "hold" | "error") { memberMode = m; },
    releaseMember: () => {
      const h = heldMember.shift();
      if (!h) throw new Error("no held membership call");
      if (member === h.out) h.done("unchanged"); else { member = h.out; h.done("changed"); }
    },
    heldMemberCount: () => heldMember.length,
    set queryMode(m: "auto" | "hold") { queryMode = m; },
    releaseQuery: (v: boolean) => { const r = heldQueries.shift(); if (!r) throw new Error("no held query"); r(v); },
    compose: (on: boolean) => { composing = on; if (!on) { const w = endComposition; endComposition = []; for (const r of w) r(); } },
    advance: async (ms: number) => { now += ms; for (const t of timers.filter((x) => x.at <= now)) { timers.splice(timers.indexOf(t), 1); t.r(); } await ticks(); },
    quiet: () => quietFlag,
    setQuiet: (q: boolean) => { quietFlag = q; },
    host: (o: { refuse?: boolean } = {}) => nativeEntryHost({ ...base, ...o }),
  };
}

/** The page around an entry: a talk with the invitation's row, the real SendQueue (the invitation's dispatch held), the real Restorer into a box inbox. */
function pageSide(prog: ReturnType<typeof program>, queued: string[] = []) {
  const rows = new Map<number, string>([[7, "@Paws hello"]]);
  const waiting = new Set<number>();
  const box = new RestoreInbox();
  let draft = "";
  const restorer = new Restorer(async (id, text) => { draft = box.apply(draft, id, text).draft; restorer.acked(id); });
  const sq = new SendQueue(async () => { await new Promise<void>(() => {}); }, async () => {});
  sq.send("@Paws hello", 0);
  for (const q of queued) sq.send(q, 0);
  const said: string[] = [];
  let deferred: string | null = null;
  const done: string[] = [];
  const stuck: number[] = [];
  const page: EntryPage = {
    inviteRow: (t) => ([...rows].find(([, x]) => x === t)?.[0] ?? null),
    markWaiting: (id, on) => { if (on) waiting.add(id); else waiting.delete(id); },
    removeRow: (id) => { rows.delete(id); },
    takeWaiting: () => sq.takeAll(),
    giveBack: (texts) => void restorer.give(texts),
    sayFailed: async () => { said.push("the call changed nothing"); },
    quiet: () => prog.quiet(),
    setGen: (g) => prog.setGen(g),
    endGen: (g) => prog.endGen(g),
    takeDeferred: (_g) => { const d = deferred; deferred = null; return d; },
    doDeferred: (press) => done.push(press),
    memberStuck: () => stuck.push(1),
    log: () => {},
  };
  return { page, rows, waiting, said, done, stuck, draft: () => draft, defer: (p: string) => { deferred = p; }, queueLeft: () => sq.waiting().map((w) => w.text) };
}

test("the deadline is 5000 ms, owned by the page (engineering parameter frozen on issue 23)", () => assert.equal(ENTRY_DEADLINE_MS, 5000));

test("commit with the box already shown: the join, then committed; the row stays; B still waits for after the commit", async () => {
  const pr = program();
  pr.boxVisible = true;
  const pg = pageSide(pr, ["B"]);
  const r = await entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  assert.equal(r.outcome, "committed");
  assert.equal(pr.member, true);
  assert.ok(pg.rows.has(7));
  assert.equal(pg.draft(), "");
  assert.deepEqual(pg.queueLeft(), ["B"]);
});

test("the box was open and its window is destroyed before the entry runs: the entry asks for a show itself and commits", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.boxVisible = false; // destroyed during Peak's line
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pageSide(pr).page);
  await ticks();
  assert.ok(pr.calls.includes("show g=1"), "the entry's own showBox asks for the window");
  pr.runShows();
  await pr.advance(100);
  assert.equal((await run).outcome, "committed");
  assert.equal(pr.boxVisible, true);
});

test("either acknowledgement order commits: the join answered before the box shows, and the box shown before the join answers", async () => {
  for (const order of ["join-first", "show-first"] as const) {
    const pr = program();
    pr.memberMode = "hold";
    const pg = pageSide(pr);
    const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
    await ticks();
    if (order === "join-first") { pr.releaseMember(); await ticks(); pr.runShows(); await pr.advance(100); }
    else { pr.runShows(); await pr.advance(100); pr.releaseMember(); }
    assert.equal((await run).outcome, "committed", order);
    assert.equal(pr.member, true);
  }
});

test("R1: the box query held, the entry closed, the old query answers 'not showing': no show is asked for the old entry", async () => {
  const pr = program();
  pr.queryMode = "hold";
  const entries = new Entries();
  const pg = pageSide(pr);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  entries.end();
  const r = await run;
  assert.equal(r.outcome, "closed");
  pr.releaseQuery(false);
  await ticks();
  pr.runShows();
  assert.ok(!pr.calls.some((c) => c.startsWith("show")), "no show was asked after the close");
  assert.equal(pr.boxVisible, false);
  await pr.membership.idle();
  assert.equal(pr.member, false, "the closed entry's join was undone in its step");
});

test("R1: a native show asked by an entry that then ended is refused by the native side when its thread runs", async () => {
  const pr = program();
  pr.memberMode = "hold";
  const entries = new Entries();
  const pg = pageSide(pr);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  assert.ok(pr.calls.includes("show g=1"));
  entries.end(); pg.page.setGen(0); // the page's endEntry tells the native side at once
  pr.runShows();
  assert.equal(pr.boxVisible, false);
  assert.ok(pr.log.includes("native: show of g=1 refused"));
  pr.memberMode = "auto"; // the undo that follows answers at once
  pr.releaseMember();
  await run;
  await pr.membership.idle();
  assert.equal(pr.member, false, "the late join was undone in its own step");
});

test("R1: a composition that starts during an intermediate await stops the show until it ends", async () => {
  const pr = program();
  pr.queryMode = "hold";
  const pg = pageSide(pr);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.compose(true);
  pr.queryMode = "auto"; // the later polls answer at once
  pr.releaseQuery(false);
  await ticks();
  assert.ok(!pr.calls.some((c) => c.startsWith("show")), "no show while composing");
  pr.compose(false);
  await ticks();
  assert.ok(pr.calls.includes("show g=1"));
  pr.runShows(); await pr.advance(100);
  assert.equal((await run).outcome, "committed");
});

test("R1: a composition active when the join's turn comes holds the native join until it ends", async () => {
  const pr = program();
  pr.boxVisible = true;
  const entries = new Entries();
  const pg = pageSide(pr);
  // an earlier membership step holds the chain; meanwhile a composition starts
  pr.memberMode = "hold";
  const blocker = pr.membership.leave(0);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.compose(true);
  pr.releaseMember(); // the blocker ends; the entry's join now has its turn, with a composition active
  await blocker;
  await ticks();
  assert.equal(pr.calls.filter((c) => c === "join").length, 0, "no native join while composing");
  pr.memberMode = "auto";
  pr.compose(false);
  assert.equal((await run).outcome, "committed");
  assert.equal(pr.member, true);
});

test("nothing is shown or joined while composing before the effects; the deadline does not run then; an entry closed there never resumes", async () => {
  const pr = program();
  pr.compose(true);
  const entries = new Entries();
  const pg = pageSide(pr, ["B"]);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await pr.advance(ENTRY_DEADLINE_MS * 3);
  assert.deepEqual(pr.calls, []);
  entries.end();
  pr.compose(false);
  assert.equal((await run).outcome, "closed");
  await ticks();
  assert.deepEqual(pr.calls, []);
  assert.equal(pg.draft(), "@Paws hello\nB");
});

test("R2: an old entry closed with its join pending, a newer entry that FAILS, then the old join answers: no ghost member", async () => {
  const pr = program();
  pr.memberMode = "hold";
  const entries = new Entries();
  const p1 = pageSide(pr);
  const r1 = entryTurn(entries, "@Paws hello", pr.host(), p1.page);
  await ticks();
  entries.end();
  const p2 = pageSide(pr);
  const r2 = entryTurn(entries, "@Paws hello", pr.host({ refuse: true }), p2.page);
  assert.equal((await r2).outcome, "failed");
  pr.releaseMember(); // the OLD join answers now and is undone in the same step of the chain
  pr.memberMode = "auto";
  await ticks();
  await pr.membership.idle();
  await r1;
  assert.equal(pr.member, false, "no member without a visit");
  assert.deepEqual(pr.calls.filter((c) => c === "join" || c === "leave"), ["join", "leave"]);
});

test("R2: an old entry's undo held; a newer entry's join waits behind it in the chain, so the old undo never removes the newer member", async () => {
  const pr = program();
  const entries = new Entries();
  const p1 = pageSide(pr);
  const r1 = entryTurn(entries, "@Paws hello", pr.host(), p1.page); // its box never shows
  await ticks();
  assert.equal(pr.member, true);
  pr.memberMode = "hold";
  await pr.advance(ENTRY_DEADLINE_MS);
  await ticks();
  assert.equal(pr.heldMemberCount(), 1, "the old undo is in flight");
  const p2 = pageSide(pr);
  pr.boxVisible = true;
  const r2 = entryTurn(entries, "@Paws hello", pr.host(), p2.page);
  await ticks();
  assert.equal(pr.heldMemberCount(), 1, "the newer join has not run: it waits behind the old undo");
  pr.releaseMember(); // the old undo
  await ticks();
  pr.releaseMember(); // then the newer join
  assert.equal((await r1).outcome, "failed");
  assert.equal((await r2).outcome, "committed");
  assert.equal(pr.member, true, "the newer member stays");
});

test("R2: a refused undo is retried three times and then reported (stuck), never assumed done", async () => {
  const pr = program();
  const pg = pageSide(pr);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page); // its box never shows
  await ticks();
  assert.equal(pr.member, true);
  pr.memberMode = "error";
  await pr.advance(ENTRY_DEADLINE_MS);
  for (let i = 0; i < 4; i++) await pr.advance(300);
  const r = await run;
  assert.equal(r.outcome, "failed");
  assert.equal(r.stuck, true);
  assert.deepEqual(pg.stuck, [1], "the page is told and shows the presence as the disk has it");
  assert.equal(pr.calls.filter((c) => c === "leave").length, 3);
});

test("R4 at the boundary: a join the native side refuses (its write failed) is not saved: no commit, the text back once, the existing line", async () => {
  const pr = program();
  pr.memberMode = "error";
  pr.boxVisible = true;
  const pg = pageSide(pr, ["B"]);
  const r = await entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  assert.equal(r.outcome, "failed");
  assert.equal(pr.member, false);
  assert.equal(pg.draft(), "@Paws hello\nB");
  assert.deepEqual(pg.said, ["the call changed nothing"]);
});

test("the deadline: answers at 4999 ms commit; a join never answered fails at 5000 ms, and its late answer is undone in the chain", async () => {
  const a = program();
  a.memberMode = "hold";
  const pa = pageSide(a);
  const ra = entryTurn(new Entries(), "@Paws hello", a.host(), pa.page);
  await ticks();
  a.runShows();
  await a.advance(4899);
  a.releaseMember();
  assert.equal((await ra).outcome, "committed");

  const b = program();
  b.memberMode = "hold";
  const pb = pageSide(b, ["B", "C"]);
  const rb = entryTurn(new Entries(), "@Paws hello", b.host(), pb.page);
  await ticks();
  b.runShows();
  await b.advance(ENTRY_DEADLINE_MS);
  await b.advance(ENTRY_DEADLINE_MS); // the rollback waits one more deadline for the join's answer, then reports it as not known
  const r = await rb;
  assert.equal(r.outcome, "failed");
  assert.equal(r.stuck, true);
  assert.equal(pb.draft(), "@Paws hello\nB\nC");
  b.releaseMember();
  b.memberMode = "auto";
  await ticks();
  await b.membership.idle();
  assert.equal(b.member, false);
});

test("a close during the acknowledgements: closed at once, the join undone, the text back once, no line, a deferred press dropped", async () => {
  const pr = program();
  pr.memberMode = "hold";
  const entries = new Entries();
  const pg = pageSide(pr, ["B"]);
  pg.defer("double click");
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  entries.end();
  pr.releaseMember();
  pr.memberMode = "auto";
  const r = await run;
  assert.equal(r.outcome, "closed");
  await pr.membership.idle();
  assert.equal(pr.member, false);
  assert.deepEqual(pg.done, []);
  assert.deepEqual(pg.said, []);
  assert.equal(pg.draft(), "@Paws hello\nB");
});

test("a deferred press waits and is done once after a commit or a failure (row 28a)", async () => {
  for (const ok of [true, false]) {
    const pr = program();
    pr.boxVisible = true;
    if (!ok) pr.memberMode = "error";
    const pg = pageSide(pr);
    pg.defer("shortcut");
    await entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
    assert.deepEqual(pg.done, ["shortcut"]);
  }
});

test("Quiet during the entry: it commits silently and the waiting messages go back (row 10)", async () => {
  const pr = program();
  pr.memberMode = "hold";
  pr.boxVisible = true;
  const pg = pageSide(pr, ["B", "C"]);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.setQuiet(true);
  pr.releaseMember();
  const r = await run;
  assert.equal(r.outcome, "committed-quiet");
  assert.equal(pg.draft(), "B\nC");
  assert.equal(pr.member, true);
  assert.deepEqual(pg.said, []);
});

test("R3: the committed visit has an identity: a clear or the end of the visit after the outcome, before the words are sent, ends it", async () => {
  const pr = program();
  pr.boxVisible = true;
  const entries = new Entries();
  const r = await entryTurn(entries, "@Paws hello", pr.host(), pageSide(pr).page);
  assert.equal(r.outcome, "committed");
  assert.equal(entries.visitLive(r.g), true);
  entries.end();
  assert.equal(entries.visitLive(r.g), false);
});

test("R3: a clear while both acknowledgements are held ends the entry; the old acknowledgements then commit nothing", async () => {
  const pr = program();
  pr.memberMode = "hold";
  pr.queryMode = "hold";
  const entries = new Entries();
  const run = entryTurn(entries, "@Paws hello", pr.host(), pageSide(pr).page);
  await ticks();
  entries.end();
  pr.releaseQuery(true);
  pr.releaseMember();
  pr.memberMode = "auto";
  const r = await run;
  assert.equal(r.outcome, "closed");
  assert.equal(entries.visitLive(r.g), false);
  await pr.membership.idle();
  assert.equal(pr.member, false);
});

test("lossless returns (note 2): applied once per id, retried with the same id when lost, never cut at 300 characters", async () => {
  const box = new RestoreInbox();
  let draft = "typed";
  let online = false;
  const sent: string[] = [];
  const r = new Restorer(async (id, text) => { sent.push(id); if (!online) throw new Error("not there"); draft = box.apply(draft, id, text).draft; r.acked(id); });
  const long = "x".repeat(450);
  const id = r.give(["first", long])!;
  await ticks();
  assert.equal(draft, "typed");
  online = true;
  r.retry();
  await ticks();
  assert.equal(draft, `typed\nfirst\n${long}`);
  assert.deepEqual(sent, [id, id]);
  assert.deepEqual(box.apply(draft, id, "first"), { draft, applied: false });
});

test("the page and Rust: both invitation paths re-check the committed visit after their awaits; reasons end the entry, Quiet and a touch do not; truthful native effects", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const box = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8");
  const rust = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8");
  assert.ok(src.includes("return entryTurn(entries, text, entryHost(text), {"));
  assert.ok(src.includes("return nativeEntryHost({"), "the page's host is the library's");
  assert.equal((src.match(/const entry = await enterChatVisit\(text\);\s*await refreshPawsOut\(\);[\s\S]{0,260}if \(entry\.outcome !== "committed" \|\| !entries\.takeHeld\(entry\.g\)\) return true;/g) ?? []).length, 1, "the mention path");
  assert.match(src, /const entry = await enterChatVisit\(words \?\? "", !wasOpen\);\s*await refreshPawsOut\(\);[\s\S]{0,400}if \(entry\.outcome !== "committed" \|\| !entries\.takeHeld\(entry\.g\)\) \{/, "the one entry re-checks the same way");
  assert.ok(/function cancelTalk\(reason: "quiet" \| "touch" \| "clear" \| "visit-end"[^)]*\) \{\s*if \(reason === "clear" \|\| reason === "visit-end"\) endEntry\(reason\);/.test(src));
  assert.ok(src.includes('cancelTalk("clear");') && src.includes('cancelTalk("visit-end");') && src.includes('cancelTalk("quiet");') && src.includes('cancelTalk("touch");'));
  assert.ok(!/cancelTalk\(\);/.test(src), "every call names its reason");
  assert.ok(/listen\("chatbox-closed"[\s\S]{0,300}endEntry\("the box was closed"\)/.test(src));
  assert.ok(src.includes('if (e.payload === "paws") endEntry("Paws tucked in");'));
  assert.ok(/function endEntry\(reason: string\) \{\s*deferred\.closed\(\);[^\r\n]*\s*const g = entries\.end\(\);\s*if \(g === null\) return;\s*void invoke\("duo_entry_gen", \{ g: 0 \}\)/.test(src));
  assert.ok(src.includes('show: (g) => void invoke("duo_entry_show", { g })'));
  assert.ok(src.includes('await invoke<string>("duo_membership", { out })'));
  assert.ok(rust.includes("let done = ENTRY.guarded(g, false, || { reached = with_box(&app, |w| match w {"), "the show worker checks the generation under the gate's lock at the effect");
  assert.ok(rust.includes("if let Err(e) = persist(s) { s.pets.paws = before; return Err(e.to_string()); }"));
  assert.ok(box.includes("returnsHeld.arrive(composing, e.payload.id, e.payload.text)") && box.includes("e.payload.page === pageId") && box.includes("reportComposition(true)") && box.includes('invoke("chatbox_composition", { active, w: boxWindow })'));
  assert.ok(/listen(?:<\{ page: string[^>]*\}>)?\("chatbox-ready"[\s\S]{0,900}if \(boxComposing\) \{ boxComposing = false;/.test(src));
});

// ---------------------------------------------------------------- row 6 (ADR-0167; Vinh 2026-11-28): show AND focus at the commit

test("row 6: at the commit the box is shown and focused for this entry, also when it was hidden", async () => {
  const pr = program();
  const pg = pageSide(pr);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.runShows(); await pr.advance(100);
  const r = await run;
  assert.equal(r.outcome, "committed");
  assert.ok(pr.calls.includes("focus g=1"), "the focus is asked with the entry's generation, after both acknowledgements");
  assert.ok(pr.calls.indexOf("focus g=1") > pr.calls.indexOf("join"), "not before the commit's acknowledgements");
  // the focus thread runs while the entry is still the one in progress (the page tells the native side 0 only after the outcome)
});

test("row 6: no focus in Quiet (row 10); the focus of the current entry is done; a focus for an ended entry is refused by the native command", async () => {
  const q = program();
  q.boxVisible = true;
  q.setQuiet(true);
  const rq = await entryTurn(new Entries(), "@Paws hello", q.host(), pageSide(q).page);
  assert.equal(rq.outcome, "committed-quiet");
  assert.ok(!q.calls.some((c) => c.startsWith("focus")), "Quiet: the box may show, it does not take the keyboard");

  const ok = program();
  const runOk = entryTurn(new Entries(), "@Paws hello", ok.host(), pageSide(ok).page);
  await ticks();
  ok.runShows(); await ok.advance(100); // the hidden box is shown by the native thread for this entry
  const rok = await runOk;
  assert.equal(rok.outcome, "committed");
  assert.equal(ok.focused, true, "shown and focused at the commit, although it was hidden");

  const gone = program();
  gone.setGen(0);
  await gone.host().focusBox({ g: 9, live: () => true, ended: new Promise(() => {}), abandon: () => {} }); // the native side does not hold g=9
  assert.equal(gone.focused, false);
  assert.ok(gone.log.includes("native: focus of g=9 refused"));
});

test("row 6: no focus while a composition is active; it is asked when the composition ends", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.memberMode = "hold";
  const pg = pageSide(pr);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.compose(true);
  pr.releaseMember();
  await ticks();
  assert.ok(!pr.calls.some((c) => c.startsWith("focus")), "no focus while composing");
  pr.compose(false);
  const r = await run;
  assert.equal(r.outcome, "committed");
  assert.ok(pr.calls.includes("focus g=1"));
});

test("row 6, the page and Rust: the focus goes with the entry's generation and the native thread checks it", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const rust = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8");
  assert.ok(src.includes('void invoke("duo_entry_focus", { g })'), "the page asks the focus and waits for the worker's report");
  assert.ok(rust.includes("let (ok, why) = focus_report(&ENTRY, g, || entry_focus_effect(&app));"), "checked by the worker at the effect");
});

// ---------------------------------------------------------------- second return (comment 7237781628)

/** The page's Quiet handler, as the page does it: cancelTalk("quiet") (the entry continues), the native disarm, and the held words of a committed visit dropped
 *  with the waiting messages given back. */
function quietOn(pr: ReturnType<typeof program>, entries: Entries, giveBackWaiting: () => void) {
  pr.setQuiet(true);
  pr.disarm();
  if (entries.dropHeld() !== null) giveBackWaiting();
}

test("1: Quiet on during the held focus, the worker then runs: no focus, the commit is silent, B and C go back; Quiet off later replays nothing", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.focusMode = "hold";
  const entries = new Entries();
  const pg = pageSide(pr, ["B", "C"]);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  assert.equal(pr.heldFocusCount(), 1, "the focus was accepted; its worker has not run");
  quietOn(pr, entries, () => {});
  pr.releaseFocus(); // the worker runs while Quiet is on: disarmed, refused
  const r = await run;
  assert.equal(r.outcome, "committed-quiet", "the outcome says what was really committed");
  assert.equal(pr.focused, false);
  assert.equal(pg.draft(), "B\nC", "B and C go back");
  pr.setQuiet(false); // Quiet off again, while the caller awaits its refresh
  assert.equal(entries.takeHeld(r.g), false, "the caller sends nothing: the invitation of a silent commit is not replayed");
});

test("1: Quiet stays on: the same silent commit; with no Quiet the ordinary focus commits and the held words go once", async () => {
  const q = program();
  q.boxVisible = true;
  q.setQuiet(true);
  const rq = await entryTurn(new Entries(), "@Paws hello", q.host(), pageSide(q).page);
  assert.equal(rq.outcome, "committed-quiet");
  assert.ok(!q.calls.some((c) => c.startsWith("focus")));

  const ok = program();
  const entries = new Entries();
  const runOk = entryTurn(entries, "@Paws hello", ok.host(), pageSide(ok).page);
  await ticks();
  ok.runShows(); await ok.advance(100);
  const r = await runOk;
  assert.equal(r.outcome, "committed");
  assert.equal(ok.focused, true, "shown and focused at the commit, although it was hidden");
  assert.ok(ok.calls.indexOf("arm g=1") < ok.calls.indexOf("focus g=1"));
  assert.equal(entries.takeHeld(r.g), true);
  assert.equal(entries.takeHeld(r.g), false, "once");
});

test("1: Quiet after the commit, before the caller sends the held words: they are dropped; Quiet off later brings nothing back", async () => {
  const pr = program();
  pr.boxVisible = true;
  const entries = new Entries();
  const r = await entryTurn(entries, "@Paws hello", pr.host(), pageSide(pr).page);
  assert.equal(r.outcome, "committed");
  let gaveBack = 0;
  quietOn(pr, entries, () => gaveBack++); // during the caller's await refreshPawsOut()
  pr.setQuiet(false);
  assert.equal(entries.takeHeld(r.g), false);
  assert.equal(gaveBack, 1, "what waited behind the invitation goes back once");
});

test("2: the focus accepted, its worker held, the entry ended, the worker released: refused, no focus, and the entry is not committed", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.focusMode = "hold";
  const entries = new Entries();
  const pg = pageSide(pr);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  assert.equal(pr.heldFocusCount(), 1);
  entries.end(); pr.setGen(0); // the page's endEntry (a close, a clear, a tuck) and its native duo_entry_gen(0)
  pr.releaseFocus();
  const r = await run;
  assert.equal(r.outcome, "closed");
  assert.equal(pr.focused, false);
  assert.ok(pr.log.includes("native: focus of g=1 refused"));
  await pr.membership.idle();
  assert.equal(pr.member, false);
});

test("2: a focus the native side cannot do (it fails twice) is not a commit: the entry fails and its membership is undone", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.focusBroken = true; // the worker was eligible (current, armed) and its effect failed: it reports ok=false
  const entries = new Entries();
  const pg = pageSide(pr, ["B"]);
  const r = await entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  assert.equal(r.outcome, "failed");
  assert.equal(entries.takeHeld(r.g), false, "no held words: nothing is sent, no request, no charge");
  assert.equal(pr.calls.filter((c) => c.startsWith("focus")).length, 2, "asked once more, then not a commit");
  assert.equal(pr.member, false);
  assert.equal(pg.draft(), "@Paws hello\nB");
  assert.deepEqual(pg.said, ["the call changed nothing"]);
});

test("2: a composition that starts while the focus worker is held disarms it; when the composition ends the focus is asked again and done", async () => {
  const pr = program();
  pr.boxVisible = true;
  pr.focusMode = "hold";
  const pg = pageSide(pr);
  const run = entryTurn(new Entries(), "@Paws hello", pr.host(), pg.page);
  await ticks();
  pr.compose(true); pr.disarm(); // the page's chatbox-composing handler disarms
  pr.releaseFocus(); // refused
  await ticks();
  assert.equal(pr.focused, false);
  pr.focusMode = "auto";
  pr.compose(false);
  const r = await run;
  assert.equal(r.outcome, "committed");
  assert.equal(pr.focused, true, "asked again after the composition and done");
});

test("3: Paws tucked by a command while the join is held: the entry ends, the late join is undone, the tuck lands after it; nothing commits", async () => {
  const pr = program();
  pr.memberMode = "hold";
  pr.boxVisible = true;
  const entries = new Entries();
  const pg = pageSide(pr);
  const run = entryTurn(entries, "@Paws hello", pr.host(), pg.page);
  await ticks();
  const tuck = tuckPaws(() => { entries.end(); pr.setGen(0); }, pr.membership); // the page passes its endEntry
  pr.memberMode = "auto";
  pr.releaseMember(); // the held join answers: the entry is over, so it is undone in its step; then the tuck step
  const r = await run;
  assert.equal(r.outcome, "closed");
  await tuck;
  await pr.membership.idle();
  assert.equal(pr.member, false);
  assert.equal(entries.visitLive(r.g), false);
});

test("3: Paws tucked by a command after the commit and before the words are sent: the visit ends, nothing is sent", async () => {
  const pr = program();
  pr.boxVisible = true;
  const entries = new Entries();
  const r = await entryTurn(entries, "@Paws hello", pr.host(), pageSide(pr).page);
  assert.equal(r.outcome, "committed");
  assert.equal(await tuckPaws(() => { entries.end(); }, pr.membership), true);
  assert.equal(entries.takeHeld(r.g), false);
  assert.equal(pr.member, false);
});

test("the page wires these: both command tucks use tuckPaws; Quiet disarms and drops the held words; a composition disarms; the focus waits for the worker's report", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const rust = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8");
  assert.ok(src.includes("async function sendPawsHome("), "one leave for the typed send-in, the box command and the tray");
  assert.ok(src.includes('if (c.target === "paws" && c.act === "in" && pawsMode === "chat") { closePanel(); if ((await sendPawsHome("typed")) === "left")'));
  assert.ok(src.includes('await (a.act === "in" ? sendPawsHome("box") : invitePaws("typed", null))'));
  assert.ok(src.includes("const ok = await tuckPaws(endEntry, membership);"), "Paws goes home through tuckPaws");
  assert.equal((src.match(/if \(entry\.outcome !== "committed" \|\| !entries\.takeHeld\(entry\.g\)\) return true;/g) ?? []).length, 1);
  assert.ok(/cancelTalk\("quiet"\);\s*void invoke\("duo_entry_disarm"\)[\s\S]{0,300}if \(entries\.dropHeld\(\) !== null\) \{ restorer\.give\(sendQueue\.takeAll\(\)\);/.test(src));
  assert.ok(/boxComposing = typeof said === "boolean" \? said : said\.active;\s*if \(boxComposing\) void invoke\("duo_entry_disarm"\)/.test(src));
  assert.ok(src.includes('cleanups.push(await win.listen<{ g: number; ok: boolean }>("duo-entry-focused", (e) => focusWaiters.get(e.payload.g)?.(e.payload.ok)));'));
  assert.ok(rust.includes("let (ok, why) = focus_report(&ENTRY, g, || entry_focus_effect(&app));"), "the worker checks under the gate's lock at the effect");
  assert.ok(rust.includes('let _ = app.emit_to("main", "duo-entry-focused", serde_json::json!({ "g": g, "ok": ok, "why": why }));'), "and reports the effect's own result");
  assert.ok(rust.includes("if win.is_visible().unwrap_or(false) && BOX_ENGAGED.load(Ordering::SeqCst) && has_keyboard(&win) { return Ok(()); }"), "the effect checks that the box got the keyboard, within a bounded wait");
  assert.ok(rust.includes("pub async fn duo_entry_gen(g: u64)") && rust.includes("pub async fn duo_entry_disarm()"), "the page's end and disarm wait for the lock off the main thread");
});

// R1 of #28 (Codex X1): a press deferred during an entry is bound to that entry and its outcome. The real Entries, DeferredPress, onDeferredEvent and entryTurn.
function boundPage(pr: ReturnType<typeof program>, entries: Entries) {
  const pg = pageSide(pr);
  const deferred = new DeferredPress();
  pg.page.takeDeferred = (g) => deferred.take(g);
  pg.page.settled = (g, o) => deferred.settled(g, o);
  const routed: string[] = []; const logs: string[] = [];
  const event = (payload: string) => onDeferredEvent(payload, entries, deferred, { chat: true, log: (l) => logs.push(l), press: (x) => routed.push(x), legacy: (x) => routed.push("legacy " + x) });
  const close = () => { deferred.closed(); entries.end(); }; // the page's endEntry
  return { pg, deferred, routed, logs, event, close };
}

test("R1: an event kept for the entry in progress is routed once, after its commit or failure", async () => {
  for (const ok of [true, false]) {
    const pr = program(); pr.boxVisible = true; pr.memberMode = "hold";
    const entries = new Entries(); const b = boundPage(pr, entries);
    const run = entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
    await ticks();
    const g = entries.current(); assert.ok(g > 0);
    assert.equal(b.event("shortcut@" + g), "kept");
    if (ok) pr.releaseMember(); else { await pr.advance(ENTRY_DEADLINE_MS); await pr.advance(ENTRY_DEADLINE_MS); }
    assert.equal((await run).outcome, ok ? "committed" : "failed");
    assert.deepEqual(b.pg.done, ["shortcut"]);
    assert.deepEqual(b.routed, []); // routed by the entry's own settle, not by the event handler
  }
});

test("R1: delivery after an explicit close is dropped, not replayed as a solo press", async () => {
  const pr = program(); pr.memberMode = "hold";
  const entries = new Entries(); const b = boundPage(pr, entries);
  const run = entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
  await ticks();
  const g = entries.current();
  b.close(); pr.releaseMember(); pr.memberMode = "auto";
  assert.equal((await run).outcome, "closed");
  assert.equal(b.event(`shortcut@${g}`), "dropped");
  assert.deepEqual(b.routed, []);
  assert.deepEqual(b.pg.done, []);
});

test("T3c: explicit close drops an IME-deferred entry and its old shortcut immediately", async () => {
  const pr = program();
  pr.compose(true);
  const entries = new Entries();
  const b = boundPage(pr, entries);
  const run = entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
  await ticks();
  const g = entries.current();
  assert.ok(g > 0);
  assert.equal(b.event("shortcut@" + g), "kept");
  assert.deepEqual(pr.calls, []);

  b.close();
  assert.equal((await run).outcome, "closed", "close does not wait for composition");
  pr.compose(false);
  await ticks();
  assert.equal(b.event("shortcut@" + g), "dropped");
  assert.deepEqual(pr.calls, []);
  assert.deepEqual(b.pg.done, []);
  assert.deepEqual(b.routed, []);
});

test("R1: delivery after a normal settle is routed once; a second delivery of the same event is dropped", async () => {
  const pr = program(); pr.boxVisible = true;
  const entries = new Entries(); const b = boundPage(pr, entries);
  assert.equal((await entryTurn(entries, "@Paws hello", pr.host(), b.pg.page)).outcome, "committed");
  const g = entries.generation;
  assert.equal(b.event(`double click@${g}`), "replay");
  assert.deepEqual(b.routed, ["double click"]);
  assert.equal(b.event(`double click@${g}`), "dropped");
  assert.deepEqual(b.routed, ["double click"]);
});

test("R1: a press kept and routed at the settle is not routed again by its late event (commit or failure)", async () => {
  for (const ok of [true, false]) {
    const pr = program(); pr.boxVisible = ok; pr.memberMode = "hold";
    const entries = new Entries(); const b = boundPage(pr, entries);
    const run = entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
    await ticks();
    const g = entries.current();
    assert.equal(b.event("shortcut@" + g), "kept");
    if (ok) pr.releaseMember(); else { await pr.advance(ENTRY_DEADLINE_MS); await pr.advance(ENTRY_DEADLINE_MS); }
    assert.equal((await run).outcome, ok ? "committed" : "failed");
    assert.deepEqual(b.pg.done, ["shortcut"]); // routed once by the settle
    assert.equal(b.event("shortcut@" + g), "dropped"); // the same event arriving late
    assert.deepEqual(b.routed, []);
    assert.deepEqual(b.pg.done, ["shortcut"]); // 1 route call in all
  }
});

test("R1: a close after a settle also drops a late event of that entry", async () => {
  const pr = program(); pr.boxVisible = true;
  const entries = new Entries(); const b = boundPage(pr, entries);
  await entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
  const g = entries.generation;
  b.close();
  assert.equal(b.event(`shortcut@${g}`), "dropped");
  assert.deepEqual(b.routed, []);
});

test("R1: an event of an older entry arriving while a newer one is in progress is not kept for the newer one", async () => {
  const pr = program(); pr.boxVisible = true;
  const entries = new Entries(); const b = boundPage(pr, entries);
  await entryTurn(entries, "@Paws hello", pr.host(), b.pg.page);
  const g1 = entries.generation;
  pr.memberMode = "hold";
  const run2 = entryTurn(entries, "@Paws again", pr.host(), b.pg.page);
  await ticks();
  assert.ok(entries.current() > g1);
  assert.equal(b.event(`shortcut@${g1}`), "dropped");
  pr.releaseMember(); pr.memberMode = "auto";
  await run2;
  assert.deepEqual(b.routed, []);
  assert.deepEqual(b.pg.done, []);
});

test("R1: an event with no entry named is dropped, and a press kept for one entry is never handed to another", () => {
  const entries = new Entries(); const d = new DeferredPress();
  assert.equal(d.onEvent("shortcut", entries), "dropped");
  assert.equal(d.onEvent("shortcut@0", entries), "dropped");
  assert.deepEqual(DeferredPress.parse("double click@12"), { press: "double click", g: 12 });
  d.keep("shortcut", 3); assert.equal(d.take(4), null); assert.equal(d.take(3), null); // taken once, whoever asked
});

test("R1: the page closes its deferred press with every end of an entry, and the native side names the entry", () => {
  const page = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(/function endEntry\(reason: string\) \{\s*deferred\.closed\(\);/.test(page));
  const rust = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8");
  assert.ok(rust.includes('deferred_payload(p.name(), eg)') && rust.includes('deferred_payload("shortcut", g)'));
});

test("T3b2 row 30a: a lost box moves what it had not acknowledged, then the unsent text, to the solo input; later returns follow until the box is used again", () => {
  const sent: string[] = [];
  let solo: { id: string; text: string }[] = [];
  const r = new Restorer(async (id) => { sent.push(id); }, (l) => (solo = l));
  r.give(["a"]); // sent to the box, never acknowledged
  r.loseBox(["waiting", "draft"]);
  assert.deepEqual(solo.map((x) => x.text), ["a", "waiting\ndraft"]);
  r.give(["from the entry's rollback"]);
  assert.equal(solo.length, 3);
  assert.deepEqual(sent, ["r1"], "nothing goes to the lost box again");
  r.retry(); // a new box page is ready: the solo returns stay the solo input's
  assert.deepEqual(sent, ["r1"]);
  r.boxUsed();
  r.give(["b"]);
  assert.deepEqual(sent, ["r1", "r4"]);
  assert.equal(solo.length, 3);
});

test("T3b2 rows 30a and 30c: a return is applied once across a loss, a resend of the view and a repeated acknowledgement", () => {
  let solo: { id: string; text: string }[] = [];
  const r = new Restorer(async () => {}, (l) => (solo = l));
  r.loseBox(["x"]);
  r.loseBox([""]); // a second loss with nothing new adds nothing
  assert.equal(solo.length, 1);
  const bubble = new RestoreInbox();
  let draft = "";
  for (let n = 0; n < 3; n++) for (const i of solo) draft = bubble.apply(draft, i.id, i.text).draft; // the view is sent again while unacknowledged
  assert.equal(draft, "x");
  r.acked("r1"); r.acked("r1");
  assert.deepEqual(solo, []);
  assert.deepEqual(r.waiting(), []);
});

test("Codex 2026-12-23: a loss in any order of apply, mirror and the two acknowledgements leaves exactly one copy", () => {
  for (const order of ["applied-mirrored", "applied-not-mirrored", "ack-after-loss", "acked-before-loss", "not-applied"]) {
    let solo: { id: string; text: string }[] = [];
    const sent: [string, string][] = [];
    const r = new Restorer(async (id, text) => { sent.push([id, text]); }, (l) => (solo = l));
    const mirror = new BoxMirror(), box = new RestoreInbox();
    mirror.arrive("p1", 1);
    r.give(["alpha"]);
    let draft = "";
    if (order !== "not-applied") draft = box.apply(draft, "r1", "alpha").draft;
    if (order === "applied-mirrored") mirror.draft("p1", draft, box.ids());
    if (order === "acked-before-loss") { mirror.draft("p1", draft, box.ids()); r.acked("r1", "box"); }
    mirror.destroyed(1);
    const lost = mirror.take();
    r.loseBox([lost.draft], lost.applied);
    if (order === "ack-after-loss") { r.acked("r1", "box"); assert.equal(mirror.isCurrent("p1"), false); }
    mirror.draft("p1", "late", ["r1"]); // a late draft of the retired page
    mirror.destroyed(1);
    assert.equal(mirror.take().draft, "", order);
    const bubble = new RestoreInbox();
    let got = "";
    for (let n = 0; n < 2; n++) for (const i of solo) got = bubble.apply(got, i.id, i.text).draft;
    assert.equal(got, "alpha", order);
  }
});

test("a failed invitation from the bubble gives its text to the bubble only, and the box's own returns stay", () => {
  let solo: { id: string; text: string }[] = [];
  const sent: string[] = [];
  const r = new Restorer(async (_id, t) => { sent.push(t); }, (l) => (solo = l));
  r.giveSolo(["gọi Paws", "tin chờ"]);
  r.give(["b"]);
  assert.deepEqual(solo.map((x) => x.text), ["gọi Paws\ntin chờ"]);
  assert.deepEqual(sent, ["b"]);
});

test("T3b2 row 30a: the mirror gives the lost page's draft once, on a destroy and on a reload", () => {
  const m = new BoxMirror();
  assert.equal(m.arrive("p1", 1), "new");
  m.draft("p1", "half a sentence");
  assert.equal(m.destroyed(1), "visit");
  assert.equal(m.take().draft, "half a sentence");
  assert.equal(m.take().draft, "");
  assert.equal(m.arrive("p2", 2), "new", "a box made again is not a reload");
  m.draft("p2", "typed before the reload");
  m.draft("p3", "", []); // the reloaded page reports its empty field before it says it is ready
  assert.equal(m.arrive("p3", 2), "reload");
  assert.equal(m.take().draft, "typed before the reload");
  assert.equal(m.arrive("p3", 2), "stale", "the window has ended: neither page is the box");
});

test("T3b2: the pages are wired to it (the draft mirrored outside composition, the loss handled before anything is sent to the new page)", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const page = read("../routes/+page.svelte");
  assert.match(page, /lostVisit: \(how\) => boxLost\(how\), newestEntry: \(\) => entries\.newest\(\), reloaded: \(w\) => void invoke\("chatbox_lost", \{ w \}\)/);
  assert.match(page, /box\.loadedAgain\(e\.payload\)/);
  assert.match(page, /if \(box\.action\(e\.payload\)\) onBoxAction\(e\.payload\);/);
  assert.match(page, /typeof said !== "boolean" && !box\.composing\(said\)/);
  assert.match(page, /if \(!box\.ready\(e\.payload\)\) return;/);
  assert.match(page, /box\.lost\(e\.payload\)/);
  assert.match(page, /box\.idleAsk\(e\.payload, \{ pending: fadeHeld\(fadePending\(\)\), inviting: invitation !== null \}\)/);
  assert.match(page, /returned: soloReturns/);
  assert.match(read("../routes/chatbox/+page.svelte"), /if \(!composing\) void emitTo\("main", "chatbox-draft"/);
  const bubble = read("../routes/bubble/+page.svelte");
  assert.match(bubble, /returns\.apply\(draft, item\.id, item\.text\)/);
  assert.doesNotMatch(bubble.slice(bubble.indexOf("returns.apply"), bubble.indexOf("function send()")), /send\(|\.focus\(/, "a return sends nothing and takes no focus");
});

// Codex on #29 (2026-12-23): a box lost while an entry is held. The page's own endEntry and boxLost run as written, with the real Entries, entryTurn,
// Membership, SendQueue, Restorer and BoxMirror.
function pageLoss(env: Record<string, unknown>) {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const fn = (name: string) => { const a = src.indexOf(`  function ${name}(`); assert.ok(a > 0, name); return src.slice(a, src.indexOf("\n  }\n", a) + 4); };
  const body = stripTypeScriptTypes("const cancelInvitation = () => {};\n" + fn("endEntry") + fn("boxLost"));
  return new Function("env", `with (env) { ${body}; return boxLost; }`)({ loseDraft, ...env }) as (how: string) => void;
}

test("a box lost during a held entry, in every order of the earlier return's apply, mirror and acknowledgement: each text exactly once, in the bubble", async () => {
  const stages = ["join held", "focus held"] as const;
  const earlier = ["not applied", "applied, not mirrored", "applied and mirrored", "acked before", "ack after"] as const;
  let cases = 0;
  for (const stage of stages) for (const how of ["destroyed", "reloaded"] as const) for (const r1 of earlier) for (const typed of ["", "half typed"]) {
    const name = `${stage} / ${how} / ${r1} / draft "${typed}"`;
    const prog = program();
    if (stage === "join held") prog.memberMode = "hold"; else prog.focusMode = "hold";
    const base = pageSide(prog);
    let solo: { id: string; text: string }[] = [];
    const sent: string[] = [];
    const restorer = new Restorer(async (id) => { sent.push(id); }, (l) => (solo = l));
    const mirror = new BoxMirror(), boxInbox = new RestoreInbox();
    mirror.arrive("p1", 1);
    restorer.give(["alpha"]);
    let draft = typed;
    if (r1 !== "not applied") draft = boxInbox.apply(draft, "r1", "alpha").draft;
    if (r1 === "applied, not mirrored") mirror.draft("p1", typed, []); else mirror.draft("p1", draft, boxInbox.ids());
    if (r1 === "acked before") restorer.acked("r1", "box");
    const entries = new Entries();
    const sq = new SendQueue(async () => { await new Promise<void>(() => {}); }, async () => {});
    sq.send("@Paws hello", 0); sq.send("B", 0);
    const page: EntryPage = { ...base.page, takeWaiting: () => sq.takeAll(), giveBack: (t) => void restorer.give(t), setGen: (g) => { restorer.boxUsed(); prog.setGen(g); } };
    const done = entryTurn(entries, "@Paws hello", prog.host(), page);
    await ticks();
    assert.ok(entries.pending(), `${name}: the entry is held`);
    const boxLost = pageLoss({
      entries, restorer, boxMirror: mirror, sendQueue: sq, deferred: { closed: () => {} }, sendGate: { end: () => {} }, invoke: async () => {},
      boxComposing: false, compositionWaiters: [], soloReturns: [],
    });
    if (how === "destroyed") { mirror.destroyed(1); boxLost(how); } else { assert.equal(mirror.arrive("p2", 1), "reload"); boxLost(how); }
    if (r1 === "ack after" && mirror.isCurrent("p1")) restorer.acked("r1", "box");
    if (stage === "join held") { prog.releaseMember(); await ticks(); while (prog.heldMemberCount()) { prog.releaseMember(); await ticks(); } }
    else while (prog.heldFocusCount()) { prog.releaseFocus(); await ticks(); }
    await done;
    const bubble = new RestoreInbox();
    let got = "";
    for (let n = 0; n < 2; n++) for (const i of solo) got = bubble.apply(got, i.id, i.text).draft;
    const lines = got.split("\n");
    for (const t of ["alpha", "@Paws hello", "B", ...(typed ? [typed] : [])]) assert.equal(lines.filter((l) => l === t).length, 1, `${name}: "${t}" in ${JSON.stringify(lines)}`);
    assert.equal(lines.length, typed ? 4 : 3, `${name}: ${JSON.stringify(lines)}`);
    assert.equal(prog.member, false, `${name}: Paws is not a member`);
    cases++;
  }
  assert.equal(cases, 40);
});

test("Codex on #29: a return during a composition waits; after the composition it is in the field once, and a candidate is never mirrored", () => {
  for (const end of ["composition ends", "box destroyed", "box reloaded"] as const) {
    let solo: { id: string; text: string }[] = [];
    const r = new Restorer(async () => {}, (l) => (solo = l));
    const mirror = new BoxMirror(), inbox = new RestoreInbox();
    mirror.arrive("p1", 1);
    mirror.draft("p1", "typed ", []); // the last settled draft; the candidate "ti" is in the field and not reported
    let field = "typed ti", composing = true;
    const mirrored: string[] = ["typed "];
    const held = new HeldReturns((id, text) => {
      field = inbox.apply(field, id, text).draft;
      mirrored.push(field);
      mirror.draft("p1", field, inbox.ids());
      r.acked(id, "box");
    });
    r.give(["alpha"]);
    held.arrive(composing, "r1", "alpha");
    held.arrive(composing, "r1", "alpha"); // a retry
    assert.deepEqual(mirrored, ["typed "], end);
    assert.equal(r.waiting().length, 1, "not acknowledged while composing");
    if (end === "composition ends") {
      composing = false; field = "typed tí"; held.settled(); held.settled();
      assert.equal(field, "typed tí\nalpha");
      assert.deepEqual(mirrored, ["typed ", "typed tí\nalpha"]);
      assert.equal(r.waiting().length, 0);
    } else {
      if (end === "box destroyed") mirror.destroyed(1); else assert.equal(mirror.arrive("p2", 1), "reload");
      const lost = mirror.take();
      r.loseBox([lost.draft], lost.applied);
      const got = solo.map((x) => x.text);
      assert.deepEqual(got, ["alpha", "typed "], end);
      assert.ok(!got.join().includes("ti"), "no candidate");
    }
  }
  const page = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8");
  assert.ok(page.includes('returnsHeld.arrive(composing, e.payload.id, e.payload.text)'));
  assert.match(page, /oncompositionend=\{\(\) => \{ composing = false;[^\n]*returnsHeld\.settled\(\);/);
  const bubble = readFileSync(new URL("../routes/bubble/+page.svelte", import.meta.url), "utf8");
  assert.ok(bubble.includes("if (!list || composingField) return;"), "the bubble holds a return too");
  assert.match(bubble, /view\.giveBack : undefined;\r?\n    if \(composingField\) return;/);
});

test("Codex on #29: a box lost during the entry, the native effect held and released late: nothing shows or takes the keyboard, the texts go back once", async () => {
  for (const stage of ["join held", "show held in Quiet", "focus held"] as const) {
    const prog = program();
    if (stage === "join held") prog.memberMode = "hold";
    else if (stage === "focus held") prog.focusMode = "hold";
    else prog.setQuiet(true);
    const base = pageSide(prog);
    let solo: { id: string; text: string }[] = [];
    const restorer = new Restorer(async () => {}, (l) => (solo = l));
    const entries = new Entries();
    const sq = new SendQueue(async () => { await new Promise<void>(() => {}); }, async () => {});
    sq.send("@Paws hello", 0); sq.send("B", 0); sq.send("C", 0);
    const page: EntryPage = { ...base.page, takeWaiting: () => sq.takeAll(), giveBack: (t) => void restorer.give(t), setGen: (g) => { restorer.boxUsed(); prog.setGen(g); } };
    const done = entryTurn(entries, "@Paws hello", prog.host(), page);
    await ticks();
    pageLoss({
      entries, restorer, boxMirror: new BoxMirror(), sendQueue: sq, deferred: { closed: () => {} }, sendGate: { end: () => {} }, invoke: async (cmd: string, a?: { g: number }) => { if (cmd === "duo_entry_gen") prog.setGen(a!.g); },
      boxComposing: false, compositionWaiters: [], soloReturns: [],
    })("destroyed");
    while (prog.heldMemberCount()) { prog.releaseMember(); await ticks(); }
    while (prog.heldFocusCount()) { prog.releaseFocus(); await ticks(); }
    prog.runShows(); // the late show thread
    await prog.advance(6000);
    await done;
    assert.equal(prog.boxVisible, false, stage);
    assert.equal(prog.focused, false, stage);
    assert.equal(prog.member, false, stage);
    assert.deepEqual(solo.map((x) => x.text).join("\n").split("\n"), ["@Paws hello", "B", "C"], stage);
  }
});

test("ADR-0203: a box page destroyed by the program is forgotten, not lost", () => {
  const m = new BoxMirror();
  m.arrive("a", 1);
  m.draft("a", "", []);
  m.retired(1);
  assert.equal(m.isCurrent("a"), false);
  assert.equal(m.arrive("b", 2), "new", "the next page is not a reload");
  assert.deepEqual(m.take(), { draft: "", applied: [], back: [] });
});

test("ADR-0203: a return to the box counts until it is acknowledged; one for the bubble does not", () => {
  const r = new Restorer(() => Promise.resolve());
  assert.equal(r.waitsForBox(), false);
  const id = r.give(["hello"])!;
  assert.equal(r.waitsForBox(), true);
  r.acked(id, "box");
  assert.equal(r.waitsForBox(), false);
  r.giveSolo(["hello again"]);
  assert.equal(r.waitsForBox(), false);
});

// ADR-0203 after Codex on #29: one number per box window; the destroy needs a fresh yes
test("ADR-0203: the late end of an old window clears neither the new page nor its draft, in both orders", () => {
  for (const end of ["retired", "destroyed"] as const) {
    const late = new BoxMirror();
    late.arrive("old", 1);
    assert.equal(late.arrive("new", 2), "replaced", "a newer window is not a reload, though the old end has not arrived");
    late.draft("new", "typed");
    if (end === "retired") late.retired(1); else assert.equal(late.destroyed(1), "nothing");
    assert.ok(late.isCurrent("new"));
    assert.equal(late.emptyIn(2), false);
    const inOrder = new BoxMirror();
    inOrder.arrive("old", 1);
    if (end === "retired") inOrder.retired(1); else assert.equal(inOrder.destroyed(1), "visit");
    assert.equal(inOrder.arrive("new", 2), "new");
    assert.ok(inOrder.isCurrent("new"));
  }
  const m = new BoxMirror();
  m.arrive("new", 2);
  assert.equal(m.arrive("old", 1), "stale");
  assert.ok(m.isCurrent("new"));
});

test("ADR-0203: the box is let go only on a fresh empty and idle answer for its own window", () => {
  const idle = { pending: false, inviting: false, returns: false };
  const m = new BoxMirror();
  assert.equal(answerIdle(m, 9, 1, idle), false, "no page yet");
  m.arrive("a", 1);
  assert.equal(answerIdle(m, 9, 1, idle), false, "no draft report yet");
  m.draft("a", "");
  assert.equal(answerIdle(m, 9, 2, idle), false, "another window is asked about");
  assert.equal(answerIdle(m, 9, 1, { ...idle, inviting: true }), false, "an invitation before any entry exists");
  assert.equal(answerIdle(m, 9, 1, { ...idle, returns: true }), false, "a return made since the last look");
  assert.equal(answerIdle(m, 9, 1, { ...idle, pending: true }), false);
  m.draft("a", "x");
  assert.equal(answerIdle(m, 9, 1, idle), false);
  m.draft("a", "");
  assert.equal(m.retiring(), false);
  assert.equal(answerIdle(m, 9, 1, idle), true);
  assert.equal(m.retiring(), true, "nothing is sent to it any more");
  assert.equal(m.lift(8), false, "an earlier question's word");
  assert.equal(m.lift(9), true);
  assert.equal(m.retiring(), false);
  assert.equal(answerIdle(m, 9, 1, idle), false, "a question already said kept to");
  m.lift(11); // the word comes before its question
  assert.equal(answerIdle(m, 11, 1, idle), false);
  assert.equal(m.retiring(), false, "no fence is left behind");
  answerIdle(m, 12, 1, idle);
  m.arrive("b", 2);
  assert.equal(m.retiring(), false, "the next window takes the returns");
  assert.equal(answerIdle(m, 13, 2, idle), false, "the old page's report does not count for the new one");
});

test("ADR-0203: after a yes the returned text reaches the living box when the window stays, and the new one when an invitation started after the yes", async () => {
  const idle = { pending: false, inviting: false, returns: false };
  for (const outcome of ["kept", "retired"] as const) {
    const m = new BoxMirror();
    const got: string[] = [];
    const restorer = new Restorer((id, text) => { if (m.retiring()) return Promise.reject(new Error("retiring")); got.push(text); return Promise.resolve(); });
    m.arrive("a", 1);
    m.draft("a", "");
    assert.equal(answerIdle(m, 4, 1, idle), true); // too late for the program, or followed by an invitation
    restorer.give(["carried"]);
    assert.deepEqual(got, [], "held back");
    if (outcome === "kept") { assert.equal(m.lift(4), true); restorer.retry(); }
    else { m.retired(1); m.arrive("b", 2); restorer.retry(); }
    assert.deepEqual(got, ["carried"], outcome);
  }
  const reloaded = new BoxMirror(); // the pet page was loaded again: it knows no box page
  assert.equal(answerIdle(reloaded, 5, 1, idle), false);
});

test("Codex on #29: the page's own loss path, driven by the shared handler, ends only the entry the loss was about", () => {
  for (const newer of [false, true]) {
    const entries = new Entries();
    const restorer = new Restorer(async () => {});
    const mirror = new BoxMirror();
    const first = entries.begin();
    let token = first;
    if (newer) { entries.end(); token = entries.begin(); }
    const boxLost = pageLoss({ entries, restorer, boxMirror: mirror, sendQueue: { takeAll: () => [] }, deferred: { closed: () => {} }, sendGate: { end: () => {} }, invoke: async () => {}, bubbleOn: true, boxComposing: false, compositionWaiters: [], soloReturns: [] });
    const box = boxEvents(mirror, restorer, { lostVisit: (how) => boxLost(how), newestEntry: () => entries.newest(), reloaded: () => {}, show: () => {} });
    box.ready({ page: "p1", win: 1, draft: "", applied: [] });
    box.lost({ win: 1, late: false, entry: first.g });
    assert.equal(token.live(), newer, newer ? "the entry begun since goes on" : "the lost entry ends");
  }
});
