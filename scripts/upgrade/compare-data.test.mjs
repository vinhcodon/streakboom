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

// The live run of 2026-12-25 (C1 c1-c3-live-79): an empty list or object that grew was reported "lost", and two changes the program makes on purpose failed.
test("an empty list or object that the run filled is kept; one that is gone or became something else is lost", () => {
  const m = fx("0.11.11", "memory.json");
  const grown = { ...m, marks: [{ id: "days.7", t: 1 }], said: { "mark.days.7": 1 } };
  assert.deepEqual(compare(m, grown, "memory"), []);
  const { marks, ...noMarks } = m;
  assert.deepEqual(compare(m, noMarks, "memory"), ["lost: marks (was \"[]\")"]);
  assert.deepEqual(compare(m, { ...m, marks: "" }, "memory"), ["changed: marks: \"[]\" -> \"\""]);
  assert.deepEqual(compare(m, { ...m, marks: { 0: 1 } }, "memory"), ["lost: marks (was \"[]\")"]);
  assert.deepEqual(compare(m, { ...m, said: [] }, "memory"), ["changed: said: \"{}\" -> \"[]\""]);
});

test("the tour is marked done for an existing user, and only that way", () => {
  const p = fx("0.10.0", "pet.json");
  assert.equal(p.tour.done, false);
  assert.deepEqual(compare(p, { ...p, tour: { done: true } }), []);
  const done = { ...p, tour: { done: true } };
  assert.deepEqual(compare(done, { ...p, tour: { done: false } }), ["changed: tour.done: true -> false"]);
  assert.deepEqual(compare(p, { ...p, tour: {} }), ["lost: tour.done (was false)"]);
  assert.deepEqual(compare(p, { ...p, tour: { done: true } }, "memory"), ["changed: tour.done: false -> true"]); // the allowance is the pet file's alone
});

test("keptCheck moves to the day of the run, from empty or an earlier day, and nowhere else", () => {
  const m = fx("0.11.11", "memory.json");
  assert.equal(m.keptCheck, "");
  assert.deepEqual(compare(m, { ...m, keptCheck: "2026-12-25" }, "memory", ["2026-12-25"]), []);
  assert.deepEqual(compare(m, { ...m, keptCheck: "2026-12-24" }, "memory", ["2026-12-25"]), ['changed: keptCheck: "" -> "2026-12-24"']);
  assert.deepEqual(compare(m, { ...m, keptCheck: "2026-12-25" }, "memory"), ['changed: keptCheck: "" -> "2026-12-25"']);
  const later = { ...m, keptCheck: "2026-12-26" };
  assert.deepEqual(compare(later, { ...m, keptCheck: "2026-12-25" }, "memory", ["2026-12-25"]), ['changed: keptCheck: "2026-12-26" -> "2026-12-25"']);
  assert.deepEqual(compare(m, { ...m, keptCheck: "2026-12-25" }, "pet", ["2026-12-25"]), ['changed: keptCheck: "" -> "2026-12-25"']);
});
