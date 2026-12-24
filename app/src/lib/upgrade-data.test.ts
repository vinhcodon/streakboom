import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aiGate, parse } from "./state.ts";
import { parseMemory } from "./memory.ts";

// The upgrade check (ADR-0205, C1 c1-c3-live-67): pet.json and memory.json exactly as 0.10.0 and 0.11.11 wrote them (synthetic, made by those versions'
// own code: scripts/upgrade/make-old-data.mjs; never a person's files) are read by this build. Nothing the old build stored may be lost or changed, and
// the file this build writes back must read the same again. ADR-0090: fields are only ever added.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NOW = Date.UTC(2026, 11, 20, 9, 30); // the day the fixtures were made at, so today's counters count
const VERSIONS = ["0.10.0", "0.11.11"];
const read = (v: string, f: string) => fs.readFileSync(path.join(HERE, "fixtures", "upgrade", v, f), "utf8");

/** Every leaf of a JSON value as [path, value]; arrays by index. */
function leaves(o: unknown, at = ""): [string, unknown][] {
  if (o === null || typeof o !== "object") return [[at, o]];
  const kids = Array.isArray(o) ? o.map((v, i) => [String(i), v] as const) : Object.entries(o as Record<string, unknown>);
  if (!kids.length) return [[at, Array.isArray(o) ? "[]" : "{}"]];
  return kids.flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k));
}
function lost(oldText: string, now: unknown): string[] {
  const after = new Map(leaves(JSON.parse(JSON.stringify(now))));
  return leaves(JSON.parse(oldText)).filter(([k, v]) => !after.has(k) || after.get(k) !== v).map(([k, v]) => `${k}: ${JSON.stringify(v)} -> ${JSON.stringify(after.get(k))}`);
}

for (const v of VERSIONS) {
  test(`a pet.json written by ${v} reads with nothing lost or changed, and its write-back reads the same`, () => {
    const old = read(v, "pet.json");
    const d = parse(old, NOW);
    assert.deepEqual(lost(old, d), []);
    assert.deepEqual(parse(JSON.stringify(d), NOW), d);
  });

  test(`a memory.json written by ${v} reads with nothing lost or changed, and its write-back reads the same`, () => {
    const old = read(v, "memory.json");
    const m = parseMemory(old);
    assert.deepEqual(lost(old, m), []);
    assert.deepEqual(parseMemory(JSON.stringify(m)), m);
  });

  test(`after ${v}, today's chats keep counting against 60 (no older build knew Paws, so no day has Paws in it)`, () => {
    const d = parse(read(v, "pet.json"), NOW);
    assert.equal(d.ai.chat, 59);
    assert.equal(aiGate(d, "chat", NOW), "ok", "the 60th chat is allowed");
    assert.equal(aiGate({ ...d, ai: { ...d.ai, chat: 60 } }, "chat", NOW), "cap", "the 61st is not, before Paws has joined");
  });

  test(`the files of ${v} store no global shortcut (ADR-0205: none is registered until the person sets one)`, () => {
    const text = read(v, "pet.json") + read(v, "memory.json");
    assert.equal(/hotkey|shortcut|Ctrl\+/i.test(text), false);
  });
}

test.todo("ADR-0205's rule on the upgraded data: the cap is 60 until Paws joins today, then 120 (needs C2's day-joined rule; the call goes here once it exists)");
