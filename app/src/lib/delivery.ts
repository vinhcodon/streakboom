// T2b (ADR-0167 rows 3, 4, 5, 7; ADR-0175): the end of a line's delivery and the messages held behind solo work. Pure logic: the clock and the showing come in
// as dependencies, so it is tested with a fake clock and held callbacks.
//
// Delivery of a line ends when it has been presented AND its read beat has passed (the contract text of ADR-0167). Each line releases only itself.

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

/** What the send queue waits for before the next message goes (#19 and row 3): the chain of the group's lines is still AND no solo line is being delivered,
 *  read again until nothing new started meanwhile. */
export async function settled(chain: () => Promise<unknown>, d: Deliveries): Promise<void> {
  for (;;) {
    const c = chain();
    await c.catch(() => {});
    await d.idle();
    if (c === chain() && d.pending() === 0) return;
  }
}
