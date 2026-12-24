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
  notices.done(); // the close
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
  notices.done();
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
  assert.match(page, /outcome\.startsWith\("committed"\)\) notices\.done\(\)/);
  assert.match(page, /endEntry\("the box was closed"\);\n\s+notices\.done\(\);/);
  assert.match(page, /boxNotes = \[\];\n\s+notices\.done\(\);/);
  assert.match(page, /sayWhenCalm\(notices\.later\(ui\.memNotice\.replace/);
});
