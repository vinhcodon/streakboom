// The moon in the Live window (ADR-0214): where the painter puts what moonSky() says, and that nothing of it is seen outside the window.
import { test } from "node:test";
import assert from "node:assert/strict";
import { moonIn, skyOn } from "../../site/live-light.js";
import { moonSky } from "../../site/live-moon.js";

const sky = (more = {}) => ({ az: 256, alt: 27, lit: 0.5, litTilt: 180, northTilt: 0, sunAlt: -30, ...more });
const FROM = Date.parse("2026-12-28T00:00:00+07:00");

test("no moon outside the window, by day, or when it is new", () => {
  for (const more of [{ az: 238 }, { az: 274 }, { alt: 6 }, { alt: 47 }, { sunAlt: 5 }, { lit: 0.01 }]) assert.equal(moonIn(sky(more)), null, JSON.stringify(more));
  assert.equal(moonIn(null), null);
  assert.equal(moonIn(undefined), null);
});

test("in the window it is wholly there, inside the pane, and shines more the fuller it is", () => {
  const half = moonIn(sky()), full = moonIn(sky({ lit: 1 })), thin = moonIn(sky({ lit: 0.1 }));
  assert.equal(half.on, 1);
  assert.ok(thin.shine < half.shine && half.shine < full.shine && full.shine <= 1);
  assert.ok(half.x > 215 && half.x < 500 && half.y > 30 && half.y < 415);
});

test("over sixty nights it comes and goes softly, never by a step", () => {
  let seen = 0;
  for (let k = 0, was = null; k < 60 * 1440; k++) {
    const now = moonIn(moonSky(FROM + k * 6e4)), on = now?.on ?? 0;
    if (was !== null) assert.ok(Math.abs(on - was) < 0.2, `minute ${k}: ${was} to ${on}`);
    if (on) seen++;
    was = on;
  }
  assert.ok(seen > 600, `the moon is in the window for ${seen} minutes`);
});

test("the sky's own light: only when dark, never in rain, and it gives way to the moon", () => {
  const rise = 390, set = 1040, at = (m, wet = 0, shine = 0) => skyOn(m, rise, set, wet, shine);
  for (const m of [0, 180, 1200, 1439]) assert.equal(at(m), 0.45);
  for (const m of [rise, 720, set]) assert.equal(at(m), 0);
  assert.equal(at(1200, 1), 0);
  assert.equal(at(1200, 0, 0.5), 0);
  for (let m = 1; m < 1440; m++) assert.ok(Math.abs(at(m) - at(m - 1)) < 0.04, `minute ${m}`);
});
