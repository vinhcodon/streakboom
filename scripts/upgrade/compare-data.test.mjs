import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compare } from "./compare-data.mjs";

const fx = (v, f) => JSON.parse(fs.readFileSync(new URL(`../../app/src/lib/fixtures/upgrade/${v}/${f}`, import.meta.url), "utf8"));

test("the same file, or one with fields added, has no problem", () => {
  const p = fx("0.11.11", "pet.json");
  assert.deepEqual(compare(p, p), []);
  assert.deepEqual(compare(p, { ...p, duo: { pawsDay: "2026-12-25" }, settings: { ...p.settings, newThing: 1 } }), []);
});

test("a field that is gone, or a kept value that changed, is a problem", () => {
  const p = fx("0.11.11", "pet.json");
  const { closeness, ...noCloseness } = p;
  assert.deepEqual(compare(p, noCloseness), ["lost: closeness (was 46)"]);
  assert.deepEqual(compare(p, { ...p, settings: { ...p.settings, lang: "auto" } }), ['changed: settings.lang: "vi" -> "auto"']);
  assert.deepEqual(compare(p, { ...p, settings: { ...p.settings, updates: "ask" } }), ['changed: settings.updates: "off" -> "ask"']);
});

test("what a run moves by itself is not a problem: the time seen, the mood, today's counters starting again", () => {
  const p = fx("0.10.0", "pet.json");
  assert.deepEqual(compare(p, { ...p, lastSeen: p.lastSeen + 5000, mood: 70, ai: { day: "2026-12-26", chat: 0, proactive: 0, note: 0, coolUntil: 0 } }), []);
  const m = fx("0.10.0", "memory.json");
  assert.deepEqual(compare(m, { ...m, sessions: m.sessions + 1, days: m.days + 1, lastDay: "2026-12-26" }, "memory"), []);
  assert.deepEqual(compare(m, { ...m, petName: "" }, "memory"), ['changed: petName: "Mochi test" -> ""']);
});
