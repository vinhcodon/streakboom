// Run with: node --test src/lib/delivery.test.ts
// T2b of ADR-0167 (rows 3, 4, 5, 7, 32) as amended by ADR-0175: the read beat on a fake clock, the order A, B, C behind solo work, what goes back on a close
// and in Quiet, a repeated invitation, and the composition guard of the bubble's chat input. The page's own wiring is checked by source at the end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Deliveries, SoloGate, placeLine, readBeat, sayAlone, soloLineText, speakerTag, soloIsStable, bubbleLog, viewIsCurrent, restoreDraft, applyGiveBack, fakeSoloReply, visitErrorLine, type Placement, type SoloStage } from "./delivery.ts";
import { stripTypeScriptTypes } from "node:module";
import { presentAfterPlacing } from "./conversation.ts";
import { SendQueue } from "./send-queue.ts";
import { addressees, isInvitation, summons } from "./duo-command.ts";
import { RestoreInbox, Restorer } from "./entry.ts";
import { addTurn, heard, newRoom } from "./conversation.ts";
import { UI } from "./ui.ts";

const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0)); };

/** A fake clock: `sleep` waits until `advance` has moved the time past it. */
function fakeClock() {
  let now = 0;
  const timers: { at: number; r: () => void }[] = [];
  return {
    now: () => now,
    sleep: (ms: number) => new Promise<void>((r) => { timers.push({ at: now + ms, r }); }),
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        timers.shift();
        now = t.at;
        t.r();
        await flush();
      }
      now = end;
      await flush();
    },
  };
}

// ---------------------------------------------------------------- the read beat

test("the read beat is min(9000, 1500 + 55 x characters) ms", () => {
  assert.equal(readBeat(""), 1500);
  assert.equal(readBeat("Fine, as usual."), 1500 + 55 * 15);
  assert.equal(readBeat("x".repeat(136)), 8980);
  assert.equal(readBeat("x".repeat(137)), 9000, "capped at 9 s");
  assert.equal(readBeat("x".repeat(300)), 9000);
});

test("a line's delivery ends when it was presented AND its read beat has passed, on a fake clock", async () => {
  const c = fakeClock();
  const d = new Deliveries();
  let presented = false;
  const r = d.deliver("Fine, as usual.", async () => { presented = true; return true; }, (ms) => c.sleep(ms));
  assert.equal(d.pending(), 1, "counted from the call, before any await");
  let idle = false;
  void d.idle().then(() => { idle = true; });
  await flush(); // the line is presented and its read beat starts at t = 0
  await c.advance(readBeat("Fine, as usual.") - 1);
  assert.ok(presented);
  assert.equal(idle, false, "1 ms before the end of the read beat it still holds");
  await c.advance(1);
  assert.equal(await r, "delivered");
  assert.equal(idle, true);
  assert.equal(d.pending(), 0);
});

test("a line not presented (Quiet or a cancel during the move, or a failure to present) ends its delivery at once: it never holds the queue", async () => {
  const c = fakeClock();
  const d = new Deliveries();
  assert.equal(await d.deliver("x", async () => false, (ms) => c.sleep(ms)), "not shown");
  assert.equal(await d.deliver("x", async () => { throw new Error("bubble window gone"); }, (ms) => c.sleep(ms)), "not shown");
  assert.equal(d.pending(), 0);
});

test("each line releases only itself; a cut ends every line now, also one still being presented (identity across the await)", async () => {
  const c = fakeClock();
  const d = new Deliveries();
  const one = d.deliver("one", async () => true, (ms) => c.sleep(ms));
  const two = d.deliver("a longer second line", async () => true, (ms) => c.sleep(ms));
  await flush();
  await c.advance(readBeat("one"));
  assert.equal(await one, "delivered");
  assert.equal(d.pending(), 1, "the first line's end does not release the second");
  let release: (v: boolean) => void = () => {};
  const three = d.deliver("held", () => new Promise<boolean>((r) => { release = r; }), (ms) => c.sleep(ms));
  d.cutAll();
  assert.equal(await two, "cut");
  release(true); // the move ends after the cut: the line is not waited for
  assert.equal(await three, "cut");
  assert.equal(d.pending(), 0);
});

// ---------------------------------------------------------------- row 3: A, B, C

/** The page's queue as it is wired (routes/+page.svelte, ADR-0176): dispatch sends; a solo message's line is delivered through `deliveries`; the queue waits
 *  for the group's line chain only (as before T2b), and an invitation is held while a solo line is being delivered. `line` is what Peak says for a message. */
function pageQueue(c: ReturnType<typeof fakeClock>, line: (text: string) => string | null, out = { peak: true, paws: false }) {
  const d = new Deliveries();
  const chain: Promise<void> = Promise.resolve();
  const log: string[] = [];
  const q = new SendQueue(
    async (text) => {
      log.push(`dispatch ${text} @${c.now()}`);
      const said = line(text);
      if (said) void d.deliver(said, async () => { log.push(`presented ${said} @${c.now()}`); return true; }, (ms) => c.sleep(ms));
    },
    async () => { await chain; },
    () => {},
    { holds: (t) => isInvitation(t, out), delivering: () => d.pending() > 0, delivered: () => d.idle() },
  );
  return { q, d, log };
}
const ANSWER = "Fine, as usual.";

for (const [kind, said] of [
  ["an answer", ANSWER],
  ["an error", UI.en.err.unknown],
  ["the cap line", UI.en.capHit[0]],
  ["the offline line", UI.en.err.network],
] as const) {
  test(`row 3, ADR-0176: an invitation B queued behind solo A enters only after A's ${kind} has ended its delivery; then C (fake clock)`, async () => {
    const c = fakeClock();
    const { q, log } = pageQueue(c, (t) => (t === "A" ? said : null));
    assert.equal(q.send("A", 0), "now");
    assert.equal(q.send("gọi Paws", 1), "queued");
    assert.equal(q.send("C", 2), "queued");
    await flush();
    assert.deepEqual(log, ["dispatch A @0", `presented ${said} @0`]);
    await c.advance(readBeat(said) - 1);
    assert.equal(log.length, 2, "B waits through A's whole read beat");
    await c.advance(1);
    assert.deepEqual(log.slice(2), [`dispatch gọi Paws @${readBeat(said)}`, `dispatch C @${readBeat(said)}`], "B first, then C");
  });
}

test("ADR-0176: a plain message behind solo A is not held for A's read beat: it goes as before T2b", async () => {
  const c = fakeClock();
  const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : null));
  q.send("A", 0);
  q.send("B", 1);
  await flush();
  assert.deepEqual(log, ["dispatch A @0", `presented ${ANSWER} @0`, "dispatch B @0"], "B goes once A's call has settled, while A is still being read");
});

test("ADR-0176: an invitation sent after A's call settled, while A's line is still read, waits in the list until the read beat ends", async () => {
  const c = fakeClock();
  const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : null));
  q.send("A", 0);
  await flush();
  await c.advance(1000); // A was answered and is being read; nothing is being handled
  assert.equal(q.send("gọi Paws", 1000), "queued", "held, not sent");
  assert.deepEqual(q.waiting().map((w) => w.text), ["gọi Paws"], "it shows as waiting");
  assert.equal(q.send("C", 1001), "queued", "a message behind it waits behind it");
  await c.advance(readBeat(ANSWER) - 1000 - 1);
  assert.equal(log.length, 2);
  await c.advance(1);
  assert.deepEqual(log.slice(2), [`dispatch gọi Paws @${readBeat(ANSWER)}`, `dispatch C @${readBeat(ANSWER)}`]);
});

test("ADR-0176: a plain B queued before an invitation C goes as before; C waits for A's and B's deliveries", async () => {
  const c = fakeClock();
  const B_LINE = "A longer answer to the second message, read for longer.";
  const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : t === "B" ? B_LINE : null));
  q.send("A", 0);
  q.send("B", 1);
  q.send("gọi Paws", 2);
  await flush();
  assert.deepEqual(log, ["dispatch A @0", `presented ${ANSWER} @0`, "dispatch B @0", `presented ${B_LINE} @0`], "B is not held");
  await c.advance(readBeat(ANSWER));
  assert.equal(log.length, 4, "A's line ended, B's is still read: C still waits");
  await c.advance(readBeat(B_LINE) - readBeat(ANSWER));
  assert.deepEqual(log.slice(4), [`dispatch gọi Paws @${readBeat(B_LINE)}`]);
});

test("rows 4 and 5 with an invitation that waits only on a delivery: it counts as queued; a close takes it with what is behind it, Quiet keeps it", async () => {
  // the close (row 4)
  {
    const c = fakeClock();
    const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : null));
    q.send("A", 0);
    await flush();
    q.send("gọi Paws", 100); // held on A's delivery only
    q.send("C", 101);
    assert.deepEqual(q.takeFrom((t) => isInvitation(t, { peak: true, paws: false })), ["gọi Paws", "C"]);
    await c.advance(readBeat(ANSWER) + 10);
    assert.deepEqual(log, ["dispatch A @0", `presented ${ANSWER} @0`], "neither is sent after the delivery ends");
    assert.equal(q.send("D", 5000), "now", "the queue is free again");
  }
  // Quiet (row 5)
  {
    const c = fakeClock();
    const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : null));
    q.send("A", 0);
    await flush();
    q.send("gọi Paws", 100);
    q.send("C", 101);
    assert.deepEqual(q.keepOnly((t) => isInvitation(t, { peak: true, paws: false })), ["C"]);
    assert.deepEqual(q.waiting().map((w) => w.text), ["gọi Paws"]);
    await c.advance(readBeat(ANSWER));
    assert.deepEqual(log.slice(2), [`dispatch gọi Paws @${readBeat(ANSWER)}`], "the kept invitation goes once A is read; C is never sent");
  }
});

// ---------------------------------------------------------------- a held invitation taken while it waits (the coordinator's probe on 9ba8990)

/** The queue idle, A's line being read, an invitation sent and held in the list. */
async function heldInvitation() {
  const c = fakeClock();
  const pq = pageQueue(c, (t) => (t === "A" ? ANSWER : t === "plain" ? null : null));
  pq.q.send("A", 0);
  await flush();
  await c.advance(500); // A's call settled; its line is being read
  assert.equal(pq.q.send("call Paws", 500), "queued");
  await flush();
  return { c, ...pq };
}
const dispatched = (log: string[]) => log.filter((l) => l.startsWith("dispatch "));

test("a close takes the held invitation (row 4): a plain message sent next goes at once, before A's read beat ends, not after it", async () => {
  const { c, q, log } = await heldInvitation();
  assert.deepEqual(q.takeFrom((t) => isInvitation(t, { peak: true, paws: false })), ["call Paws"]);
  assert.equal(q.send("plain", 600), "now", "nothing is ahead of it any more");
  await flush();
  assert.deepEqual(dispatched(log), ["dispatch A @0", "dispatch plain @500"], "dispatched at once (the fake clock has not moved)");
  await c.advance(readBeat(ANSWER) + 100); // the old wait ends now: it must do nothing
  assert.deepEqual(dispatched(log), ["dispatch A @0", "dispatch plain @500"], "the stale end of the wait dispatches nothing, and nothing twice");
  assert.equal(q.send("later", 9000), "now", "the queue is idle again and works as usual");
  await flush();
  assert.equal(dispatched(log).length, 3);
});

test("the end of a visit takes everything (takeAll): a plain message sent next goes at once", async () => {
  const { c, q, log } = await heldInvitation();
  assert.deepEqual(q.takeAll(), ["call Paws"]);
  assert.equal(q.send("plain", 600), "now");
  await flush();
  assert.deepEqual(dispatched(log), ["dispatch A @0", "dispatch plain @500"]);
  await c.advance(readBeat(ANSWER) + 100);
  assert.deepEqual(dispatched(log), ["dispatch A @0", "dispatch plain @500"]);
});

test("after the take, a new invitation sent while A is still read waits again, and goes once A's read beat ends", async () => {
  const { c, q, log } = await heldInvitation();
  q.takeFrom((t) => isInvitation(t, { peak: true, paws: false }));
  assert.equal(q.send("gọi Paws đi", 600), "queued");
  assert.equal(q.send("behind it", 601), "queued", "a plain message behind the new invitation waits behind it");
  await flush();
  assert.deepEqual(dispatched(log), ["dispatch A @0"]);
  await c.advance(readBeat(ANSWER) - 500 - 1);
  assert.deepEqual(dispatched(log), ["dispatch A @0"]);
  await c.advance(1);
  assert.deepEqual(dispatched(log), ["dispatch A @0", `dispatch gọi Paws đi @${readBeat(ANSWER)}`, `dispatch behind it @${readBeat(ANSWER)}`], "in order, each once");
});

test("Quiet keeps the held invitation (row 5): it keeps waiting until A is read; what Quiet gave back never goes", async () => {
  const { c, q, log } = await heldInvitation();
  q.send("C", 501);
  assert.deepEqual(q.keepOnly((t) => isInvitation(t, { peak: true, paws: false })), ["C"]);
  await flush();
  assert.deepEqual(dispatched(log), ["dispatch A @0"], "still held after the list changed");
  await c.advance(readBeat(ANSWER));
  assert.deepEqual(dispatched(log), ["dispatch A @0", `dispatch call Paws @${readBeat(ANSWER)}`]);
});

test("the hold is only for an invitation: with Paws already in the group a bare @paws is an ordinary message and is not held", async () => {
  const c = fakeClock();
  const { q, log } = pageQueue(c, (t) => (t === "A" ? ANSWER : null), { peak: true, paws: true });
  q.send("A", 0);
  await flush();
  assert.equal(q.send("@paws", 10), "now");
  await flush();
  assert.deepEqual(log, ["dispatch A @0", `presented ${ANSWER} @0`, "dispatch @paws @0"]);
});

test("row 3: A is not in Paws's input: what Paws hears after the invitation holds the invitation, not A or Peak's answer", () => {
  let room = newRoom();
  room = addTurn(room, { from: "person", to: ["peak"], text: "A", at: 0, act: "say" }).room; // solo: sendChat notes it for Peak
  room = addTurn(room, { from: "peak", to: ["person"], text: "Fine, as usual.", at: 1, act: "say" }).room; // mirrorPeak
  const out = { peak: true, paws: true }; // after the entry committed
  room = addTurn(room, { from: "person", to: addressees("@paws hi", out), text: "@paws hi", at: 2, act: "say" }).room;
  assert.deepEqual(heard(room, "paws").map((t) => t.text), ["@paws hi"]);
});

// ---------------------------------------------------------------- row 4: close or tray hide with an invitation queued

test("row 4: a close with an invitation queued gives back the invitation and every message behind it, once, after the existing draft; the ones before it go", async () => {
  const sent: string[] = [];
  let hold: () => void = () => {};
  const q = new SendQueue(async (t) => { sent.push(t); if (t === "A") await new Promise<void>((r) => { hold = r; }); }, async () => {});
  const out = { peak: true, paws: false };
  q.send("A", 0); // being handled
  q.send("X", 1); // a solo message before the invitation
  q.send("call Paws please", 2);
  q.send("C", 3);
  const delivered: { id: string; text: string }[] = [];
  const restorer = new Restorer(async (id, text) => { delivered.push({ id, text }); });
  const back = q.takeFrom((t) => isInvitation(t, out)); // the page, on chatbox-closed, outside an entry
  assert.deepEqual(back, ["call Paws please", "C"]);
  restorer.give(back);
  const inbox = new RestoreInbox();
  const first = inbox.apply("half a sent", delivered[0].id, delivered[0].text);
  assert.equal(first.draft, "half a sent\ncall Paws please\nC", "the existing draft first, then the returned messages in order");
  assert.equal(inbox.apply(first.draft, delivered[0].id, delivered[0].text).applied, false, "a second delivery of the same return changes nothing");
  hold();
  await flush();
  assert.deepEqual(sent, ["A", "X"], "the message before the invitation still goes; the returned ones are never sent by themselves");
  assert.deepEqual(q.takeFrom((t) => isInvitation(t, out)), [], "nothing left to give back");
});

test("row 4: a close with no invitation queued changes nothing in the queue", () => {
  const q = new SendQueue(() => new Promise(() => {}), async () => {});
  q.send("A", 0);
  q.send("X", 1);
  assert.deepEqual(q.takeFrom((t) => isInvitation(t, { peak: true, paws: false })), []);
  assert.deepEqual(q.waiting().map((w) => w.text), ["X"]);
});

// ---------------------------------------------------------------- row 5: Quiet with an invitation queued

test("row 5: Quiet with an invitation queued keeps the invitation; every other unsent message goes back once; Quiet off replays nothing", async () => {
  const sent: string[] = [];
  let hold: () => void = () => {};
  const q = new SendQueue(async (t) => { sent.push(t); if (t === "A") await new Promise<void>((r) => { hold = r; }); }, async () => {});
  const out = { peak: true, paws: false };
  q.send("A", 0);
  q.send("X", 1);
  q.send("gọi Paws ra", 2);
  q.send("C", 3);
  const back = q.keepOnly((t) => isInvitation(t, out)); // the page, on Quiet on, outside an entry
  assert.deepEqual(back, ["X", "C"]);
  assert.deepEqual(q.waiting().map((w) => w.text), ["gọi Paws ra"]);
  hold();
  await flush();
  assert.deepEqual(sent, ["A", "gọi Paws ra"], "the invitation goes (it enters silently in Quiet, row 10); X and C are never sent by themselves");
  assert.deepEqual(q.keepOnly((t) => isInvitation(t, out)), [], "nothing is given back twice");
});

// ---------------------------------------------------------------- row 7 and decision 3

test("row 7: during an entry, other messages and invitations queue in order (FIFO)", async () => {
  const sent: string[] = [];
  let hold: () => void = () => {};
  const q = new SendQueue(async (t) => { sent.push(t); if (t === "gọi Paws") await new Promise<void>((r) => { hold = r; }); }, async () => {});
  q.send("gọi Paws", 0); // the entry is in progress while its dispatch is pending
  q.send("B", 1);
  q.send("gọi Paws đi", 2);
  q.send("C", 3);
  assert.deepEqual(q.waiting().map((w) => w.text), ["B", "gọi Paws đi", "C"]);
  hold();
  await flush();
  assert.deepEqual(sent, ["gọi Paws", "B", "gọi Paws đi", "C"]);
});

test("row 7 and ADR-0167 decision 3: with Paws in the group, a repeated bare @paws is no invitation (no member added) but an ordinary message to Paws", () => {
  const inGroup = { peak: true, paws: true };
  assert.equal(isInvitation("@paws", inGroup), false);
  assert.deepEqual(summons("@paws", inGroup), [], "it calls nobody out");
  assert.deepEqual(addressees("@paws", inGroup), ["paws"], "it is addressed to Paws");
  const solo = { peak: true, paws: false };
  assert.equal(isInvitation("@paws", solo), false, "ADR-0200 decision 1: @paws no longer invites");
  assert.equal(isInvitation("@paws what do you think", solo), false);
  assert.equal(isInvitation("gọi Paws ra", solo), true);
  assert.equal(isInvitation("call Paws", solo), true);
  assert.equal(isInvitation("@peak hi", solo), false);
  assert.equal(isInvitation("I like paws", solo), false, "a name in a sentence calls nobody");
  assert.equal(isInvitation("send Paws in", solo), false);
});

// ---------------------------------------------------------------- the page uses these boundaries (source checks)

test("the page and the bubble use these boundaries", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const bubble = readFileSync(new URL("../routes/bubble/+page.svelte", import.meta.url), "utf8");
  assert.ok(src.includes("async () => { let c: Promise<void>; do { c = lineChain; await c; } while (c !== lineChain); },"), "between messages the queue waits for the group's lines only, as before T2b");
  assert.ok(src.includes("{ holds: (t) => isInvitation(t, outNow()), delivering: () => deliveries.pending() > 0, delivered: () => deliveries.idle() },"), "only an invitation is held on the solo deliveries (ADR-0176)");
  const now = src.slice(src.indexOf("async function sendChatNow("), src.indexOf("// Every few chat messages"));
  assert.equal((now.match(/soloSay\(/g) ?? []).length, 4, "the cap or rate line, the canned answer, the answer and the error line are delivered");
  assert.ok(!/void sayAs\("peak"/.test(now), "no solo line is said without being delivered");
  assert.ok(/function soloSay\(text: string, user\?: string\) \{\s*void sayAlone\(deliveries, soloStage, text, user\);/.test(src), "solo lines go through the shared continuation");
  assert.ok(src.includes("gen: () => lineGen,") && src.includes("place: (t, wanted) => sayAs(\"peak\", t, wanted),"), "with the line generation as their identity, passed to the placement");
  assert.ok(src.includes("return placeLine(placement, pet, text, wanted);"), "sayAs is the shared placement");
  assert.ok(src.includes('chatReply = soloLineText({ kind: "gate", gate }, ui,') && src.includes('chatReply = soloLineText({ kind: "error", err: k }, ui, () => 0);'), "the cap, rate and error words come from the shared function");
  assert.ok(src.includes("await pause(readBeat(l.text));"), "the group's lines use the same read beat");
  assert.ok(/chatbox-closed[\s\S]{0,700}if \(duoOn && !entries\.busy\(\)\) \{\s*const back = sendQueue\.takeFrom\(\(t\) => isInvitation\(t, outNow\(\)\)\);/.test(src), "row 4 on a close, outside an entry");
  assert.ok(/else if \(!entries\.busy\(\)\) \{[\s\S]{0,400}const back = sendQueue\.keepOnly\(\(t\) => isInvitation\(t, out\)\);/.test(src), "row 5 on Quiet, outside an entry");
  assert.ok(bubble.includes('onkeydown={(e) => chatEnterSends(e) && send()}'), "the solo chat input uses the #30 guard regardless of experiment state");
  assert.ok(src.includes("...(duoOn ? { duo: true } : {}),"), "C2 still gets the experiment-only settled draft mirror");
  assert.match(bubble, /if \(e\.payload\.kind !== "chat"\) composingField = false;\s+view = e\.payload;/);
  assert.ok(bubble.includes('onkeydown={(e) => chatEnterSends(e) && submitInput()}'), "the short naming field also uses the #30 guard");
});

// ---------------------------------------------------------------- Codex's return R1: a cancelled solo line is never shown or counted after an await

/** The page's native boundary with its calls held: `chatbox_showing` and `duo_bubble_to` answer only when the test releases them. */
function heldNative() {
  const shown: string[] = [];
  const logs: string[] = [];
  let quiet = false;
  const box: { release: (v: boolean) => void }[] = [];
  const bubble: { release: (v: boolean) => void }[] = [];
  const hold = (list: { release: (v: boolean) => void }[]) => new Promise<boolean>((r) => list.push({ release: r }));
  const n: Placement = {
    boxShowing: () => hold(box),
    bubbleTo: () => hold(bubble),
    quiet: () => quiet,
    away: () => false,
    show: (_pet, text) => { shown.push(text); },
    log: (line) => { logs.push(line); },
  };
  return { n, shown, logs, box, bubble, setQuiet: (q: boolean) => { quiet = q; } };
}

/** The page's solo stage over that boundary: the line generation moved by every cancel (cancelTalk calls supersede), the row, the read beat on a fake clock. */
function stage(nat: ReturnType<typeof heldNative>, c: ReturnType<typeof fakeClock>) {
  let gen = 0;
  const rows: string[] = [];
  const s: SoloStage = {
    gen: () => gen,
    place: (text, wanted) => placeLine(nat.n, "peak", text, wanted),
    mirror: (_user, line) => { rows.push(line); },
    sleep: (ms) => c.sleep(ms),
    log: (line) => { nat.logs.push(line); },
  };
  return { s, rows, cancel: () => { gen++; } };
}

for (const how of ["clear", "visit-end"] as const) {
  test(`R1: ${how} while the bubble is being placed: the line is never shown, not logged shown, and its delivery is cut`, async () => {
    const c = fakeClock();
    const nat = heldNative();
    const st = stage(nat, c);
    const d = new Deliveries();
    const r = sayAlone(d, st.s, "old A", "A");
    await flush();
    nat.box.shift()!.release(false); // the box is hidden: the bubble is placed
    await flush();
    assert.equal(nat.bubble.length, 1, "the placement is held");
    st.cancel(); d.cutAll(); // cancelTalk("clear" | "visit-end"): the generation moves and the delivery is cut
    nat.bubble.shift()!.release(true);
    await flush();
    nat.box.shift()?.release(false); // the check at the moment of showing
    await flush();
    assert.deepEqual(nat.shown, [], "never shown");
    assert.ok(!nat.logs.some((l) => l.startsWith("shown ")), "not logged as shown");
    assert.equal(await r, "cut");
  });
}

test("R1: Quiet on, the talk cancelled, Quiet off, all while the bubble is placed: the old line is not revived", async () => {
  const c = fakeClock();
  const nat = heldNative();
  const st = stage(nat, c);
  const d = new Deliveries();
  const r = sayAlone(d, st.s, "old A", "A");
  await flush();
  nat.box.shift()!.release(false);
  await flush();
  nat.setQuiet(true); st.cancel(); nat.setQuiet(false); // quiet-changed on, cancelTalk("quiet"), quiet-changed off
  nat.bubble.shift()!.release(true);
  await flush();
  nat.box.shift()?.release(false);
  await flush();
  assert.deepEqual(nat.shown, []);
  assert.equal(await r, "not shown", "not counted as delivered");
  assert.ok(!nat.logs.some((l) => l.includes("delivered")));
});

test("R1: a touch (cancelTalk(\"touch\")) while the line is placed drops it too, as it drops the group's pending lines (row 29, #11)", async () => {
  const c = fakeClock();
  const nat = heldNative();
  const st = stage(nat, c);
  const d = new Deliveries();
  const r = sayAlone(d, st.s, "old A", "A");
  await flush();
  nat.box.shift()!.release(false);
  await flush();
  st.cancel();
  nat.bubble.shift()!.release(true);
  await flush();
  nat.box.shift()?.release(false);
  assert.equal(await r, "not shown");
  assert.deepEqual(nat.shown, []);
});

test("R1: with the box showing, a line cancelled during that await is not counted as the box's presentation", async () => {
  const c = fakeClock();
  const nat = heldNative();
  const st = stage(nat, c);
  const d = new Deliveries();
  const r = sayAlone(d, st.s, "old A", "A");
  await flush();
  st.cancel(); // while chatbox_showing is pending
  nat.box.shift()!.release(true);
  assert.equal(await r, "not shown");
  assert.equal(d.pending(), 0, "it holds nothing");
});

test("R1 control: an uncancelled line is placed, shown once, logged shown, and delivered after its read beat", async () => {
  const c = fakeClock();
  const nat = heldNative();
  const st = stage(nat, c);
  const d = new Deliveries();
  const r = sayAlone(d, st.s, "Fine, as usual.", "A");
  assert.deepEqual(st.rows, ["Fine, as usual."], "the row is added to the talk at once");
  await flush();
  nat.box.shift()!.release(false);
  await flush();
  nat.bubble.shift()!.release(true);
  await flush();
  nat.box.shift()!.release(false);
  await flush();
  assert.deepEqual(nat.shown, ["Fine, as usual."]);
  assert.ok(nat.logs.includes("shown peak 15"));
  await c.advance(readBeat("Fine, as usual."));
  assert.equal(await r, "delivered");
});

// the page's solo settlement, through the same functions the page runs (soloLineText, sayAlone, placeLine), held at the native boundary
for (const [kind, outcome] of [
  ["the cap line", { kind: "gate", gate: "cap" }],
  ["the rate-limit line", { kind: "gate", gate: "cooldown" }],
  ["an error line", { kind: "error", err: "unknown" }],
  ["the offline line", { kind: "error", err: "network" }],
] as const) {
  test(`settlement of ${kind}: the page's words, presented then read; an invitation waits for it; a clear during the placement releases it at once`, async () => {
    const text = soloLineText(outcome, UI.en, () => 0);
    assert.equal(text, outcome.kind === "gate" ? (outcome.gate === "cap" ? UI.en.capHit[0] : UI.en.err.rate_limit) : UI.en.err[outcome.err]);
    for (const cancelIt of [false, true]) {
      const c = fakeClock();
      const nat = heldNative();
      const st = stage(nat, c);
      const d = new Deliveries();
      const sent: string[] = [];
      const q = new SendQueue(async (m) => { sent.push(`${m}@${c.now()}`); if (m === "A") void sayAlone(d, st.s, text, "A"); }, async () => {}, () => {},
        { holds: (m) => isInvitation(m, { peak: true, paws: false }), delivering: () => d.pending() > 0, delivered: () => d.idle() });
      q.send("A", 0);
      q.send("gọi Paws", 1);
      await flush();
      nat.box.shift()!.release(false);
      await flush();
      if (cancelIt) {
        st.cancel(); d.cutAll(); // a clear while the bubble is placed
        await flush();
        assert.deepEqual(sent, ["A@0", "gọi Paws@0"], "the invitation is released at once");
        nat.bubble.shift()!.release(true);
        await flush();
        nat.box.shift()?.release(false);
        await flush();
        assert.deepEqual(nat.shown, [], "and the cancelled line never shows");
      } else {
        nat.bubble.shift()!.release(true);
        await flush();
        nat.box.shift()!.release(false);
        await flush();
        assert.deepEqual(nat.shown, [text]);
        await c.advance(readBeat(text) - 1);
        assert.deepEqual(sent, ["A@0"], "held through the read beat");
        await c.advance(1);
        assert.deepEqual(sent, ["A@0", `gọi Paws@${readBeat(text)}`]);
      }
    }
  });
}

test("R1 on the page's own code: soloSay, sayAs and cancelTalk as written in +page.svelte, run with the native calls held (Codex's probe)", async () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const slice = (a: string, b: string) => { const i = src.indexOf(a), j = src.indexOf(b); assert.ok(i >= 0 && j > i, `found ${a}`); return src.slice(i, j); };
  const bodies = slice("  function soloSay(", "  function syncLog(") + slice("  async function sayAs(", "  function enqueueLine(") + slice("  function cancelTalk(", "  function mirrorPeak(");
  for (const how of ["clear", "quiet", "control"] as const) {
    const d = new Deliveries();
    const events: string[] = [];
    let release: (v: boolean) => void = () => {};
    const held = new Promise<boolean>((r) => { release = r; });
    const invoke = async (name: string, a?: { line?: string }) =>
      name === "chatbox_showing" ? false : name === "duo_bubble_to" ? (events.push("place pending"), held) : name === "duo_log" ? void events.push(a?.line ?? "") : undefined;
    const code = 'let quiet = false, away = false, bubbleWho = null, pose = "idle", chatPhase = "reply", lineGen = 0;' +
      "function supersede() { lineGen++; }" + // the page's supersede moves the line generation (lineGen = presenter.gen)
      stripTypeScriptTypes(bodies) + "; return { soloSay, cancelTalk, setQuiet: (q) => { quiet = q; } };";
    const api = new Function("deliveries", "presentAfterPlacing", "placeLine", "sayAlone", "invoke", "pause", "showBubble", "endEntry", "soloWork", "talk", "enter", "mirrorPeak", code)(
      d, presentAfterPlacing, placeLine, sayAlone, invoke, () => Promise.resolve(), (t: string) => events.push(`SHOW ${t}`), () => {}, { cancel() {} }, { cancel() {} }, () => {}, () => {});
    api.soloSay("old A");
    await flush();
    if (how === "clear") api.cancelTalk("clear");
    if (how === "quiet") { api.setQuiet(true); api.cancelTalk("quiet"); api.setQuiet(false); }
    release(true);
    await flush(12);
    if (how === "control") assert.ok(events.includes("SHOW old A"), `the control shows (${events.join(" | ")})`);
    else assert.ok(!events.includes("SHOW old A"), `${how}: never shown (${events.join(" | ")})`);
  }
});

// ADR-0199: the speaker's name tag shows only while Paws is in the room
test("speakerTag: Peak alone has no tag, Peak with Paws in the room has one, Paws' own line keeps it", () => {
  assert.equal(speakerTag("peak", false), null, "solo: no tag, as in the regular version");
  assert.equal(speakerTag("peak", true), "peak", "a line while Paws is present");
  assert.equal(speakerTag("paws", true), "paws");
  assert.equal(speakerTag("paws", false), "paws", "Paws' line keeps its tag whatever the presence read says");
  assert.equal(speakerTag("someone", true), null, "an unknown pet gets none");
});

test("the page places a line with speakerTag and the Paws-out state, and no other path sets the tag", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(src.includes("bubbleWho = speakerTag(pet, pawsOutNow);"), "the placement's show callback uses the helper");
  assert.ok(!src.includes("bubbleWho = pet"), "the pet is never copied into the tag directly");
});

// ADR-0199 (amended): Peak alone in its bubble is the regular version: no talk log, no name tags, no queue
test("soloIsStable: only the bubble, Paws not in the room, nothing in progress or waiting", () => {
  const base = { panel: "chat", pawsOut: false, entryBusy: false, queued: 0, dispatching: false };
  assert.equal(soloIsStable(base), true);
  assert.equal(soloIsStable({ ...base, pawsOut: true }), false, "Paws in the room: the queue and the log");
  assert.equal(soloIsStable({ ...base, panel: "none" }), false, "not the bubble's chat");
  assert.equal(soloIsStable({ ...base, entryBusy: true }), false, "an entry in progress");
  assert.equal(soloIsStable({ ...base, queued: 1 }), false, "something waits: order is kept");
  assert.equal(soloIsStable({ ...base, dispatching: true }), false, "a dispatch is running");
});

test("bubbleLog: the talk log only while Paws is in the room", () => {
  const log = [{ who: "person", text: "hi" }, { who: "peak", text: "hello" }];
  assert.equal(bubbleLog(false, log), undefined, "alone: the bubble's own question and answer");
  assert.equal(bubbleLog(true, log), log);
  assert.equal(bubbleLog(true, []), undefined, "an empty log is none");
});

test("the page uses the helpers: the solo bubble takes no queue and no log, and Paws is read again before the decision", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(src.includes("log: bubbleLog(pawsOutNow, talkLog),"), "the bubble's log goes through bubbleLog");
  assert.ok(src.includes("void refreshPawsOut()") && src.includes("if (soloAsStable()) return sendChatNow(text);") && src.includes("sendViaQueue(text, mid, at);"), "read again, then solo or the queue");
  assert.ok(src.includes("soloIsStable({ panel, pawsOut: pawsOutNow, entryBusy: entries.busy(), queued: sendQueue.waiting().length, dispatching: sendQueue.active() })"));
});

// ADR-0164 point 6: an invitation by @mention closes Peak's chat panel in the bubble, as the typed call does, so the bubble stays quiet while the box shows the talk
test("the page closes Peak's chat panel when an invitation (typed call or @mention) brings Paws in", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const one = src.slice(src.indexOf("async function invitePaws("), src.indexOf("async function sendPawsHome("));
  assert.ok(/closePanel\(\);\n    if \(mine\.cancelled\)[^\n]*\n    const entry = await enterChatVisit\(/.test(one), "the one entry closes the panel before the entry (the typed call and the tray go through it)");
  assert.ok(src.includes('const r = await invitePaws("typed", text);'), "the typed call is that entry");
  const mention = src.indexOf('if (called.includes("paws") && pawsMode === "chat") closePanel();');
  assert.ok(mention > 0, "the mention path closes the panel when Paws was called in");
  const before = src.slice(Math.max(0, mention - 400), mention);
  assert.ok(before.includes("const present = "), "after the calls are made and before any line is said or any model call");
  assert.ok(src.indexOf("if (!brain) {", mention) > mention, "and before the no-brain and the model branches");
});

test("12-12: a chat view that waits for the bubble window is dropped when a newer view (a none, sent at once) has been decided", () => {
  // the ordering rule: only the latest decided view may be delivered once its wait ends
  assert.equal(viewIsCurrent('{"kind":"none"}', '{"kind":"chat"}'), false, "the none came later: the late chat is dropped");
  assert.equal(viewIsCurrent('{"kind":"chat"}', '{"kind":"chat"}'), true, "still the latest: delivered");
  // simulate: chat decided, none decided and sent at once, then the chat's wait ends
  let latest = ""; const sent: string[] = [];
  const decide = (v: string, waits: boolean) => { latest = v; if (!waits) sent.push(v); return () => { if (viewIsCurrent(latest, v)) sent.push(v); }; };
  const lateChat = decide("chat", true);
  decide("none", false);
  lateChat();
  assert.deepEqual(sent, ["none"], "the window ends on none");
  // the page wires it
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(/bubble_ensure"\)\.finally\(\(\) => \{ if \(viewIsCurrent\(lastSent, s\)\) void toBubble\(v\); \}\)/.test(src), "the delayed send checks it is still the latest view");
});

test("X1 #1: solo admission is reserved before the first await; a second submit while the first is unsettled is refused, never reordered", async () => {
  // the page's flow with held presence reads (the reproduction: two submits, the second read resolving first)
  const gate = new SoloGate();
  const dispatched: string[] = [];
  const reads: Array<() => void> = [];
  const refresh = () => new Promise<void>((r) => reads.push(r));
  const send = (text: string) => {
    if (gate.isHeld()) return "refused";
    if (gate.reserve()) { void refresh().then(() => { dispatched.push(text); }).finally(() => gate.release()); return "reserved"; }
    return "queue";
  };
  assert.equal(send("first"), "reserved");
  assert.equal(send("second"), "refused", "a second submit before the first read returns is not taken");
  reads[1]?.(); // nothing for the second: there is no second read
  assert.equal(reads.length, 1);
  reads[0]();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(dispatched, ["first"], "only the first, and in order");
  assert.equal(gate.isHeld(), false, "released once settled");
  assert.equal(send("third"), "reserved", "the next message after the settle is taken");
  // a handoff to the queue (Paws turned out to be in the room) releases the reservation after queuing the first, so nothing accepted is reordered
  const g2 = new SoloGate(); assert.equal(g2.reserve(), true); assert.equal(g2.reserve(), false); g2.release(); assert.equal(g2.reserve(), true);
});

test("X1 #1: the page reserves before refreshPawsOut, shows thinking at once, refuses a second submit and releases when settled", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const i = src.indexOf("if (soloGate.isHeld()) {");
  assert.ok(i > 0, "a held gate refuses a second message");
  const j = src.indexOf("soloGate.reserve()", i);
  const k = src.indexOf("void refreshPawsOut()", j);
  assert.ok(j > i && k > j, "reserved before the presence read (the first await)");
  assert.ok(src.slice(j, k).includes('chatPhase = "thinking"'), "the bubble shows thinking at once");
  assert.ok(src.slice(k, k + 700).includes(".finally(settle)") && src.slice(j, k).includes("soloGate.release()"), "released when settled");
  assert.ok(src.slice(k, k + 600).includes("sendViaQueue(text, mid, at)"), "a handoff to the queue stays in order");
});

test("a refused message's text returns to the bubble's draft, in front of what was typed since", () => {
  assert.equal(restoreDraft("", "second"), "second");
  assert.equal(restoreDraft("  ", "second"), "second");
  assert.equal(restoreDraft("and more", "second"), "second and more");
  const bub = readFileSync(new URL("../routes/bubble/+page.svelte", import.meta.url), "utf8");
  assert.ok(bub.includes("applyGiveBack(lastGiveBack, draft, givenBack, g)"), "the bubble applies the give-back list through the tested helper");
});

test("Codex fix3 on #28: two refused texts are both given back, once, in order, even when a view is superseded or applied twice", () => {
  const v1 = [{ n: 1, text: "second" }];
  const v2 = [{ n: 1, text: "second" }, { n: 2, text: "third" }];
  // only the latest view reaches the bubble (the sender drops the superseded one)
  assert.deepEqual(applyGiveBack(0, "", "", v2), { last: 2, given: "second third", draft: "second third" });
  // both views reach it, in order: no duplicate, same order
  const a = applyGiveBack(0, "", "", v1)!; const b = applyGiveBack(a.last, a.draft, a.given, v2)!;
  assert.equal(b.draft, "second third");
  assert.equal(applyGiveBack(2, "second third", "second third", v2), null, "the same view again changes nothing");
  assert.equal(applyGiveBack(0, "typed", "", v2)!.draft, "second third typed", "in front of what was typed since");
  const c = applyGiveBack(a.last, a.draft + " typed", a.given, v2)!; assert.equal(c.draft, "second third typed", "typed between the two applications stays after the given-back texts");
  assert.equal(applyGiveBack(0, "x", "", undefined), null);
});

test("Codex fix4 on #28: sent or deleted given-back text never comes back; only the latest refused text returns after a restore and a send", () => {
  const items2 = [{ n: 1, text: "second" }, { n: 2, text: "third" }];
  const first = applyGiveBack(0, "", "", items2)!;
  assert.equal(first.draft, "second third");
  // the restored text is sent: the bubble clears the draft and its given-back prefix; the page clears its list and a new refusal (n=3) arrives alone
  const afterSend = applyGiveBack(first.last, "", "", [{ n: 3, text: "fourth" }])!;
  assert.equal(afterSend.draft, "fourth", "only the latest refused text");
  // even if the bubble had kept the prefix, a draft that no longer starts with it drops it (sent from elsewhere, edited, deleted)
  const stale = applyGiveBack(first.last, "", first.given, [{ n: 3, text: "fourth" }])!;
  assert.equal(stale.draft, "fourth", "a deleted or sent prefix is not resurrected");
  const edited = applyGiveBack(first.last, "second thirdx", first.given, [{ n: 3, text: "fourth" }])!;
  assert.equal(edited.draft, "second third fourth x", "kept while still the start of the draft");
  const gone = applyGiveBack(first.last, "other", first.given, [{ n: 3, text: "fourth" }])!;
  assert.equal(gone.draft, "fourth other", "the prefix is dropped when the draft no longer starts with it");
  // the bubble clears its given-back state at its own send
  const bub = readFileSync(new URL("../routes/bubble/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const sendFn = bub.slice(bub.indexOf("  function send() {"), bub.indexOf("  function submitInput"));
  assert.ok(sendFn.includes('givenBack = ""'), "send() resets what was given back");
});

test("the canned-reply test aid: an ordinary message is unchanged; [fake:slow] holds; [fake:long] is 45 numbered words; only the canned branch uses it", () => {
  assert.deepEqual(fakeSoloReply("chao"), { line: "Fine, as usual.", holdMs: 0 });
  assert.deepEqual(fakeSoloReply("one [fake:slow]"), { line: "Fine, as usual.", holdMs: 6000 });
  const long = fakeSoloReply("[fake:long] p1");
  assert.equal((long.line.match(/w\d\d/g) ?? []).length, 45);
  assert.equal(long.holdMs, 0);
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(src.split("fakeSoloReply(").length, 2, "used in one place");
  const i = src.indexOf("fakeSoloReply(text)");
  assert.ok(src.lastIndexOf("if (duoOn && duoFake) {", i) > i - 400, "inside the experiment's canned branch");
});

test("ADR-0206: Peak says a failure in its own words; Paws has four of its own and borrows Peak's for billing", () => {
  for (const l of ["en", "vi", "ja"] as const) {
    const u = UI[l];
    for (const k of Object.keys(u.err) as (keyof typeof u.err)[]) assert.equal(visitErrorLine("peak", k, u), u.err[k]);
    assert.equal(visitErrorLine("paws", "network", u), u.pawsErr.network);
    assert.equal(visitErrorLine("paws", "invalid_key", u), u.pawsErr.invalid_key);
    for (const k of ["rate_limit", "blocked", "empty", "server", "model", "unknown", "storage"] as const) if (k in u.err) assert.equal(visitErrorLine("paws", k as never, u), u.pawsErr.other);
    assert.equal(visitErrorLine("paws", "region", u), u.pawsErr.region);
    assert.equal(visitErrorLine("paws", "billing", u), u.err.billing);
  }
});

test("T6: a line and a turn to the other pet keep their beats (500 and 900 ms) now that no window has to turn its head", () => {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(src, /if \(l\.act === "say"\) \{\n\s+await pause\(500\);[^\n]*\n\s+if \(g !== lineGen\) return;/);
  assert.match(src, /\} else if \(l\.act === "turn"\) \{\n\s+await pause\(900\);/);
  assert.ok(!/duo_face|duo_nod/.test(src));
});
