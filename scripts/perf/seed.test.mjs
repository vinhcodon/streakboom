// The pet.json the runner writes before each T5 launch (ADR-0191, C1's choice (a) of 2026-12-24): a returning user, so no first-launch card opens.
// Read by the app's own load function, so a change there that drops a field fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultData, parse, shouldAskConsent, shouldAskDaily, shouldAskStartup } from "../../app/src/lib/state.ts";

const DIR = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(DIR, "seed-returning.json"), "utf8");

test("the seed is plain JSON with no byte-order mark (the app's JSON.parse would reject it and start fresh)", () => {
  assert.notEqual(raw.charCodeAt(0), 0xfeff);
  assert.doesNotThrow(() => JSON.parse(raw));
});

test("the app's load function reads the seed as a returning user: tour done, no consent ask, consent unanswered, no update check", () => {
  const now = Date.UTC(2026, 11, 24, 10);
  const d = parse(raw, now);
  assert.equal(d.tour.done, true, "the tour never opens");
  assert.equal(shouldAskConsent(d), false, "the consent card is not asked again");
  assert.equal(d.telemetry.consent, "unset", "nobody answered for the person");
  assert.equal(shouldAskDaily(d), false);
  assert.equal(d.settings.updates, "off", "no update check at 60 s, no update card");
  assert.equal(shouldAskStartup(d, now, 1), false, "start-with-Windows needs two days of use; the memory is fresh");
});

test("the seed is minimal: everything else is the app's default", () => {
  const now = Date.UTC(2026, 11, 24, 10);
  const d = parse(raw, now), base = defaultData(now);
  const strip = (x) => ({ ...x, tour: null, telemetry: { ...x.telemetry, asks: null }, settings: { ...x.settings, updates: null } });
  assert.deepEqual(strip(d), strip(base));
  assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ["settings", "telemetry", "tour"]);
});
