// How often the Live room is painted whole (ADR-0214): a moon that nobody sees must not cost anything, and a hair's change must not paint the whole room again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moonIn, moonThrough, Room, skyOn } from "../../site/live-light.js";

const W = 1672, H = 941, MOON = { az: 256, alt: 27, lit: 0.5, litTilt: 180, northTilt: 0, sunAlt: -30 }, HIDDEN = { sun: 0, cloud: 100, fog: 0.7 };

test("the light on the wall is what comes through cloud, fog and rain", () => {
  const clear = moonThrough(moonIn(MOON), {});
  assert.equal(clear.seen, 1);
  assert.ok(clear.shine > 0.5);
  assert.deepEqual(moonThrough(moonIn(MOON), HIDDEN), { seen: 0, shine: 0 });
  assert.deepEqual(moonThrough(moonIn(MOON), { wet: 1 }), { seen: 0, shine: 0 });
  assert.deepEqual(moonThrough(null, {}), { seen: 0, shine: 0 });
  for (const more of [{ cloud: 80 }, { fog: 0.5 }, { sun: 0.5 }, { wet: 0.5 }]) assert.ok(moonThrough(moonIn(MOON), more).shine < clear.shine, JSON.stringify(more));
  assert.equal(skyOn(1260, 390, 1040, 0, moonThrough(moonIn(MOON), HIDDEN).shine), 0.45, "the sky's own light is not dimmed by a moon nobody sees");
});

test("two moments close together give the same light", () => {
  assert.deepEqual(moonThrough(moonIn(MOON), {}), moonThrough(moonIn({ ...MOON, az: 256.0003, lit: 0.500002 }), {}));
});

/** a stand-in for the page and its graphics: it draws nothing and counts the paints of the upper canvas, whole and in part */
function counted(run) {
  const paints = { whole: 0, part: 0 }, was = globalThis.document;
  const context = (canvas) => { let bound = null; const made = {
    getProgramParameter: (p, what) => (what === "ACTIVE_UNIFORMS" ? 1 : true), getShaderParameter: () => true, isContextLost: () => false, getExtension: () => null, getAttribLocation: () => 0, getError: () => 0,
    getUniformLocation: (p, n) => ({ n }), getActiveUniform: () => ({ name: "part", size: 1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    bindFramebuffer: (t, f) => { bound = f; }, viewport: (x, y, w, h) => { if (!bound) paints[w === W && h === H ? "whole" : "part"]++; } };
    return new Proxy(made, { get: (o, k) => (k in o ? o[k] : k === "canvas" ? canvas : /^[A-Z0-9_]+$/.test(String(k)) ? String(k) : () => ({})), set: (o, k, v) => { o[k] = v; return true; } }); };
  globalThis.document = { createElement: () => { const canvas = { width: 0, height: 0, style: {}, dataset: {} }, c = context(canvas); canvas.getContext = () => c; return canvas; } };
  try { return run(paints); } finally { globalThis.document = was; }
}

const read = (p) => JSON.parse(readFileSync(new URL(`../../site/assets/live/${p}`, import.meta.url), "utf8"));
/** a hundred pictures of one kind, 76 ms apart, after the first; the moon goes on by a hair each time, as the real one does */
const paintsOf = (more, puff = null, change = () => ({})) => counted((paints) => {
  const pics = new Proxy({}, { get: () => ({ width: 8, height: 8 }) }), room = Room(pics, read("day/day.json"), read("curves.json"));
  const at = (i) => room.draw({ t: 0, minute: 1260.01 + i * 1e-5, rise: 390, set: 1040, sleeping: false, nap: false, wet: 0, streaks: 1, sun: 1, sec: 0, ...more, ...change(i), more: { ...more.more, ...change(i).more, moon: { ...MOON, az: 256 + i * 3e-4, lit: 0.5 + i * 1e-6 } },
    air: { s: i * 0.076, since: 40, sway: 1, swing: 1, blow: null, wind: 1, puff, light: 0, motes: 0, stir: 0, sky: 0, every: 76 } });
  at(0); paints.whole = paints.part = 0; for (let i = 1; i <= 100; i++) at(i); return { ...paints };
});

test("with the moon in a clear sky only what moves is painted, not the whole room each time", () => {
  const n = paintsOf({});
  assert.ok(n.whole <= 3, JSON.stringify(n));
  assert.ok(n.part >= 100, JSON.stringify(n));
});

test("a moon behind cloud and fog costs no whole paint, not even while the curtain is lifted by a puff", () => {
  const { sun, ...more } = HIDDEN;
  for (const puff of [null, { age: 3, len: 8, amp: 0.3 }]) {
    const n = paintsOf({ sun, more }, puff);
    assert.equal(n.whole, 0, JSON.stringify(n));
    assert.ok(n.part >= 100, JSON.stringify(n));
  }
});

test("fog and water on the glass are seen in the window alone: as they come and go the room is not painted whole each time", () => {
  // with a moon in the sky its light on the wall fades with the fog, in steps; the water changes nothing in the room
  const fog = paintsOf({}, null, (i) => ({ more: { fog: (0.7 * i) / 100 } }));
  assert.ok(fog.whole <= 40, `fog before the moon: ${JSON.stringify(fog)}`);
  const glass = paintsOf({ sun: 0, more: { cloud: 100, fog: 0.7 } }, null, (i) => ({ more: { cloud: 100, fog: 0.7, glass: 1 - i / 100 } }));
  assert.ok(glass.whole <= 1, `water on the glass: ${JSON.stringify(glass)}`);
});

test("rain comes and the sky clears in steps, not at every picture", () => {
  const sky = paintsOf({ more: { cloud: 100, fog: 0.7 } }, null, (i) => ({ sun: 0.2 + i / 1000, more: { cloud: 100, fog: 0.7 } }));
  assert.ok(sky.whole <= 12, JSON.stringify(sky));
});
