// The clock of the Live page (ADR-0209, proposed). Pure: no DOM, no clock of its own. Everything comes from the moment (UTC milliseconds)
// read in the room's time (UTC+7), so it is the same for everyone in any time zone. This file alone says when Peak sleeps and when a gust
// comes; live.js passes that to the painter.

export const ROOM_OFFSET_MS = 7 * 3600 * 1000;
export const DAY_S = 86400;

/** The number of the room's day and the second within it for a moment in UTC milliseconds. */
export function roomTime(ms) {
  const local = (ms + ROOM_OFFSET_MS) / 1000;
  const day = Math.floor(local / DAY_S);
  return { day, second: local - day * DAY_S };
}

/** Minutes from the room's midnight: the afternoon nap, and the night, which ends this long before sunrise (Vinh, 2026-12-26). */
export const NAP = [12 * 60 + 45, 14 * 60 + 15];
export const NIGHT_FROM = 22 * 60 + 30;
export const UP_BEFORE_SUNRISE = 40;

/** How Peak is at a moment: asleep or sitting up, and whether the sleep is the afternoon's. */
export function poseAt(ms) {
  const minute = roomTime(ms).second / 60;
  const nap = minute >= NAP[0] && minute < NAP[1];
  return { sleeping: nap || minute >= NIGHT_FROM || minute < sunTimes(ms).rise - UP_BEFORE_SUNRISE, nap };
}

/**
 * The gusts, the same for everyone and with a rhythm of their own: in every slot of `every` seconds one gust of `length` seconds, at a moment
 * of the slot fixed by the date (within its first `jitter` seconds, so two gusts are `every` ± `jitter` apart). At night every other slot has none.
 */
export const GUST = { every: 150, length: 16.4, jitter: 30 };

function random(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deep enough in the night for half as many gusts: from an hour after sunset to half an hour before sunrise. `s`: seconds of the room's count. */
export function nightAt(s) {
  const ms = s * 1000 - ROOM_OFFSET_MS, minute = roomTime(ms).second / 60, sun = sunTimes(ms);
  return minute > sun.set + 60 || minute < sun.rise - 30;
}

/** The second (in the room's count) at which the gust of a slot begins; null where the slot has none. */
export function gustOf(slot) {
  if (slot % 2 && nightAt(slot * GUST.every)) return null;
  const draw = random(Math.imul(slot, 2246822519) ^ 0x5bd1e995);
  draw(); // the gust times come from the second number of a slot's generator
  return slot * GUST.every + Math.floor(draw() * GUST.jitter);
}

/** `gust`: how far through the running gust (0..1, 0 when none). `left`: milliseconds until that changes. */
export function gustAt(ms) {
  const { day, second } = roomTime(ms), now = day * DAY_S + second, slot = Math.floor(now / GUST.every);
  const start = gustOf(slot) ?? -1, end = start < 0 ? -1 : start + GUST.length;
  if (now >= start && now < end) return { gust: (now - start) / GUST.length, left: (end - now) * 1000 };
  return { gust: 0, left: ((now < start ? start : (slot + 1) * GUST.every) - now) * 1000 };
}

/** Sunrise and sunset in Hanoi on the room's day of a moment, as minutes from midnight there (the NOAA approximation, no request). */
export function sunTimes(ms) {
  const { day } = roomTime(ms), n = day - Math.floor(Date.UTC(new Date(day * DAY_S * 1000).getUTCFullYear(), 0, 1) / (DAY_S * 1000));
  const g = (2 * Math.PI * n) / 365, RAD = Math.PI / 180, lat = 21.03 * RAD;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const half = Math.acos(Math.cos(90.833 * RAD) / (Math.cos(lat) * Math.cos(dec)) - Math.tan(lat) * Math.tan(dec)) / RAD;
  const noon = 720 - 4 * 105.85 - eq + ROOM_OFFSET_MS / 60000;
  return { rise: noon - 4 * half, set: noon + 4 * half };
}

/** Which light the room is in at a moment: "night", "day", or "low" (the sun is low, at dawn and in the late afternoon). */
export function lightAt(ms) {
  const minute = roomTime(ms).second / 60, { rise, set } = sunTimes(ms);
  if (minute < rise - 20 || minute > set + 40) return "night";
  return minute > rise + 60 && minute < set - 120 ? "day" : "low";
}
