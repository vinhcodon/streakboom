// The moon of the Live page (site/live-moon.js) against published values for Hanoi (21.03 N, 105.85 E).
// Source: US Naval Observatory, Astronomical Applications API 4.0.1 (aa.usno.navy.mil/api), read on 2026-12-27: `celnav` for altitude
// (computed altitude less parallax) and azimuth at the moment; `rstt/oneday` for the lit share and the name of the phase at 12:00 of that
// Hanoi date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { moonSky } from "../../site/live-moon.js";

// moment (UTC), altitude, azimuth, lit per cent, phase
const USNO = [
  ["2027-01-09T11:00Z", 8.9, 244.1, 2, "Waxing Crescent"],
  ["2027-02-08T11:00Z", 16.2, 255.9, 2, "Waxing Crescent"],
  ["2027-03-09T11:00Z", 11.4, 269.1, 1, "Waxing Crescent"],
  ["2027-04-15T16:00Z", 42.5, 271.8, 64, "Waxing Gibbous"],
  ["2027-05-13T15:00Z", 38.5, 267.2, 50, "First Quarter"],
  ["2027-06-14T18:00Z", 11.6, 245.3, 86, "Waxing Gibbous"],
  ["2027-07-19T22:00Z", 18.7, 241.3, 98, "Waning Gibbous"],
  ["2027-08-19T22:00Z", 37.3, 254.7, 92, "Waning Gibbous"],
  ["2027-09-18T22:00Z", 44.3, 272.2, 89, "Waning Gibbous"],
  ["2027-10-15T20:00Z", 42.9, 270.0, 99, "Waning Gibbous"],
  ["2027-11-11T18:00Z", 40.6, 267.9, 96, "Waxing Gibbous"],
  ["2027-12-30T11:00Z", 18.8, 240.8, 5, "Waxing Crescent"],
];
/** 12:00 in Hanoi of the Hanoi date of a moment. */
const noon = (ms) => Math.floor((ms + 7 * 36e5) / 864e5) * 864e5 + 5 * 36e5;

test("where the moon stands and how much of it is lit agree with the US Naval Observatory on twelve dates", () => {
  for (const [when, alt, az, lit, name] of USNO) {
    const ms = Date.parse(when), sky = moonSky(ms), day = moonSky(noon(ms));
    assert.ok(Math.abs(sky.alt - alt) < 0.5, `${when} altitude ${sky.alt} for ${alt}`);
    assert.ok(Math.abs(sky.az - az) < 0.5, `${when} azimuth ${sky.az} for ${az}`);
    assert.ok(Math.abs(day.lit * 100 - lit) <= 2, `${when} lit ${day.lit * 100} for ${lit}`);
    if (name.startsWith("Waxing")) assert.ok(day.phase > 0 && day.phase < 0.5, `${when} phase ${day.phase} is ${name}`);
    else if (name.startsWith("Waning")) assert.ok(day.phase > 0.5 && day.phase < 1, `${when} phase ${day.phase} is ${name}`);
    else assert.ok(Math.abs(day.phase - 0.25) < 0.02, `${when} phase ${day.phase} is ${name}`);
  }
});

test("the sun stands where the published rising, setting and civil twilight of 13 January 2027 put it", () => {
  // USNO rstt/oneday for Hanoi, the same reading: the upper edge at the horizon is -0.83 degree, civil twilight -6
  for (const [time, alt] of [["06:12", -6], ["06:36", -0.83], ["17:34", -0.83], ["17:58", -6]]) {
    const { sunAlt } = moonSky(Date.parse(`2027-01-13T${time}:00+07:00`));
    assert.ok(Math.abs(sunAlt - alt) < 0.3, `${time} ${sunAlt} for ${alt}`);
  }
});
