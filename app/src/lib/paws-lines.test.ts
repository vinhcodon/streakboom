import { test } from "node:test";
import assert from "node:assert/strict";
import { PAWS_LINES, pawsLines, pickOther } from "./paws-lines.ts";

test("ADR-0200: every language has every line, the rows are the copy's and no leaving row says \"Paws ra\"", () => {
  for (const l of Object.values(PAWS_LINES)) {
    for (const list of [l.accept, l.hello, l.bye, l.already]) assert.ok(list.length >= 2 && list.every((x) => x.length > 0));
    assert.ok(l.cameIn && l.wentHome && l.notHere);
  }
  assert.equal(PAWS_LINES.vi.wentHome, "Paws về");
  assert.equal(PAWS_LINES.vi.cameIn, "Paws vào");
  assert.equal(pawsLines("xx"), PAWS_LINES.en);
});

test("a line is never said twice in a row", () => {
  for (const r of [0, 0.5, 0.999]) assert.notEqual(pickOther(["a", "b", "c"], "a", () => r), "a");
  assert.equal(pickOther(["a"], "a"), "a");
});
