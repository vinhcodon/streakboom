// T3a (ADR-0165 decision 2, ADR-0166 Q3, ADR-0167 rows 16 to 19, ADR-0184): what holds the automatic fade of the chat box, and the page's answer when the
// native side says the fade has completed. The pet page owns the pending work (P) and the visit, so it decides the end; the native side owns the clock and the
// window. Pure: the page passes its own state in.

/** Whether the hold acts on the fade. The motion rule of the project: the author sees a test build before a visible change is committed, so this is
 *  switched on (here and in `fade.rs`) only after the author has looked. Off, the page still reports P and answers the native side, and the fade behaves as before. */
export const HOLD_ACTS_ON_FADE = true;

/** The page's pending work, as P of ADR-0167: a message queued; a message being handled, from its acceptance through every await of its dispatch (the
 *  presence query, a command, the entry, the charge) until it has settled and its answers are presented (Codex's R2); an entry in progress; a pet's turn running (a call not settled, the beats between its lines);
 *  a line of the group still to be presented or in its read beat; one of Peak's solo lines not yet delivered (presented and read); Peak's solo call. */
export interface Pending {
  queued: number;
  dispatching: boolean;
  entering: boolean;
  turns: number;
  chain: number;
  deliveries: number;
  thinking: boolean;
}

/** P is not empty: the fade must not start, and a completed fade must not end the visit (rows 16, 17, 19). */
export function held(p: Pending): boolean {
  return p.queued > 0 || p.dispatching || p.entering || p.turns > 0 || p.chain > 0 || p.deliveries > 0 || p.thinking;
}

/** The answer to the native "the fade has completed" (`gen` names that completion): end the visit for that completion, or hold (row 19: the guards are rechecked
 *  in the same step, by the owner of P). With the hold not acting, the answer is always to end, as the fade did before T3a. */
export function answerFadeDone(gen: number, pending: boolean, holdActs: boolean): { end: true; gen: number } | { end: false } {
  return holdActs && pending ? { end: false } : { end: true, gen };
}

/** Tells the native side when P changes, each report numbered so that an older one arriving late is ignored there. */
export class HoldReporter {
  private last: boolean | null = null;
  private seq = 0;
  private send: (held: boolean, seq: number) => void;
  constructor(send: (held: boolean, seq: number) => void) { this.send = send; }
  report(h: boolean): void {
    if (h === this.last) return;
    this.last = h;
    this.send(h, ++this.seq);
  }
  /** Say it again on the next report (the native side may have been reset, e.g. a new box window). */
  forget(): void { this.last = null; }
}
