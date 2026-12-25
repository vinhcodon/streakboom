// T2b (ADR-0167 rows 3, 4, 5, 7; ADR-0175): the end of a line's delivery and the messages held behind solo work. Pure logic: the clock and the showing come in
// as dependencies, so it is tested with a fake clock and held callbacks.
//
// Delivery of a line ends when it has been presented AND its read beat has passed (the contract text of ADR-0167). Each line releases only itself.

import { presentAfterPlacing } from "./conversation.ts";
import type { ErrKind } from "./ui.ts";
import type { PetId } from "./duo.ts";

/** The time to read a line (ADR-0167: the hold of the automatic fade, also Peak's solo reply at a handoff): min(9000, 1500 + 55 x characters) ms. The
 *  characters are counted as the group's lines always were (`text.length`). */
export function readBeat(text: string): number {
  return Math.min(9000, 1500 + 55 * text.length);
}

/** One line being delivered: it ends once, by itself or cut short. */
interface Item { done: boolean; end: () => void; cut: () => void }

/** The solo lines whose delivery has not ended (part of P in the contract). `idle` resolves when none is left; a line that starts while a caller waits is
 *  waited for too. Each item releases only itself; `cutAll` ends every one now (Quiet, a cancel, a clear, the end of a visit): output that is dropped is not
 *  waited for. */
export class Deliveries {
  private items = new Set<Item>();
  private waiters: (() => void)[] = [];

  /** The number of lines whose delivery has not ended. */
  pending(): number { return this.items.size; }

  /** Resolves when no line is being delivered. */
  idle(): Promise<void> {
    if (this.items.size === 0) return Promise.resolve();
    return new Promise((r) => this.waiters.push(r));
  }

  /** Every line being delivered ends now. */
  cutAll() { for (const it of [...this.items]) it.cut(); }

  /** Delivers one line: `present` shows it (true when it was presented, in the bubble or in the box), then its read beat passes on `sleep`, unless the
   *  delivery is cut first. Resolves "delivered", "not shown" (nothing was presented: its delivery ends at once) or "cut". The item is counted from the call,
   *  before any await, so a queue that asks for `idle` right after sees it. */
  deliver(text: string, present: () => Promise<boolean>, sleep: (ms: number, cut: Promise<void>) => Promise<void>): Promise<"delivered" | "not shown" | "cut"> {
    let cutNow: () => void = () => {};
    const cutP = new Promise<void>((r) => { cutNow = r; });
    let wasCut = false;
    const it: Item = {
      done: false,
      end: () => {
        if (it.done) return;
        it.done = true;
        this.items.delete(it);
        if (this.items.size === 0) { const w = this.waiters; this.waiters = []; for (const r of w) r(); }
      },
      cut: () => { wasCut = true; cutNow(); it.end(); },
    };
    this.items.add(it);
    return (async () => {
      try {
        const shown = await present();
        if (wasCut) return "cut" as const;
        if (!shown) return "not shown" as const;
        await Promise.race([sleep(readBeat(text), cutP), cutP]);
        return wasCut ? ("cut" as const) : ("delivered" as const);
      } catch {
        return "not shown" as const; // a failure to present ends the delivery: it never holds the queue
      } finally {
        it.end();
      }
    })();
  }
}

// ---------------------------------------------------------------- the page's presentation of a line, and Peak's solo lines (T2b, Codex's return R1)


/** The name tag over a bubble (ADR-0199): only while Paws is in the room, so that two speakers can be told apart; Peak alone has none, as in the regular
 *  version. Paws' own line always keeps its tag. */
export function speakerTag(pet: string, pawsInRoom: boolean): "peak" | "paws" | null {
  if (pet === "paws") return "paws";
  return pet === "peak" && pawsInRoom ? "peak" : null;
}

/** Whether a message from the person is handled as in the regular version (ADR-0199): Peak alone in its bubble (the chat panel), Paws not in the room, no
 *  entry in progress and nothing waiting or being dispatched: no queue, one question and one answer. Anything else takes the send queue. */
export function soloIsStable(s: { panel: string | null; pawsOut: boolean; entryBusy: boolean; queued: number; dispatching: boolean }): boolean {
  return s.panel === "chat" && !s.pawsOut && !s.entryBusy && s.queued === 0 && !s.dispatching;
}

/** The talk log the bubble shows: only while Paws is in the room; Peak alone shows its one question and answer, as the regular version. */
export function bubbleLog<T>(pawsOut: boolean, log: T[]): T[] | undefined {
  return pawsOut && log.length > 0 ? log : undefined;
}

/** What showing a line needs from the program (the page passes its native calls and its state). */
export interface Placement {
  /** The chat box is showing (the line is then its row, not a bubble). */
  boxShowing(): Promise<boolean>;
  /** The bubble window moved to the pet; false when the pet has no body (Paws in the chat). */
  bubbleTo(pet: string, ms: number): Promise<boolean>;
  quiet(): boolean;
  away(): boolean;
  show(pet: string, text: string): void;
  log(line: string): void;
}

/** Say a line above a pet, or count it as the box's row while the box shows (ADR-0161). `wanted` is the caller's own test of the line's identity; it is asked
 *  after every await, with Quiet and away, so that nothing cancelled during an await comes back (#11), in the bubble or as a counted row. Resolves true when
 *  the line was presented. This is the body of the page's `sayAs`. */
export async function placeLine(n: Placement, pet: string, text: string, wanted: () => boolean = () => true): Promise<boolean> {
  const valid = () => wanted() && !n.quiet() && !n.away();
  if (await n.boxShowing().catch(() => false)) { n.log(`box shows: no bubble for ${pet}`); return valid(); }
  let anchored = false, boxNow = false;
  const shown = await presentAfterPlacing({
    place: async () => {
      anchored = await n.bubbleTo(pet, 4000 + text.length * 60 + 1500).catch(() => false); // the bubble stands beside the speaker
      // checked again at the moment of showing: the box may have appeared (or briefly been hidden and shown) during the await (#18, point 1)
      if (anchored) boxNow = await n.boxShowing().catch(() => false);
    },
    stillWanted: () => valid() && anchored && !boxNow,
    show: () => n.show(pet, text),
  });
  if (!anchored) return false; // a pet with no body (Paws in the chat) never speaks above Peak (#18)
  if (boxNow) { n.log(`box shows: no bubble for ${pet}`); return valid(); }
  n.log(shown ? `shown ${pet} ${text.length}` : `not shown ${pet}: cancelled or Quiet during the move`); // a JS decision, not proof of pixels
  return shown;
}

/** One solo outcome of Peak with the experiment, as the page settles it: a gate refused (the cap or a rate limit), a failed call, or an answer. */
export type SoloOutcome = { kind: "gate"; gate: string } | { kind: "error"; err: ErrKind } | { kind: "answer"; text: string };

/** The words of a solo outcome, the page's own choice: the cap gives one of the cap lines, any other refused gate the rate-limit line, a failure the line of
 *  its kind (`network` is the offline line). `pick(n)` chooses among n lines. */
export function soloLineText(o: SoloOutcome, ui: { capHit: string[]; err: Record<ErrKind, string> }, pick: (n: number) => number): string {
  if (o.kind === "gate") return o.gate === "cap" ? ui.capHit[pick(ui.capHit.length)] : ui.err.rate_limit;
  if (o.kind === "error") return ui.err[o.err];
  return o.text;
}

/** ADR-0206: the words of a failed turn in a visit. Peak uses its own error lines; Paws has its own for no network, a bad key, the region and anything
 *  else (Peak's region line is in Peak's own voice), and says Peak's for billing, where "try again later" would not be true. */
export function visitErrorLine(pet: PetId, kind: ErrKind, ui: { err: Record<ErrKind, string>; pawsErr: { network: string; invalid_key: string; region: string; other: string } }): string {
  if (pet === "peak" || kind === "billing") return ui.err[kind];
  return ui.pawsErr[kind === "network" || kind === "invalid_key" || kind === "region" ? kind : "other"];
}

/** What Peak's solo line needs from the page: its turn identity (the line generation, moved by every cancel and by a new turn), the place step, the row in
 *  the talk, the clock and the log. */
export interface SoloStage {
  gen(): number;
  place(text: string, wanted: () => boolean): Promise<boolean>;
  mirror(user: string, line: string): void;
  sleep(ms: number): Promise<void>;
  log(line: string): void;
}

/** Peak's solo line (answer, error, cap line or offline line): its row is added to the talk when `user` is given, then it is presented and read (its delivery).
 *  The line belongs to the turn it was said in: a cancel or a newer turn during any await (Quiet, even if it is off again, a touch, a clear, the end of a
 *  visit) leaves it unshown and uncounted. The shared continuation of the page's solo branches. */
export function sayAlone(d: Deliveries, s: SoloStage, line: string, user?: string): Promise<"delivered" | "not shown" | "cut"> {
  const g = s.gen();
  if (user !== undefined) s.mirror(user, line);
  return d.deliver(line, () => s.place(line, () => g === s.gen()), (ms) => s.sleep(ms)).then((r) => { s.log(`solo line ${r} (${line.length} chars)`); return r; });
}

/**
 * A view reaches the bubble window only if it is still the latest one the page decided on. A "none" view is sent at once while any other waits for the
 * window to exist (bubble_ensure); without this check a chat view emitted just before a "none" lands after it and the window ends on the stale chat (12-12).
 */
export function viewIsCurrent(latest: string, mine: string): boolean {
  return latest === mine;
}

/** Peak alone takes one message at a time, as the regular version (ADR-0199): the send is reserved synchronously, before the first await, so a second
 *  submit made while the presence is being read or Peak thinks is refused (not reordered ahead of the first). Released when the first has settled or has
 *  been handed to the queue. */
export class SoloGate {
  private held = false;
  reserve(): boolean {
    if (this.held) return false;
    this.held = true;
    return true;
  }
  release(): void {
    this.held = false;
  }
  isHeld(): boolean {
    return this.held;
  }
}

/** The draft after a refused message is given back: the text returns in front of anything typed since, and is never lost. */
export function restoreDraft(draft: string, given: string): string {
  const d = draft.trim();
  return d ? given + " " + d : given;
}

/** Several refused messages given back at once: in the order they were sent, in front of anything typed since. */
export function restoreDrafts(draft: string, given: string[]): string {
  return given.concat(draft.trim() ? [draft.trim()] : []).join(" ");
}

/** What the bubble does with a view's give-back list: every item not yet applied, once, in order, after the texts already given back and in front of whatever
 *  was typed since. Applying a superseded snapshot, or the same one twice, changes nothing more. `given` is the text given back so far (empty at first).
 *  Returns null when there is nothing new. */
export function applyGiveBack(last: number, draft: string, given: string, items: { n: number; text: string }[] | undefined): { last: number; draft: string; given: string } | null {
  const fresh = (items ?? []).filter((x) => x.n > last).sort((a, b) => a.n - b.n);
  if (fresh.length === 0) return null;
  // the earlier given-back text counts only while it is still the start of the draft: sent, edited or deleted text is gone and never comes back
  const keep = given && draft.startsWith(given) ? given : "";
  const rest = draft.slice(keep.length).trim();
  const nextGiven = [keep.trim(), ...fresh.map((x) => x.text)].filter(Boolean).join(" ");
  return { last: fresh[fresh.length - 1].n, given: nextGiven, draft: rest ? nextGiven + " " + rest : nextGiven };
}

/** TEST AID, used only on the developer channel with canned replies (STREAKBOOM_DUO=1 and STREAKBOOM_DUO_FAKE=1): Peak's solo canned reply. A message with
 *  `[fake:long]` gets 45 numbered words, so that its reveal can be watched while the person types; one with `[fake:slow]` holds the reply for 6 s, so that
 *  further submits arrive while the first is unsettled. Any other message gets the old line at once. */
export function fakeSoloReply(text: string): { line: string; holdMs: number } {
  const line = text.includes("[fake:long]") ? Array.from({ length: 45 }, (_, i) => "w" + String(i + 1).padStart(2, "0")).join(" ") + "." : "Fine, as usual.";
  return { line, holdMs: text.includes("[fake:slow]") ? 6000 : 0 };
}
