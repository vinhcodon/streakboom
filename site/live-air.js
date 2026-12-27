// What the air and the light do on the Live page at a moment, between the big gusts (ADR-0209 points 23 to 25). Pure: everything comes from the
// time, so everyone sees the same. Between two gusts there is one small puff, and one of these: a thin cloud passes before the sun (by day), or
// the hem hangs wholly still for a while. One thing at a time; after a gust at least 30 seconds with only the hem. At night half as many puffs.
import { GUST, gustOf, nightAt } from "./live-day.js";
const clamp = (v) => Math.min(1, Math.max(0, v)), ease = (a, b, v) => (1 - Math.cos(Math.PI * clamp((v - a) / (b - a)))) / 2;
const dice = (n, salt) => { let r = Math.imul(n ^ salt, 0x9e3779b1); r ^= r >>> 15; r = Math.imul(r, 0x85ebca6b); r ^= r >>> 13; let t = r >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let q = Math.imul(t ^ (t >>> 15), 1 | t); q ^= q + Math.imul(q ^ (q >>> 7), 61 | q); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };
// The clouds go on for ever, each round its own road in the painter; counting from here keeps them where they were when the page was approved
const SKY_FROM = 1_964_999_300; // seconds of cloud time, taken off so that the numbers stay small
/** One wind for the room and the sky: its strength now, about 1, and how far it has blown (its integral, so that clouds neither jump nor turn back). A gust carries them on. */
export const windAt = (s) => 1 + .3 * Math.sin(.071 * s + 1) + .14 * Math.sin(.173 * s);
const blown = (s) => { const n = Math.floor(s / GUST.every), g = gustOf(n); return s - .3 / .071 * Math.cos(.071 * s + 1) - .14 / .173 * Math.cos(.173 * s) + 14 * (n + ease(g + 1, g + GUST.length, s)); };
/** swing: the hem's sway in pixels of the painting to each side; puff: how much of a gust a puff is, from and to; gust: the size of a gust, from and to. */
export const AMOUNT = { swing: 5, puff: [.27, .36], gust: [.7, 1] };
/** The gust of a slot: its size and its kind, never the kind of the one before. */
export function blowOf(slot) { const d = dice(slot, 0x2c1b3), kind = (n) => ((n % 3) + 3) % 3; return { size: AMOUNT.gust[0] + (AMOUNT.gust[1] - AMOUNT.gust[0]) * d(), kind: kind(slot + (kind(slot) && dice(Math.floor(slot / 3), 7)() < .5 ? kind(slot) : 0)) }; }
const TAIL = 2.5; // the hem answers a puff a little later than the rail

/** What lies between the gust of a slot and the next one; seconds as gustOf() counts them. */
let kept = {};
export function planOf(slot) {
  if (kept[slot]) return kept[slot];
  const d = dice(slot, 0x51ed27), here = gustOf(slot), next = gustOf(slot + 1), night = nightAt(slot * GUST.every);
  const from = here + GUST.length + 32, to = next - 6;
  const puff = { len: 7 + 3 * d(), amp: AMOUNT.puff[0] + (AMOUNT.puff[1] - AMOUNT.puff[0]) * d() }, light = { len: 30 + 14 * d(), amp: .75 + .25 * d() }, still = { len: 10 + 10 * d() };
  const cloud = d() < .6 && !night, second = cloud ? light : still, list = d() < .5 ? [puff, second] : [second, puff];
  if (night && slot % 2 === 0) list.splice(list.indexOf(puff), 1); // at night half as many puffs
  const long = (e) => e.len + (e === puff ? TAIL : e === still ? 10 : 0); let spare = to - from - list.reduce((n, e) => n + long(e) + 3, 0), at = from;
  for (const e of list) { const gap = spare * d() * .8; spare -= gap; at += gap; e.start = at; at += long(e) + 3; }
  if (Object.keys(kept).length > 20) kept = {};
  return (kept[slot] = { from, to, puff: list.includes(puff) ? puff : null, light: cloud ? light : null, still: cloud ? null : still });
}
/**
 * ms: the moment; minute, rise, set as given to draw(). gust: true while a big gust blows. damp: 1, going to 0 within some seconds when rain comes (live.js moves it).
 * The answer goes to room.draw({ ..., air }). every: milliseconds until the next picture is worth painting.
 */
export function airAt(ms, { minute, rise, set, gust = false, damp = 1, sun = 1 }) {
  const s = (ms + 252e5) / 1000, slot = Math.floor(s / GUST.every), next = gustOf(slot + 1), here = gustOf(slot), last = gustOf(slot - 1);
  const p = planOf(s < here ? slot - 1 : slot);
  const since = Math.min(...[here, last].filter((g) => s >= g).map((g) => s - g - GUST.length), 99), till = Math.min(...[here, next].filter((g) => g >= s).map((g) => g - s), 99);
  const q = p.still, still = q ? ease(q.start, q.start + 5, s) * (1 - ease(q.start + 5 + q.len, q.start + 10 + q.len, s)) : 0;
  let sway = (1 - still) * damp; if (sway < .004) sway = 0;
  let puff = null; if (p.puff && !gust && damp > 0) { const age = s - p.puff.start; if (age > 0 && age < p.puff.len + TAIL) puff = { age, len: p.puff.len, amp: p.puff.amp * damp }; }
  let light = 0; if (p.light && sun === 1) { const a = (s - p.light.start) / p.light.len; if (a > 0 && a < 1) light = p.light.amp * ease(0, .45, a) * (1 - ease(.55, 1, a)) * ease(rise + 40, rise + 50, minute) * (1 - ease(set - 14, set - 4, minute)) * damp; }
  // dust shows only while the late sun shines in; a gust stirs it, and it settles again over half a minute
  const beam = sun * damp * ease(set - 90, set - 60, minute) * (1 - ease(set - 16, set - 5, minute)), G = s >= here ? here : last, stir = ease(2, 7, s - G) * (1 - ease(9, 42, s - G));
  const TICK = 1; // the clouds move on once a second, by half a pixel
  return { s, sway, swing: AMOUNT.swing, blow: blowOf(slot), wind: windAt(s), puff, light, motes: beam * (1 - .7 * light), stir, since: s - G, sky: (blown(Math.floor(s / TICK) * TICK) - SKY_FROM) / 60 * 8, every: puff ? 32 : sway || light || beam ? 76 : Math.max(40, (TICK - s % TICK) * 1000) };
}
