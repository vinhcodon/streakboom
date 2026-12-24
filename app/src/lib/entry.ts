// Entering a group visit (T2a of ADR-0167; rows 2, 6-11, 22, 23 and 28a, with Codex's T1 notes 1-4). Pure logic: the page supplies the native effects and
// the box's state through EntryHost; everything the page does between an invitation and an active visit goes through enterVisit, so the tests run the same
// continuation. Only the chat-member visit uses it (the walking Paws and the portrait are the old paths, unreachable until the trial: ADR-0165 Q3).
//
// - eligibility BEFORE any native effect: the entry is current and no composition is active in the box (note 1)
// - commit: the membership saved AND the box shown, in either order, the entry still current, no composition; a duplicate acknowledgement does nothing
// - no model request before the commit (the page dispatches the held words only on "committed")
// - failure or the deadline before the commit: the entry ends, a saved membership is undone, and so is one saved later (row 8)
// - an explicit close ends the entry at once, even if the box is still fading (note 3); a late acknowledgement creates nothing
// - Quiet: the entry commits silently (row 10); the page then sends no greeting and gives the waiting messages back

/** The entry deadline (engineering parameter, frozen on issue 23): owned by the pet page; from the start of the native effects until both acknowledgements. */
export const ENTRY_DEADLINE_MS = 5000;

export interface EntryToken {
  /** The visit generation of this entry. */
  readonly g: number;
  /** True while this entry is the one in progress and has not ended. */
  live(): boolean;
  /** Resolves when this entry is ended from outside (a close, a clear, the end of a visit, Paws tucked in) or abandoned by its own rollback. */
  readonly ended: Promise<void>;
  /** The entry's own rollback (a failure, the deadline): from now on it is not live, so a membership saved late for it is undone in the membership chain. */
  abandon(): void;
}

/** The owner of the entry generation and of the visit it commits (the page). One entry at a time: the send queue serialises messages. */
export class Entries {
  private n = 0;
  private cur = 0;
  /** The number of the newest entry begun (0: none). */
  newest(): number { return this.n; }
  private closing = 0;
  private visit = 0;
  private stop: (() => void) | null = null;

  begin(): EntryToken {
    const g = ++this.n;
    this.cur = g;
    let resolve: () => void = () => {};
    const ended = new Promise<void>((r) => { resolve = r; });
    this.stop = resolve;
    return { g, live: () => this.cur === g, ended, abandon: () => { if (this.cur === g) { this.cur = 0; this.closing = g; resolve(); } } };
  }
  /** A reason that ends the entry in progress (a close, the tray, a clear, the end of a visit, Paws tucked in): its `g` is invalid now, and so is a visit it
   *  committed whose words have not been sent yet. Returns the `g` ended, or null. Quiet and a touch are not such reasons (rows 10 and 29). */
  end(): number | null {
    const had = this.cur || this.visit || 0;
    if (this.cur) { this.closing = this.cur; this.cur = 0; this.stop?.(); this.stop = null; }
    this.visit = 0;
    this.held = 0;
    return had || null;
  }
  private held = 0;
  /** The entry committed: its visit is current until a reason ends it. `withWords`: its held words wait to be sent (not after a commit in Quiet). */
  commit(g: number, withWords = true) { if (this.cur === g || this.closing === g) { this.visit = g; this.held = withWords ? g : 0; } }
  /** Quiet after a commit, before the held words are sent: they are dropped (row 14a); turning Quiet off later brings nothing back. Returns the `g`, or null. */
  dropHeld(): number | null { const g = this.held; this.held = 0; return g || null; }
  /** The caller is about to send the held words of `g`: true once, only if they are still wanted and the visit is current. */
  takeHeld(g: number): boolean { const ok = this.held === g && this.visit === g; if (this.held === g) this.held = 0; return ok; }
  /** The visit committed by `g` is still the current one (checked after every await of the page that follows the commit). */
  visitLive(g: number): boolean { return this.visit === g; }
  /** The entry `g` reached its outcome and its cleanup is done. */
  settle(g: number) {
    if (this.cur === g) { this.cur = 0; this.stop = null; }
    if (this.closing === g) this.closing = 0;
  }
  /** An entry is in progress, or its close is still being cleaned up: the page's own cleanup of a visit leaves the unsent text to the entry. */
  busy(): boolean { return this.cur !== 0 || this.closing !== 0; }
  pending(): boolean { return this.cur !== 0; }
  /** The entry in progress (0: none). */
  current(): number { return this.cur; }
  get generation(): number { return this.n; }
}

/** What to do with a press event that arrived: keep it for the entry it waited for, route it now (that entry ended with an outcome other than a close), or drop it. */
export type DeferredVerdict = "kept" | "replay" | "dropped";

/** A press made during an entry is bound to that entry (its g) and to its outcome (R1 of #28, ADR-0167 decision 2). The native side names the entry in the event
 *  (`press@g`); an event is replayed only if that very entry reached an outcome that is not a close and nothing has closed the box since. After an explicit close, or
 *  once a newer entry is in progress, an old event is dropped; a fresh press never comes here (it is routed natively as a solo press). */
export class DeferredPress {
  private held: { press: string; g: number } | null = null;
  private okG = 0; // the last entry that settled with a commit or a failure and has not been closed since
  /** Native payload `name@g` (g: the entry that was in progress when the press was deferred). */
  static parse(payload: string): { press: string; g: number } {
    const i = payload.lastIndexOf("@");
    const g = i > 0 ? Number(payload.slice(i + 1)) : 0;
    return { press: i > 0 ? payload.slice(0, i) : payload, g: Number.isInteger(g) && g > 0 ? g : 0 };
  }
  keep(press: string, g: number) { if (g > 0) this.held = { press, g }; }
  /** The event handler: the entry in progress decides. */
  onEvent(payload: string, entries: Entries): DeferredVerdict {
    const { press, g } = DeferredPress.parse(payload);
    if (g === 0) return "dropped";
    if (entries.current() === g) { this.keep(press, g); return "kept"; }
    if (entries.current() === 0 && this.okG === g) { this.okG = 0; return "replay"; }
    return "dropped";
  }
  /** The press kept for entry `g`, taken once; one kept for another entry is never handed over. */
  take(g: number): string | null {
    const h = this.held; this.held = null;
    if (!(h && h.g === g)) return null;
    if (this.okG === g) this.okG = 0; // one press per entry: the late event of the same entry is not routed again (Codex X1 on 044087c)
    return h.press;
  }
  /** Entry `g` reached its outcome. */
  settled(g: number, outcome: EntryResult["outcome"]) { if (outcome === "closed") { if (this.okG === g) this.okG = 0; } else this.okG = g; }
  /** An explicit close (or the end of a visit): nothing made before it is routed afterwards. */
  closed() { this.held = null; this.okG = 0; }
}

/** What the page does with the event `duo-open-deferred` (the real handler of the page's listener; tested with the real Entries and DeferredPress). */
export interface DeferredIo {
  chat: boolean;
  log(line: string): void;
  /** The group chat: the press is routed natively, as settled (its entry has its outcome). */
  press(press: string): void;
  /** The older duo modes: a second start's own effect, then the box focused. */
  legacy(press: string): void;
}
export function onDeferredEvent(payload: string, entries: Entries, d: DeferredPress, io: DeferredIo): DeferredVerdict {
  const v = d.onEvent(payload, entries);
  const { press } = DeferredPress.parse(payload);
  if (v === "kept") io.log(`entry: a ${press} waits for the entry`);
  else if (v === "dropped") io.log(`entry: a ${press} made for an entry that was closed or is over is dropped`);
  else if (io.chat) io.press(press);
  else io.legacy(press);
  return v;
}

/** The native answer to a membership change (the Rust command `duo_membership`, truthful about the disk write since T2a R4). */
export type MemberAnswer = "changed" | "unchanged" | "error";

/** Every change of Paws's membership goes through this one chain, in order (R2): a join and its compensation are one step, so nothing of a newer entry can
 *  run between an old join and its undo. The join is done only if the entry is still live when its turn comes, and checked again when the native answer
 *  arrives: an entry that ended meanwhile has its join undone in the same step. An undo is retried; a refused undo is reported, never assumed. */
export class Membership {
  private chain: Promise<unknown> = Promise.resolve();
  private native: (out: boolean) => Promise<MemberAnswer>;
  private sleep: (ms: number) => Promise<void>;
  private log: (line: string) => void;
  constructor(native: (out: boolean) => Promise<MemberAnswer>, sleep: (ms: number) => Promise<void>, log: (line: string) => void) {
    this.native = native; this.sleep = sleep; this.log = log;
  }
  private step<T>(f: () => Promise<T>): Promise<T> {
    const run = this.chain.then(f);
    this.chain = run.catch(() => {});
    return run;
  }
  /** Paws out once, gone again with retries: true when Paws is not a member afterwards. */
  private async undoNow(g: number): Promise<boolean> {
    for (let i = 0; i < 3; i++) {
      const a = await this.native(false).catch((): MemberAnswer => "error");
      if (a !== "error") return true;
      this.log(`entry g=${g}: the membership could not be undone (try ${i + 1} of 3)`);
      await this.sleep(300);
    }
    return false;
  }
  /** The join of entry `t`. `eligible` is asked at its turn (it waits for a composition to end and says whether the entry is still live). "saved": this entry
   *  owns the membership now; "refused": the write failed or was refused; "skipped": the entry was over at its turn or by the answer (any join undone here);
   *  "stuck": the entry ended, its join could not be undone (Paws stays a member, as the disk says). */
  join(t: EntryToken, eligible: () => Promise<boolean>, beforeNative: () => Promise<void> = async () => {}): Promise<"saved" | "refused" | "skipped" | "stuck"> {
    return this.step(async () => {
      if (!(await eligible())) return "skipped";
      await beforeNative(); // the developer channel's slow join: the native answer then arrives late, after its check
      const a = await this.native(true).catch((): MemberAnswer => "error");
      if (a === "error") return "refused";
      if (a === "unchanged") return "refused"; // already a member without this entry: not this entry's to own (an entry starts only when Paws is not a member)
      if (t.live()) return "saved";
      this.log(`entry g=${t.g}: the membership arrived after the entry ended; undone in the same step`);
      return (await this.undoNow(t.g)) ? "skipped" : "stuck";
    });
  }
  /** The undo of entry `g`'s own membership, in order: true when Paws is not a member afterwards; false when it could not be undone (stuck). */
  leave(g: number): Promise<boolean> { return this.step(() => this.undoNow(g)); }
  /** Paws sent in by the person (a command): in order with the entries' changes. */
  tuck(): Promise<MemberAnswer> { return this.step(() => this.native(false).catch((): MemberAnswer => "error")); }
  /** Resolves when every change asked so far is done (the tests and the page's own ordering). */
  idle(): Promise<void> { return this.step(async () => {}); }
}

export interface EntryHost {
  /** A composition (a word being formed by an input method) is active in the box. */
  composing(): boolean;
  /** Resolves when the box's composition ends (at once if there is none). */
  compositionEnded(): Promise<void>;
  /** The membership join for this entry, through the Membership chain (identity and composition checked at the effect). */
  saveMembership(t: EntryToken): Promise<"saved" | "refused" | "skipped" | "stuck">;
  /** This entry's membership undone, through the same chain: true when Paws is not a member afterwards. */
  undoMembership(t: EntryToken): Promise<boolean>;
  /** The box shown for this entry (identity and composition checked at the effect, and by the native side when it shows): true when it is on the screen. */
  showBox(t: EntryToken): Promise<boolean>;
  /** Row 6: at the commit, the box shown and given the keyboard for this entry. "focused" only when the native side reports the effect done; "refused" when it
   *  did not do it (the entry ended, Quiet, a composition, or it failed); "skipped" when it was not asked (not eligible at the effect). */
  focusBox(t: EntryToken): Promise<"focused" | "refused" | "skipped">;
  sleep(ms: number): Promise<void>;
  quiet(): boolean;
  log(line: string): void;
}

/** The page's native side of an entry, given to `nativeEntryHost`: what can be asked of the program (each call may be held, refused or answered late). */
export interface EntryNative {
  composing(): boolean;
  compositionEnded(): Promise<void>;
  /** Whether the box is on the screen now. */
  showing(): Promise<boolean>;
  /** Show the box for entry `g`, without the keyboard; the native side shows it only while `g` is still the entry in progress. */
  show(g: number): void;
  /** Allow entry `g` to take the keyboard now (the native side disarms it on Quiet, a composition and the end). Resolves when the native side has it. */
  arm(g: number): Promise<unknown>;
  /** Show the box for entry `g` and give it the keyboard (row 6). Resolves with the result of the native effect itself, reported by its worker: true when done. */
  focus(g: number): Promise<boolean>;
  membership: Membership;
  /** The developer channel refuses the join without asking the native side. */
  refuse?: boolean;
  /** Before the native join (the developer channel's slow join). */
  beforeJoin?: () => Promise<void>;
  /** After an undo (the page refreshes who is out). */
  afterUndo?: () => Promise<void>;
  sleep(ms: number): Promise<void>;
  quiet(): boolean;
  log(line: string): void;
}

/** The host the page gives an entry, with the entry's identity and the composition checked at each effect itself, after every await (R1). */
export function nativeEntryHost(n: EntryNative): EntryHost {
  const host: EntryHost = {
    composing: () => n.composing(),
    compositionEnded: () => n.compositionEnded(),
    saveMembership: (t) => {
      if (n.refuse) { n.log("entry: membership refused (canned)"); return Promise.resolve("refused" as const); }
      return n.membership.join(t, () => eligibleAtEffect(t, host), n.beforeJoin);
    },
    undoMembership: async (t) => { const ok = await n.membership.leave(t.g); await n.afterUndo?.(); return ok; },
    showBox: async (t) => {
      if (!(await eligibleAtEffect(t, host))) return false;
      if (await n.showing().catch(() => false)) return true;
      if (!(await eligibleAtEffect(t, host))) return false; // checked again after the await, at the effect
      n.show(t.g);
      for (let i = 0; i < 48; i++) {
        await n.sleep(100);
        if (!t.live()) return false;
        if (await n.showing().catch(() => false)) return true;
      }
      return false;
    },
    focusBox: async (t) => {
      if (!(await eligibleAtEffect(t, host)) || n.quiet()) return "skipped";
      await n.arm(t.g).catch(() => {});
      if (!(await eligibleAtEffect(t, host)) || n.quiet()) return "skipped"; // checked again after the await; the native side checks the arming at the effect
      const ok = await n.focus(t.g).catch(() => false);
      return ok ? "focused" : "refused";
    },
    sleep: (ms) => n.sleep(ms),
    quiet: () => n.quiet(),
    log: (l) => n.log(l),
  };
  return host;
}

export type EntryOutcome = "committed" | "committed-quiet" | "failed" | "closed";
export interface EntryResult { outcome: EntryOutcome; g: number; stuck: boolean }

/** Waits for a composition to end before an effect, then says whether the entry is still live (note 1, at the effect itself). */
export async function eligibleAtEffect(t: EntryToken, h: Pick<EntryHost, "composing" | "compositionEnded">): Promise<boolean> {
  while (t.live() && h.composing()) await Promise.race([h.compositionEnded(), t.ended]);
  return t.live();
}

/** The whole entry, from the invitation to its outcome. "committed" lets the caller dispatch the held words once (after checking `visitLive` again after its
 *  own awaits); "committed-quiet" sends nothing; "failed" and "closed" are terminal, with this entry's membership undone and awaited. */
export async function enterVisit(t: EntryToken, h: EntryHost, deadlineMs = ENTRY_DEADLINE_MS): Promise<EntryOutcome> {
  return (await enterVisitResult(t, h, deadlineMs)).outcome;
}

export async function enterVisitResult(t: EntryToken, h: EntryHost, deadlineMs = ENTRY_DEADLINE_MS): Promise<EntryResult> {
  const res = (outcome: EntryOutcome, stuck = false): EntryResult => ({ outcome, g: t.g, stuck });
  // eligibility before any native effect: current entry, no composition (note 1; row 11)
  if (h.composing()) h.log(`entry g=${t.g}: a composition is active; nothing is shown or saved until it ends`);
  if (!(await eligibleAtEffect(t, h))) { h.log(`entry g=${t.g}: ended before any effect, never resumed`); return res("closed"); }

  let saved: "saved" | "refused" | "skipped" | "stuck" | null = null;
  let shown: boolean | null = null;
  let wake: () => void = () => {};
  const acks = new Promise<void>((r) => { wake = r; });
  const check = () => { if (saved === "refused" || saved === "skipped" || saved === "stuck" || shown === false || (saved === "saved" && shown === true)) wake(); };
  const joining = h.saveMembership(t).then((v) => { saved = v; check(); return v; }, () => { saved = "refused"; check(); return "refused" as const; });
  h.showBox(t).then((v) => { if (shown === null) shown = v; check(); }, () => { if (shown === null) shown = false; check(); });
  let timedOut = false;
  await Promise.race([acks, t.ended, h.sleep(deadlineMs).then(() => { timedOut = true; })]);

  /** The rollback: the entry stops being live (so a join still to come is undone in the chain), and this entry's own membership is undone and awaited. */
  const rollback = async (why: EntryOutcome, reason: string): Promise<EntryResult> => {
    t.abandon();
    h.log(`entry g=${t.g}: ${reason}`);
    if (saved === null) {
      // the join has not answered yet: it is undone in its own step when it does (the entry is not live any more); its answer is awaited, so that the
      // outcome is reported only once the membership is known
      // bounded: a native join that never answers would hold the queue; past one more deadline the membership is reported as not known (stuck)
      let late: string | null = null;
      await Promise.race([joining.then((v) => { late = v; }), h.sleep(deadlineMs)]);
      if (late === null) h.log(`entry g=${t.g}: the membership has not answered; it is undone in its own step if it ever does`);
      return res(why, late === null || late === "stuck");
    }
    if (saved === "saved") {
      const ok = await h.undoMembership(t);
      if (!ok) h.log(`entry g=${t.g}: the membership could not be undone; Paws stays a member as the disk has it`);
      return res(why, !ok);
    }
    return res(why, saved === "stuck");
  };
  if (!t.live()) return rollback("closed", "closed before the commit");
  if (saved === "refused") return rollback("failed", "the membership was refused");
  if (saved === "skipped" || saved === "stuck") return rollback("closed", "the entry was over when its membership arrived");
  if (shown === false) return rollback("failed", "the box could not be shown");
  if (!(saved === "saved" && shown === true)) return rollback("failed", timedOut ? `no commit within ${deadlineMs} ms` : "not acknowledged");

  // both acknowledgements are in: a composition that started meanwhile defers the commit (no deadline); an entry ended meanwhile never resumes
  if (!(await eligibleAtEffect(t, h))) return rollback("closed", "closed while the commit waited for a composition");
  // row 6 (ADR-0167; Vinh 2026-11-28): show AND focus the box at the commit, also when it was hidden; never in Quiet (row 10), never while composing. The final
  // commit is decided after the focus, from the state at that moment: the entry still current, no composition, and Quiet as it is now
  for (let tries = 0; ; tries++) {
    if (!(await eligibleAtEffect(t, h))) return rollback("closed", "closed before the final commit");
    if (h.quiet()) break;
    const f = await h.focusBox(t);
    if (!t.live()) return rollback("closed", "closed while the box was being focused");
    if (h.composing()) continue; // a composition came: wait for it and ask again
    if (h.quiet()) break; // Quiet came during the focus: the commit is silent (a focus done before it stays)
    if (f === "focused") { h.log(`entry g=${t.g}: committed`); return res("committed"); }
    if (f === "skipped") continue;
    if (tries >= 1) return rollback("failed", "the box could not be focused");
  }
  if (!t.live()) return rollback("closed", "closed before the final commit");
  h.log(`entry g=${t.g}: committed in Quiet (no greeting)`);
  return res("committed-quiet");
}

// ---------------------------------------------------------------- returned text (Codex's T1 note 2)

/** Unsent text given back to the box's field, losslessly: every return has an id; the box applies an id once and acknowledges it; an unacknowledged return is
 *  sent again with the same id when the box is ready. The whole text goes back, also beyond the field's 300 characters (ADR-0167 decision 1): returning is
 *  not sending. Held in process memory only. */
export class Restorer {
  private pending = new Map<string, { text: string; solo: boolean }>();
  private n = 0;
  private boxGone = false;
  private send: (id: string, text: string) => Promise<unknown>;
  private soloChanged: (list: { id: string; text: string }[]) => void;
  constructor(send: (id: string, text: string) => Promise<unknown>, soloChanged: (list: { id: string; text: string }[]) => void = () => {}) {
    this.send = send;
    this.soloChanged = soloChanged;
  }

  /** Give back these texts in order, as one return (line breaks between them). Nothing for an empty list. Returns its id. */
  give(texts: readonly string[]): string | null {
    const parts = texts.filter((t) => t.length > 0);
    if (parts.length === 0) return null;
    const id = `r${++this.n}`;
    this.pending.set(id, { text: parts.join(String.fromCharCode(10)), solo: this.boxGone });
    if (this.boxGone) this.soloChanged(this.solo());
    else this.deliver(id);
    return id;
  }
  /** The input it went to (the box or Peak's bubble) acknowledged this return. `from`: a late acknowledgement of the other input (a lost box, after the
   *  return moved to the bubble) changes nothing. */
  acked(id: string, from?: "box" | "solo") {
    const was = this.pending.get(id);
    if (was && from && was.solo !== (from === "solo")) return;
    this.pending.delete(id);
    if (was?.solo) this.soloChanged(this.solo());
  }
  /** True while a return to the box waits for its acknowledgement. */
  waitsForBox(): boolean { return [...this.pending.values()].some((p) => !p.solo); }
  /** The box is ready again (made or reloaded): every box return not yet acknowledged is sent again, with its own id. */
  retry() { for (const id of this.pending.keys()) this.deliver(id); }
  /** T3b2 (row 30a, ADR-0186 decision 3): the box is lost or was reloaded. Every return it has not acknowledged goes to Peak's solo input instead, then `unsent`
   *  (what waited to be sent, then the draft) as one more return; later returns of the ended visit go there too, until the box is in use again. */
  loseBox(unsent: readonly string[], applied: readonly string[] = []): string | null {
    this.boxGone = true;
    // a return the lost page had already put into its draft is in that draft, which is part of `unsent`: it does not travel a second time
    for (const id of applied) if (this.pending.get(id)?.solo === false) this.pending.delete(id);
    for (const p of this.pending.values()) p.solo = true;
    const id = this.give(unsent);
    this.soloChanged(this.solo());
    return id;
  }
  /** Give back these texts to Peak's bubble input only (a failed invitation from the bubble: there is no box to put them in). The box's own returns stay. */
  giveSolo(texts: readonly string[]): string | null {
    const gone = this.boxGone;
    this.boxGone = true;
    const id = this.give(texts);
    this.boxGone = gone;
    return id;
  }
  /** ADR-0203: the unsent draft of a box window that ended while another one is (or will be) in use: it goes back once. A return the old page had put into that
   *  draft travels with the draft, not a second time on its own. Nothing else of the current box or entry is touched. */
  recover(draft: string, applied: readonly string[] = []): string | null {
    for (const id of applied) if (this.pending.get(id)?.solo === false) this.pending.delete(id);
    return this.give([draft]);
  }
  /** Put `next` where `old` ends the return `id`, if that return still waits: under a new id, so that a copy of the old one on its way cannot stand in for it. */
  replace(id: string, old: string, next: string): string | null {
    const p = this.pending.get(id);
    if (!p || !p.text.endsWith(old)) return null;
    this.pending.delete(id);
    const text = p.text.slice(0, p.text.length - old.length) + next;
    return p.solo ? this.giveSolo([text]) : this.give([text]);
  }
  /** A new entry or an action from a box: returns go to the box again (those already for the solo input stay there). */
  boxUsed() { this.boxGone = false; }
  /** The returns for Peak's solo input that it has not acknowledged, oldest first: they travel with its chat view until it has (row 30c). */
  solo(): { id: string; text: string }[] { return [...this.pending].filter(([, p]) => p.solo).map(([id, p]) => ({ id, text: p.text })); }
  /** What is not acknowledged yet, oldest first (for the tests and the log). */
  waiting(): { id: string; text: string }[] { return [...this.pending].map(([id, p]) => ({ id, text: p.text })); }

  private deliver(id: string) {
    const p = this.pending.get(id);
    if (p === undefined || p.solo) return;
    this.send(id, p.text).catch(() => { /* kept: retried when the box is ready */ });
  }
}

/** T3b2 (row 30a): what the pet page keeps of the box so that a loss does not lose the unsent text: the draft each box page last reported, kept in memory only.
 *  A second page that says it is ready is a reload. A word being composed is not reported, so it cannot be saved (ADR-0167 decision 2). */
export class BoxMirror {
  // ADR-0203: everything is kept per window number. A window that has ended (retired or lost) is final: no later ready, draft or answer brings it back.
  private windows = new Map<number, BoxWindow>();
  // what each page last said of its field, by the page's own numbers: the page's words reach the pet page through the program, not always in order
  private said = new Map<string, { seq: number; draft: string; applied: string[] }>();
  private top = 0; // the newest window anything was said about; only it can be the current box
  private fenced = 0; // the window the pet page agreed to let go: nothing more is sent to it
  private fencedAsk = 0; // the question that agreement answered
  private keptAsk = 0; // the newest question the program has said "kept" to
  private lost = { draft: "", applied: [] as string[], back: [] as BackPart[] };
  /** The draft of a page, with the returns already applied into it. A report older than one already heard from that page changes nothing; a page whose window has
   *  ended, or that is not the one of its window, changes nothing either (its newest report waits for its `ready`). */
  draft(page: string, text: string, applied: readonly string[] = [], seq?: number) {
    const last = this.said.get(page);
    if (seq !== undefined && last && seq <= last.seq) return;
    this.said.set(page, { seq: seq ?? last?.seq ?? 0, draft: text, applied: [...applied] });
    for (const w of this.windows.values()) if (w.page === page && !w.ended) { w.draft = text; w.applied = [...applied]; w.reported = true; }
  }
  /** The page the pet page takes to be the box ("": none). */
  page(): string { return this.live()?.page ?? ""; }
  private live(): BoxWindow | null { const w = this.windows.get(this.top); return w && w.page !== null && !w.ended ? w : null; }
  isCurrent(page: string): boolean { return this.live()?.page === page; }
  /** Whether a return may be sent to the box now: there is a living page and it has not been agreed to let it go. */
  takesReturns(): boolean { return this.live() !== null && this.fenced !== this.top; }
  private record(win: number): BoxWindow {
    let w = this.windows.get(win);
    if (!w) { w = { page: null, draft: "", applied: [], reported: false, ended: false, back: [] }; this.windows.set(win, w); }
    return w;
  }
  /** A page of window `win` says it is ready. A window has one page in its life. `new`: the page of a newer window. `replaced`: the same, and the window before
   *  it had not been reported ended: a new window proves it is gone, so it ends now and its draft is there to be taken. `reload`: a second page of the same
   *  window, whichever of the two is heard first: the window ends, neither page is the box, and the words of both are there to be taken. `same`: said again,
   *  nothing changes. `stale`: an ended or older window, nothing changes. */
  arrive(page: string, win: number): "new" | "replaced" | "reload" | "same" | "stale" {
    if (win < this.top) return "stale";
    const w = this.record(win);
    if (w.ended) return "stale";
    if (w.page === page) return "same";
    if (w.page !== null) {
      const other = this.said.get(page);
      const back = [this.heardAs(w.page, w.draft), this.heardAs(page, other?.draft ?? "")];
      const drafts = [w.draft, other?.draft ?? ""].filter((d, i, all) => d.trim() !== "" && all.indexOf(d) === i);
      w.draft = drafts.join("\n");
      w.applied = [...new Set([...w.applied, ...(other?.applied ?? [])])];
      this.end(w);
      w.back = this.lost.back = back;
      this.said.delete(page);
      return "reload";
    }
    const before = this.windows.get(this.top);
    const replaced = win > this.top && before !== undefined && before.page !== null && !before.ended;
    if (replaced) this.end(before);
    w.page = page;
    this.top = win;
    this.heard(w);
    return replaced ? "replaced" : "new";
  }
  /** A page's reports can be heard before its `ready`: the newest one is taken as the page takes its window. */
  private heard(w: BoxWindow) {
    const last = w.page === null ? undefined : this.said.get(w.page);
    if (last) Object.assign(w, { draft: last.draft, applied: [...last.applied], reported: true });
  }
  /** An ended window is final, so its page's words are dropped: a late one is kept again but no window takes it. */
  private forget(w: BoxWindow) { if (w.page !== null) this.said.delete(w.page); }
  private heardAs(page: string, draft: string) { return { page, draft, seq: this.said.get(page)?.seq ?? 0 }; }
  private end(w: BoxWindow) {
    w.back = w.page === null ? [] : [this.heardAs(w.page, w.draft)];
    this.lost = { draft: w.draft, applied: w.applied, back: w.back };
    Object.assign(w, { ended: true, draft: "", applied: [] });
    this.forget(w);
  }
  /** Whether what a page did may still act: its window has not ended, is not older than the newest known, and has no other page on record. A window whose
   *  `ready` was not heard counts (a pet page loaded again knows none). */
  allows(page: string, win: number): boolean {
    if (win < this.top) return false;
    const w = this.windows.get(win);
    return w === undefined || (!w.ended && (w.page === null || w.page === page));
  }
  /** For `text`, sent by `page` as its word number `seq` from an ended window: what that window gave back of the field, from before the send. `whole`: the text
   *  is already back. `part`: an earlier part of it is, because the last keystrokes' report was still on its way. */
  wentBack(page: string, win: number, text: string, seq: number): { how: "whole" | "part"; part: BackPart } | null {
    const t = text.trim();
    for (const part of this.windows.get(win)?.back ?? []) {
      const d = part.draft.trim();
      if (part.page === page && part.seq < seq && d !== "" && t.startsWith(d)) return { how: d === t ? "whole" : "part", part };
    }
    return null;
  }
  /** The window `win` was destroyed without the program meaning it; `late`: the program had built a newer one by then. `visit`: it was the box in use, the loss
   *  ends the visit. `words`: only its unsent words are to be taken back. `nothing`: that window had already ended. */
  destroyed(win: number, late = false): "visit" | "words" | "nothing" {
    const w = this.record(win);
    if (w.ended) return "nothing";
    const newer = late || win < this.top;
    this.end(w);
    this.top = Math.max(this.top, win);
    return newer ? "words" : "visit";
  }
  /** ADR-0203: the program destroyed the closed box of window `win`, which had an empty field: it has ended and nothing counts as lost. */
  retired(win: number) {
    const w = this.record(win);
    Object.assign(w, { ended: true, draft: "", applied: [] });
    this.forget(w);
    this.top = Math.max(this.top, win);
  }
  /** The program has already given its word on this question or a later one. */
  over(ask: number): boolean { return ask <= this.keptAsk; }
  /** The living page of window `win` has reported an empty field. */
  emptyIn(win: number): boolean { const w = this.live(); return w !== null && win === this.top && w.reported && w.draft.trim() === ""; }
  fence(win: number, ask: number) { this.fenced = win; this.fencedAsk = ask; }
  /** The window stays: the program said "kept" to that question. True: send what waits. Nothing else lifts a fence but a newer window. */
  lift(ask: number): boolean {
    this.keptAsk = Math.max(this.keptAsk, ask); // also when it comes before the question itself: that question then fences nothing
    if (this.fenced === 0 || this.fencedAsk !== ask) return false;
    this.fenced = 0;
    return true;
  }
  retiring(): boolean { return this.live() !== null && this.fenced === this.top; }
  /** The draft of the page that ended last, taken once. */
  take(): { draft: string; applied: string[]; back: BackPart[] } { const t = this.lost; this.lost = { draft: "", applied: [], back: [] }; return t; }
}
type BoxWindow = { page: string | null; draft: string; applied: string[]; reported: boolean; ended: boolean; back: BackPart[] };
/** What a page's field last held when its window ended, and the return it went back in (`ret`). */
export type BackPart = { page: string; draft: string; seq: number; ret?: string | null };

/** ADR-0203: the pet page's answer, at the moment of the destroy, to "is the box of window `win` empty and idle". Yes only with nothing pending, no invitation
 *  (from its first moment, before any entry exists), no return to the box, and an empty field reported by that window's own page; a yes fences that window: no
 *  return is sent to it any more, it waits for the next window. */
export function answerIdle(box: BoxMirror, ask: number, win: number, work: { pending: boolean; inviting: boolean; returns: boolean }): boolean {
  if (box.over(ask) || work.pending || work.inviting || work.returns || !box.emptyIn(win)) return false;
  box.fence(win, ask);
  return true;
}

// ---------------------------------------------------------------- the pet page's handlers of the box (ADR-0203): the page listens, these decide, the order test drives them

/** How a return reaches the box: addressed to the page the pet page takes to be the box (a page loaded again, or another window's, leaves it alone), held while there is none or it has agreed to let it go. */
export function boxSend(mirror: BoxMirror, emit: (m: { id: string; text: string; page: string }) => Promise<unknown>) {
  return (id: string, text: string) => mirror.takesReturns() ? emit({ id, text, page: mirror.page() }) : Promise.reject(new Error("no box window takes returns now"));
}

/** A lost or reloaded box's unsent words, after `waiting` (what had not been sent): to Peak's bubble input. */
export function loseDraft(mirror: BoxMirror, restorer: Restorer, waiting: readonly string[]) {
  const lost = mirror.take();
  const id = restorer.loseBox([...waiting, lost.draft], lost.applied);
  for (const part of lost.back) part.ret = id;
}

export type BoxCalls = {
  /** The box in use was destroyed or its page loaded again: the visit ends and the words go to the bubble (the page's boxLost, which calls `loseDraft`). */
  lostVisit: (how: "destroyed" | "reloaded") => void;
  /** The number of the newest entry the page has begun. */
  newestEntry: () => number;
  /** Tell the program the box's page of window `win` was loaded again. */
  reloaded: (win: number) => void;
  /** A new box page is in place: send it its view, before anything else. */
  show: () => void;
};

export function boxEvents(mirror: BoxMirror, restorer: Restorer, calls: BoxCalls) {
  /** The unsent words of a window that ended beside the box in use go back once; nothing else is touched. */
  const takeBack = () => { const old = mirror.take(); const id = restorer.recover(old.draft, old.applied); for (const part of old.back) part.ret = id; };
  return {
    /** True: a new page is in place. */
    ready(p: { page: string; win: number; draft: string; applied: readonly string[]; seq?: number }): boolean {
      mirror.draft(p.page, p.draft, p.applied, p.seq); // kept by page first: a second page's words are taken with the window's end
      const arrived = mirror.arrive(p.page, p.win);
      if (arrived === "stale" || arrived === "same") return false; // an ended or older window, or said again
      if (arrived === "reload") { calls.lostVisit("reloaded"); calls.reloaded(p.win); return false; }
      if (arrived === "replaced") takeBack(); // before anything is sent to the new page
      calls.show();
      restorer.retry(); // a return not acknowledged yet goes again, with its id
      return true;
    },
    draft(p: { page: string; draft: string; applied: readonly string[]; seq?: number }) { mirror.draft(p.page, p.draft, p.applied, p.seq); },
    /** The box acknowledged a return. False: from a page that was lost or replaced. */
    restored(p: { page: string; id: string; draft: string; applied: readonly string[]; seq?: number }): boolean {
      if (!mirror.isCurrent(p.page)) return false;
      mirror.draft(p.page, p.draft, p.applied, p.seq); // the acknowledgement and the draft that holds the text arrive as one
      restorer.acked(p.id, "box");
      return true;
    },
    /** `entry`: the newest entry the program had been told of when it published the loss. */
    lost(p: { win: number; late: boolean; entry?: number }) {
      const what = mirror.destroyed(p.win, p.late);
      // an entry begun since is not what was lost: it goes on (to a new window), and only the words come back
      if (what === "visit" && !(p.entry !== undefined && calls.newestEntry() > p.entry)) calls.lostVisit("destroyed");
      else if (what !== "nothing") takeBack();
    },
    /** The program saw the window's page load again: the window is lost, as a reload (the pet page may already have ended it, hearing the second page). */
    loadedAgain(p: { win: number; entry?: number }) {
      const what = mirror.destroyed(p.win);
      if (what === "visit" && !(p.entry !== undefined && calls.newestEntry() > p.entry)) calls.lostVisit("reloaded");
      else if (what !== "nothing") takeBack();
    },
    /** Something the person did in a box page. True: do it. False: from a page that is gone or not the box; a sent text then goes back, once. */
    action(p: { type: string; text?: string; page: string; win: number; seq: number; applied: readonly string[] }): boolean {
      const send = p.type === "send" && p.text !== undefined;
      const had = send ? mirror.wentBack(p.page, p.win, p.text!, p.seq) : null;
      // a sent text has left the field: a loss heard after it gives back no second copy
      if (send) mirror.draft(p.page, "", p.applied, p.seq);
      if (mirror.allows(p.page, p.win)) return true;
      if (send && had?.how !== "whole") {
        const id = had?.part.ret ? restorer.replace(had.part.ret, had.part.draft, p.text!) : null;
        if (id === null) restorer.recover(p.text!, p.applied);
      }
      if (had) had.part.draft = ""; // accounted for: a later send is another message
      return false;
    },
    /** The box page's word on composing, in solo (in the group chat it goes through the program, which checks the window). */
    composing(p: { page: string; win: number }): boolean { return mirror.allows(p.page, p.win); },
    retired(p: { win: number }) { mirror.retired(p.win); },
    /** The program's question at the moment of a destroy; `work`: what only the page knows. */
    idleAsk(p: { ask: number; win: number }, work: { pending: boolean; inviting: boolean }): boolean {
      return answerIdle(mirror, p.ask, p.win, { ...work, returns: restorer.waitsForBox() });
    },
    idleKept(p: { ask: number }) { if (mirror.lift(p.ask)) restorer.retry(); },
  };
}

/** A return that arrives while a word is being composed waits until the composition settles: applied then, once, and only then acknowledged, so the field that
 *  travels with the acknowledgement never holds an unconfirmed candidate (Codex on #29, 2026-12-23). A loss before that leaves it pending: it goes to the bubble. */
export class HeldReturns {
  private q: { id: string; text: string }[] = [];
  private apply: (id: string, text: string) => void;
  constructor(apply: (id: string, text: string) => void) { this.apply = apply; }
  arrive(composing: boolean, id: string, text: string) {
    if (!composing) this.apply(id, text);
    else if (!this.q.some((r) => r.id === id)) this.q.push({ id, text });
  }
  settled() { for (const r of this.q.splice(0)) this.apply(r.id, r.text); }
}

/** The box's side of a return: an id is applied once (a second delivery of the same id changes nothing); the text is appended to the draft whole. */
export class RestoreInbox {
  private seen = new Set<string>();
  /** The returns applied into this page. */
  ids(): string[] { return [...this.seen]; }
  /** The draft after this return, and whether it was applied now. */
  apply(draft: string, id: string, text: string): { draft: string; applied: boolean } {
    if (this.seen.has(id)) return { draft, applied: false };
    this.seen.add(id);
    return { draft: draft ? `${draft}${String.fromCharCode(10)}${text}` : text, applied: true };
  }
}

// ---------------------------------------------------------------- the page's continuation around an entry

/** What the page lends to an entry: its rows, its queue of waiting messages, the returns, the line said on a failure, the native pending flag and the presses
 *  that waited (row 28a). `entryTurn` is the whole continuation the page runs for an invitation; the page acts only on the outcome it returns. */
export interface EntryPage {
  /** The invitation's row in the talk (its id), if it is there: shown as waiting until the commit. */
  inviteRow(text: string): number | null;
  markWaiting(id: number, on: boolean): void;
  /** The row of an entry that did not commit leaves the history: its text goes back to the field instead. */
  removeRow(id: number): void;
  /** The messages waiting behind the entry, taken out of the queue (each once). */
  takeWaiting(): string[];
  giveBack(texts: string[], outcome: EntryResult["outcome"]): void;
  /** The existing line for a call that changed nothing, said by Peak (never in Quiet; ADR-0171). */
  sayFailed(): Promise<void>;
  quiet(): boolean;
  /** The native side is told which entry is in progress (its g): it shows or focuses the box only for that entry, and defers presses meanwhile. */
  setGen(g: number): void;
  /** Entry `g` has its outcome: the native side forgets it, only if it is still the one it holds. */
  endGen(g: number): void;
  /** A press that waited for this entry (or null), taken once. */
  takeDeferred(g: number): string | null;
  /** The entry's outcome is known (binds a late press event to it; see DeferredPress). */
  settled?(g: number, outcome: EntryResult["outcome"]): void;
  /** The press done after the outcome: the second start's own effect, then the box focused. */
  doDeferred(press: string): void;
  /** The membership of an ended entry could not be undone: the page shows the presence as the disk has it. */
  memberStuck(): void;
  log(line: string): void;
}

export async function entryTurn(entries: Entries, text: string, h: EntryHost, p: EntryPage, deadlineMs = ENTRY_DEADLINE_MS): Promise<EntryResult> {
  const t = entries.begin();
  p.setGen(t.g);
  const row = p.inviteRow(text);
  if (row !== null) p.markWaiting(row, true);
  let r: EntryResult = { outcome: "closed", g: t.g, stuck: false };
  try {
    r = await enterVisitResult(t, h, deadlineMs);
  } finally {
    if (row !== null) p.markWaiting(row, false);
    p.endGen(t.g);
  }
  if (r.outcome === "committed" || r.outcome === "committed-quiet") entries.commit(t.g, r.outcome === "committed");
  if (r.stuck) { p.log(`entry g=${t.g}: membership stuck after the rollback`); p.memberStuck(); }
  if (r.outcome === "failed" || r.outcome === "closed") {
    if (row !== null) p.removeRow(row);
    p.giveBack([text, ...p.takeWaiting()], r.outcome); // the invitation, then what waited behind it, in order, once (row 8, row 9)
    p.log(`entry ${r.outcome}: the invitation and the waiting messages given back, no request`);
  } else if (r.outcome === "committed-quiet") {
    p.giveBack(p.takeWaiting(), r.outcome); // row 10: no greeting; the other unsent messages go back
    p.log("entry committed in Quiet: no greeting, the waiting messages given back");
  }
  p.settled?.(t.g, r.outcome);
  const press = p.takeDeferred(t.g);
  if (press) {
    if (r.outcome === "closed") p.log(`entry: a ${press} made before the close is dropped`); // decision 2
    else p.doDeferred(press);
  }
  entries.settle(t.g);
  if (r.outcome === "failed" && !p.quiet()) await p.sayFailed();
  return r;
}

/** Paws sent in by the person (the slash list or a typed command) during an entry or a visit: the entry, or the committed visit whose words are not sent
 *  yet, ends first (so a join still to answer is undone in its own step), then the tuck goes through the same Membership chain. True when Paws went in. */
export async function tuckPaws(endEntry: (reason: string) => void, membership: Membership): Promise<boolean> {
  endEntry("Paws tucked in");
  return (await membership.tuck()) === "changed";
}
