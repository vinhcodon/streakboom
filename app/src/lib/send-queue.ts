// The chat's send queue (#19): a message sent while another one is being handled waits, shows as "waiting", and goes after it, in the order sent. "Being
// handled" lasts until the dispatch has settled AND the answers it produced have been presented, so a waiting message never replaces an answer the person has
// not seen yet. Early returns (a cap line, a command, an offline line) settle like any other dispatch, so the next message always goes.
//
// T2b (ADR-0167 row 3, ADR-0176): an invitation, and so every message queued behind it, also waits for the end of delivery of Peak's earlier solo lines
// (presented and read). It waits in the list, so it still counts as queued (rows 4 and 5); a plain message with no invitation ahead of it goes as before.

export interface Waiting { id: number; text: string; at: number }

/** What holds an invitation (T2b): which message is one, whether a solo line is still being delivered, and the moment none is. Without it nothing is held. */
export interface Hold {
  holds(text: string): boolean;
  delivering(): boolean;
  delivered(): Promise<void>;
}

export class SendQueue {
  private q: Waiting[] = [];
  private running = false;
  private nextId = -1;

  /** `dispatch` handles one message; `presented` resolves once every answer it produced has been presented; `changed` is told when the waiting list changes. */
  private dispatch: (text: string) => Promise<unknown>;
  private presented: () => Promise<void>;
  private changed: () => void;
  private hold: Hold | null;
  /** The pump is waiting for a held invitation's turn; `wake` ends that wait so the head is looked at again (any change of the list does it). */
  private holding = false;
  private wake: () => void = () => {};
  constructor(dispatch: (text: string) => Promise<unknown>, presented: () => Promise<void>, changed: () => void = () => {}, hold: Hold | null = null) {
    this.dispatch = dispatch;
    this.presented = presented;
    this.changed = changed;
    this.hold = hold;
  }

  /** The messages waiting, oldest first. */
  waiting(): readonly Waiting[] { return this.q; }

  /** A message is being handled: true from its acceptance (set in `send` before any await) until its dispatch has settled and its answers have been presented,
   *  also while the pump waits for a held invitation's turn. The active message has left `waiting()`, so this is how pending work sees it (T3a, Codex's R2). */
  active(): boolean { return this.running; }

  /** A message from the person: handled now if nothing is being handled (and, for an invitation, no solo line is being delivered), else it waits behind the
   *  others. */
  send(text: string, now: number): "now" | "queued" {
    if (this.running) {
      if (this.holding && this.q.length === 0 && !(this.hold?.holds(text) && this.hold.delivering())) {
        // the held invitation was taken (a close, Quiet, the end of a visit) while the pump waited: nothing is ahead, so this message goes as before T2b
        this.q.push({ id: this.nextId--, text, at: now });
        this.nudge();
        return "now";
      }
      this.q.push({ id: this.nextId--, text, at: now });
      this.changed();
      this.nudge();
      return "queued";
    }
    this.running = true; // set before any await: a message that arrives during the first step already queues behind this one
    if (this.hold && this.hold.holds(text) && this.hold.delivering()) {
      // an invitation sent after the call settled, while Peak's line is still being read: it waits in the list (ADR-0176)
      this.q.push({ id: this.nextId--, text, at: now });
      this.changed();
      void this.pump(undefined);
      return "queued";
    }
    void this.pump(text);
    return "now";
  }

  /** The waiting messages are given back (the chat visit was dismissed): they are not sent; the caller returns their text to the person. */
  takeAll(): string[] {
    const t = this.q.map((w) => w.text);
    this.q = [];
    this.changed();
    this.nudge();
    return t;
  }

  /** Row 4 (T2b): the first waiting message that `isFrom` picks (an invitation) and every message behind it leave the queue, in order; the ones before it stay
   *  and go as usual. Empty when none is picked. */
  takeFrom(isFrom: (text: string) => boolean): string[] {
    const i = this.q.findIndex((w) => isFrom(w.text));
    if (i < 0) return [];
    const t = this.q.splice(i).map((w) => w.text);
    this.changed();
    this.nudge();
    return t;
  }

  /** Row 5 (T2b): the waiting messages that `keep` picks (an invitation) stay, in order; every other one leaves the queue and is returned, in order. */
  keepOnly(keep: (text: string) => boolean): string[] {
    const out = this.q.filter((w) => !keep(w.text)).map((w) => w.text);
    if (out.length === 0) return [];
    this.q = this.q.filter((w) => keep(w.text));
    this.changed();
    this.nudge();
    return out;
  }

  /** Ends the pump's wait for a held invitation (it then looks at the head again); nothing when it is not waiting. */
  private nudge() { const w = this.wake; this.wake = () => {}; w(); }

  private async pump(first: string | undefined): Promise<void> {
    let text: string | undefined = first;
    for (;;) {
      if (text !== undefined) {
        try { await this.dispatch(text); } catch { /* a failed dispatch still lets the next message go */ }
        try { await this.presented(); } catch { /* idem */ }
      }
      const head = this.q[0];
      if (!head) break;
      if (this.hold && this.hold.holds(head.text) && this.hold.delivering()) {
        // the invitation waits at the head of the list until Peak's earlier lines are read, or until the list changes (a close or Quiet may take it, rows 4
        // and 5); either way the head is looked at again. A wait that ends later finds no one acting on it: the loop has moved on
        const woke = new Promise<void>((r) => { this.wake = r; });
        this.holding = true;
        try { await Promise.race([this.hold.delivered(), woke]); } catch { /* a failed wait does not stall the queue */ }
        this.holding = false;
        this.wake = () => {};
        text = undefined;
        continue;
      }
      this.q.shift();
      this.changed();
      text = head.text;
    }
    this.running = false;
  }
}
