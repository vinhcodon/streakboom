// A line that tells the person something (what is remembered, a key result, an update) must be seen: a bubble, or one note row of the chat box. While the box
// shows there is no bubble beside it (ADR-0161 point 3), so a line still on screen when the box opens becomes a row, once. A box that has just opened is
// provisional until the visit is committed (or the box closed): only then may it go without a close (a rolled back entry), its rows are taken back and the
// lines return as a bubble. A row in an established box is delivered: nothing takes it back and nothing replays it.

export interface NoticeHost {
  boxStays(): boolean;
  now(): number;
  addRow(text: string): number;
  removeRow(id: number): void;
  bubble(text: string, ms: number): void;
}

interface Notice { text: string; ms: number; until: number; row: number | null }

export class Notices {
  private items: Notice[] = []; // only what can still change: a bubble that a box may cover, or a row of a provisional box
  private provisional = false;
  private waiting = new Set<{ text: string; ms: number }>(); // told when the moment is calm, or when the box opens first
  private h: NoticeHost;
  constructor(h: NoticeHost) { this.h = h; }

  tell(text: string, ms = 0): void {
    const n: Notice = { text, ms, until: this.h.now() + Math.max(ms, 4000 + text.length * 60), row: null }; // the bubble's own time (showBubble)
    if (this.h.boxStays()) n.row = this.h.addRow(text);
    else this.h.bubble(text, ms);
    if (n.row === null || this.provisional) this.items.push(n);
  }

  /** For a line that waits for a calm moment: returns what to call at that moment. With the box already open it is told now. */
  later(text: string, ms = 0): () => void {
    if (this.h.boxStays()) { this.tell(text, ms); return () => {}; }
    const w = { text, ms };
    this.waiting.add(w);
    return () => { if (this.waiting.delete(w)) this.tell(text, ms); };
  }

  boxOpened(): void {
    this.provisional = true;
    const now = this.h.now();
    this.items = this.items.filter((n) => n.row !== null || now < n.until); // one whose time was over has been seen
    for (const n of this.items) if (n.row === null) n.row = this.h.addRow(n.text);
    for (const w of [...this.waiting]) { this.waiting.delete(w); this.tell(w.text, w.ms); }
  }

  /** The box session ended without a close. A provisional box: the entry rolled back, so what was a row is a bubble again. An established one: nothing. */
  boxDropped(): void {
    if (!this.provisional) return;
    this.provisional = false;
    const back = this.items.filter((n) => n.row !== null);
    if (!back.length) return;
    for (const n of back) this.h.removeRow(n.row!);
    const text = back.map((n) => n.text).join("\n");
    const ms = Math.max(...back.map((n) => n.ms));
    const until = this.h.now() + Math.max(ms, 4000 + text.length * 60);
    this.items = back.map((n) => ({ ...n, until, row: null })); // each stays its own notice: a later box gets one row for each
    this.h.bubble(text, ms);
  }

  /** The box is established (the visit committed, or a failed entry left it), or the person closed or cleared it: its rows are delivered. */
  settle(): void {
    this.provisional = false;
    this.items = this.items.filter((n) => n.row === null);
  }
}
