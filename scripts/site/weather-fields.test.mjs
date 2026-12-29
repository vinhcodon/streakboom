// Live phase 2 (ADR-0214): the further fields of /weather.json. Added only: a page of before reads the record as it did, and a page of after
// reads a record of before as it did. The samples are built in the shape MET Norway documents for `compact`; none is a saved answer of theirs.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./weather-worker/worker.mjs";
import { claim } from "../../site/live-weather.js";
import { weatherProblems } from "./livecheck.mjs";

const { parse, next } = worker.logic;
const T = 1798272000, at = (T + 420) * 1000;
const hour = ({ symbol = "partlycloudy_day", mm = 0, cloud = 43.8, wind = 3.94, from = 118.6 } = {}) => ({
  time: new Date(T * 1000).toISOString(),
  data: {
    instant: { details: { cloud_area_fraction: cloud, wind_speed: wind, ...(from !== null && { wind_from_direction: from }) } },
    next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: mm } },
  },
});
const record = (sample, last) => next(last, parse({ properties: { meta: { units: { cloud_area_fraction: "%", precipitation_amount: "mm", wind_speed: "m/s" } }, timeseries: [hour(sample)] } })[0]);
const headers = new Headers();

test("the record carries cloud share, wind speed, fog and the rain in three steps", () => {
  assert.deepEqual(record({}), { t: T, sky: "clear", wind: false, cloud: 44, speed: 3.9, fog: false, rain: 0 });
  assert.deepEqual(record({ symbol: "fog", cloud: 100 }), { t: T, sky: "cloudy", wind: false, cloud: 100, speed: 3.9, fog: true, rain: 0 });
});

test("the three steps of rain agree with drizzle and rain", () => {
  for (const [sample, sky, rain] of [
    [{}, "clear", 0], [{ mm: 0.1 }, "clear", 0], [{ symbol: "lightrain" }, "drizzle", 1], [{ mm: 0.2 }, "drizzle", 1], [{ symbol: "lightrain", mm: 1 }, "rain", 2],
    [{ symbol: "rain" }, "rain", 2], [{ symbol: "rain", mm: 3.9 }, "rain", 2], [{ symbol: "rain", mm: 4 }, "rain", 3], [{ symbol: "heavyrain" }, "rain", 3], [{ symbol: "snow", mm: 0 }, "clear", 0],
  ]) assert.deepEqual([record(sample).sky, record(sample).rain], [sky, rain], JSON.stringify(sample));
});

test("the direction of the wind is not passed on: nothing draws it", () => {
  assert.ok(!("from" in record({ from: 118.6 })));
});

test("the page takes the further fields when they are there and sound, and each one alone may be missing", () => {
  const full = record({ symbol: "lightrain", mm: 0.4 });
  assert.deepEqual(claim(full, at), { sky: "drizzle", wind: false, cloud: 44, speed: 3.9, fog: false, rain: 1 });
  assert.deepEqual(claim({ t: T, sky: "rain", wind: true }, at), { sky: "rain", wind: true }); // a record of before
  for (const [key, bad] of [["cloud", 101], ["cloud", "44"], ["speed", -1], ["fog", 1], ["rain", 4], ["rain", 1.5]]) {
    const out = claim({ ...full, [key]: bad }, at);
    assert.equal(out.sky, "drizzle");
    assert.ok(!(key in out), `${key} ${bad}`);
  }
  assert.equal(claim(full, at + 4 * 3600_000), null);
});

test("thunder is the heaviest rain and nothing else; the record has no word for it", () => {
  for (const symbol of ["lightrainandthunder", "heavyrainshowersandthunder_night", "lightssleetshowersandthunder_day"]) {
    const r = record({ symbol });
    assert.deepEqual([r.sky, r.rain, "thunder" in r], ["rain", 3, false], symbol);
  }
  assert.equal(record({ symbol: "snowandthunder" }).rain, 0);
});

test("the live check knows the further fields and still refuses any other", () => {
  assert.deepEqual(weatherProblems(JSON.stringify(record({})), headers), []);
  assert.equal(weatherProblems(JSON.stringify({ ...record({}), ip: "1.2.3.4" }), headers).length, 1);
});

// Codex's review of phase 2
const units = { cloud_area_fraction: "%", precipitation_amount: "mm", wind_speed: "m/s" };
const forecast = (timeseries) => ({ properties: { meta: { units }, timeseries } });

test("an hour whose symbol is not text, or that has no next hour, is left out alone", () => {
  const bad = (symbol_code) => { const h = hour(); h.data.next_1_hours.summary.symbol_code = symbol_code; return h; };
  const noNext = hour();
  delete noNext.data.next_1_hours; // as MET's later hours are
  const hours = parse(forecast([bad(7), bad({}), bad([]), bad(true), bad(null), noNext, hour({ symbol: "rain" }), null]));
  assert.deepEqual(hours.map((h) => h.symbol), ["rain"]);
  assert.equal(parse(forecast([bad(7), noNext])), null);
});

test("an empty forecast, or one with no usable hour, is a failed request: the wait is kept and no record is written", async () => {
  for (const series of [[], [{ time: "x" }]]) {
    const store = new Map();
    const env = { WEATHER: { get: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null), put: async (k, v) => store.set(k, v) } };
    const ask = async () => ({ status: 200, json: async () => forecast(series), headers: new Headers() });
    await assert.rejects(worker.logic.update(env, ask, T + 420), /not the expected shape/);
    assert.ok(!store.has("hanoi"));
    assert.ok(JSON.parse(store.get("met")).after > T + 420);
  }
});

test("a step of rain that does not agree with the sky is not taken: the sky's own strength is painted", () => {
  const base = { t: T, wind: false };
  for (const [sky, rain, kept] of [["drizzle", 1, true], ["rain", 2, true], ["rain", 3, true], ["clear", 0, true], ["cloudy", 0, true],
    ["drizzle", 3, false], ["drizzle", 0, false], ["rain", 1, false], ["rain", 0, false], ["clear", 2, false], ["cloudy", 1, false]]) {
    const out = claim({ ...base, sky, rain }, at);
    assert.equal(out.sky, sky);
    assert.equal("rain" in out, kept, `${sky} ${rain}`);
  }
});
