import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Notices } from "./notices.ts";

function world(boxStays = false) {
  const w = { t: 1000, open: boxStays, rows: new Map<number, string>(), bubbles: [] as string[], n: 0 };
  const notices = new Notices({ boxStays: () => w.open, now: () => w.t, addRow: (s) => { w.rows.set(--w.n, s); return w.n; }, removeRow: (id) => void w.rows.delete(id), bubble: (s) => w.bubbles.push(s) });
  const open = () => { w.open = true; notices.boxOpened(); };
  const rows = () => [...w.rows.values()];
  return { w, notices, open, rows };
}

test("with the box already open a notice is one row and no bubble", () => {
  const { w, notices, rows } = world(true);
  notices.tell("nhớ");
  notices.boxOpened();
  assert.deepEqual([rows(), w.bubbles], [["nhớ"], []]);
});

test("a notice on screen when the box opens becomes one row, once, and stays after the close", () => {
  const { w, notices, open, rows } = world();
  notices.tell("nhớ");
  w.t += 1000;
  open();
  notices.boxOpened();
  notices.settle(); // the close
  assert.deepEqual([rows(), w.bubbles], [["nhớ"], ["nhớ"]]);
});

test("a failed entry takes the row back and the notice returns as a bubble", () => {
  const { w, notices, open, rows } = world();
  notices.tell("nhớ", 9000);
  open();
  w.open = false;
  notices.boxDropped();
  notices.boxDropped();
  assert.deepEqual([rows(), w.bubbles], [[], ["nhớ", "nhớ"]]);
  open(); // and a later box still gets it once
  assert.deepEqual(rows(), ["nhớ"]);
});

test("a committed visit keeps the row: nothing returns when the box later goes", () => {
  const { w, notices, open, rows } = world();
  notices.tell("nhớ");
  open();
  notices.settle();
  notices.boxDropped();
  assert.deepEqual([rows(), w.bubbles.length], [["nhớ"], 1]);
});

test("a notice whose time was over when the box opened gets no row", () => {
  const { w, notices, open, rows } = world();
  notices.tell("nhớ");
  w.t += 4000 + 3 * 60;
  open();
  assert.deepEqual(rows(), []);
});

test("a notice still waiting for a calm moment is a row when the box opens first, and is not told again", () => {
  const { w, notices, open, rows } = world();
  const calm = notices.later("nhớ", 9000);
  open();
  calm();
  assert.deepEqual([rows(), w.bubbles], [["nhớ"], []]);
  const already = world(true);
  already.notices.later("nhớ")();
  assert.deepEqual(already.rows(), ["nhớ"]);
  const calmFirst = world();
  calmFirst.notices.later("nhớ")();
  assert.deepEqual([calmFirst.rows(), calmFirst.w.bubbles], [[], ["nhớ"]]);
});

test("the page wires the notices: session begins and ends, commit, close, clear; the memory notice waits through them", () => {
  const page = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(page, /listen<boolean>\("duo-box-session", \(e\) => \{ boxStays = e\.payload; if \(boxStays\) notices\.boxOpened\(\); else notices\.boxDropped\(\); \}\)/);
  assert.match(page, /outcome\.startsWith\("committed"\) \|\| !fromBubbleOnly\) notices\.settle\(\)/);
  assert.match(page, /endEntry\("the box was closed"\);\n\s+notices\.settle\(\);/);
  assert.match(page, /boxNotes = \[\];\n\s+notices\.settle\(\);/);
  assert.match(page, /sayWhenCalm\(notices\.later\(ui\.memNotice\.replace/);
});

test("a notice told in an established box is delivered: a later loss or a failed re-invitation touches nothing", () => {
  for (const end of ["destroyed", "a failed re-invitation"]) {
    const { w, notices, open, rows } = world();
    open();
    notices.settle(); // the commit
    notices.tell("sau");
    if (end === "destroyed") { w.open = false; notices.boxDropped(); }
    else notices.settle(); // the box stays from before: no open, no drop
    assert.deepEqual([rows(), w.bubbles], [["sau"], []], end);
  }
});

// Codex on #29: every short order, against a small model of its own. Each notice is delivered, its row is never removed after the commit (or the close), and it
// is shown again only after a rollback.
test("every order of up to six events keeps the three rules", () => {
  const OPS = ["tell", "later", "calm", "open", "commit", "close", "drop", "loss", "wait"] as const;
  let orders = 0;
  const run = (seq: (typeof OPS)[number][]) => {
    const { w, notices, rows } = world();
    const calms: (() => void)[] = [];
    let n = 0, provisional = false, rollbacks = 0;
    const told: string[] = [], delivered = new Set<string>(), waiting = new Set<string>(), kept = new Set<string>();
    const bubbled = (id: string) => w.bubbles.filter((b) => b.split("\n").includes(id)).length;
    for (const op of seq) {
      if (op === "tell") { const id = "n" + ++n; told.push(id); notices.tell(id); }
      else if (op === "later") { const id = "n" + ++n; told.push(id); waiting.add(id); const c = notices.later(id); calms.push(() => { c(); waiting.delete(id); }); }
      else if (op === "calm") calms.shift()?.();
      else if (op === "open") { if (w.open) return; w.open = true; provisional = true; notices.boxOpened(); waiting.clear(); }
      else if (op === "commit") { if (!w.open) return; provisional = false; for (const r of rows()) kept.add(r); notices.settle(); }
      else if (op === "close") { if (!w.open) return; w.open = false; provisional = false; for (const r of rows()) kept.add(r); notices.settle(); }
      else if (op === "drop" || op === "loss") { if (!w.open) return; w.open = false; if (provisional) rollbacks++; else for (const r of rows()) kept.add(r); const had = rows(); provisional = false; notices.boxDropped(); for (const id of had) if (!rows().includes(id)) assert.ok(bubbled(id) > 0, "taken back and not shown: " + seq.join()); }
      else w.t += 100_000;
      for (const id of rows()) delivered.add(id);
      for (const id of told) {
        if (bubbled(id)) delivered.add(id);
        if (!waiting.has(id)) assert.ok(delivered.has(id), "never delivered: " + seq.join());
        assert.ok(rows().filter((r) => r === id).length <= 1, "two rows: " + seq.join());
        assert.ok(bubbled(id) <= 1 + rollbacks, "shown again without a rollback: " + seq.join());
      }
      for (const id of kept) assert.ok(rows().includes(id), "a delivered row was removed: " + seq.join());
    }
    orders++;
  };
  const walk = (seq: (typeof OPS)[number][]) => { if (seq.length) run(seq); if (seq.length < 6) for (const op of OPS) walk([...seq, op]); };
  walk([]);
  assert.ok(orders > 40_000, String(orders));
});
