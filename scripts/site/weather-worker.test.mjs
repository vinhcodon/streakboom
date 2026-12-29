// The weather Worker of the Live page: what a forecast means, that the sky does not flicker, that MET Norway's rules are kept, that a bad
// answer or a failed read changes nothing, and that the Worker serves one address only.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./weather-worker/worker.mjs";
import { claim } from "../../site/live-weather.js";
import { loadWeather } from "./weather.mjs";
import { weatherProblems } from "./livecheck.mjs";

const { SOURCE, AGENT, SYMBOLS, parse, present, skyOf, next, update } = worker.logic;
const NOW = 1798272000 + 420; // seven minutes past an hour
const HOUR0 = 1798272000;
const iso = (t) => new Date(t * 1000).toISOString();
const entry = (t, { symbol = "clearsky_day", mm = 0, cloud = 14, wind = 3.9 } = {}) => ({
  time: iso(t),
  data: { instant: { details: { cloud_area_fraction: cloud, wind_speed: wind } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: mm } } },
});
const body = (hours = [{}], units = {}) => ({
  properties: { meta: { units: { cloud_area_fraction: "%", precipitation_amount: "mm", wind_speed: "m/s", ...units } }, timeseries: hours.map((h, i) => entry(HOUR0 + i * 3600, h)) },
});
const reply = (status, json, headers = {}) => ({ status, json: async () => json, headers: new Headers(headers) });
const met = (...replies) => {
  const asked = [];
  const ask = async (url, options) => {
    asked.push({ url, headers: options.headers });
    const r = replies[Math.min(asked.length, replies.length) - 1];
    if (r instanceof Error) throw r;
    return r;
  };
  return Object.assign(ask, { asked });
};
const kv = (start = {}) => {
  const store = new Map(Object.entries(start).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  const writes = [];
  return { store, writes, get: async (k, type) => (store.has(k) ? (type === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null), put: async (k, v) => { writes.push(k); store.set(k, v); } };
};
const record = (env) => JSON.parse(env.WEATHER.store.get("hanoi") ?? "null");
const core = ({ t, sky, wind }) => ({ t, sky, wind });
const state = (env) => JSON.parse(env.WEATHER.store.get("met") ?? "null");

test("the request keeps MET Norway's rules: four decimals, who asks, nothing else", async () => {
  assert.match(SOURCE, /^https:\/\/api\.met\.no\/weatherapi\/locationforecast\/2\.0\/compact\?lat=-?\d+\.\d{1,4}&lon=-?\d+\.\d{1,4}$/);
  assert.equal(AGENT, "streakboom.com https://streakboom.com/");
  const ask = met(reply(200, body()));
  await update({ WEATHER: kv() }, ask, NOW);
  assert.deepEqual(ask.asked, [{ url: SOURCE, headers: { accept: "application/json", "user-agent": AGENT } }]);
});

test("symbols, amounts and cloud make the few states of the picture", () => {
  for (const [h, sky] of [
    [{}, "clear"], [{ cloud: 70 }, "cloudy"], [{ symbol: "fog", cloud: 100 }, "cloudy"], [{ symbol: "lightrain" }, "drizzle"], [{ symbol: "lightrainshowers_night" }, "drizzle"],
    [{ mm: 0.2 }, "drizzle"], [{ mm: 0.1 }, "clear"], [{ symbol: "rain" }, "rain"], [{ symbol: "heavyrainandthunder" }, "rain"], [{ symbol: "lightrain", mm: 1 }, "rain"],
    [{ symbol: "lightssleetshowersandthunder_day" }, "drizzle"], [{ symbol: "snow" }, "clear"],
  ]) assert.equal(skyOf(parse(body([h]))[0]), sky, JSON.stringify(h));
  assert.equal(SYMBOLS.size, 41);
});

test("an unknown symbol, a missing or odd value or another unit is no reading; no gust is read", () => {
  for (const bad of [null, {}, { properties: {} }, body([{}], { wind_speed: "km/h" }), body([{}], { precipitation_amount: "cm" }), body([{ symbol: "hail" }]),
    body([{ cloud: 101 }]), body([{ mm: -1 }]), body([{ wind: null }])]) assert.equal(parse(bad), null, JSON.stringify(bad));
  const noRainHour = body();
  delete noRainHour.properties.timeseries[0].data.next_1_hours;
  assert.equal(parse(noRainHour), null);
  assert.deepEqual(Object.keys(parse(body())[0]), ["t", "symbol", "mm", "cloud", "wind"]);
});

test("the entry is the present hour's, with a small allowance for clocks", () => {
  const hours = parse(body([{}, {}, {}]));
  assert.equal(present(hours, HOUR0 + 3599 - 300).t, HOUR0);
  assert.equal(present(hours, HOUR0 + 2 * 3600 + 60).t, HOUR0 + 2 * 3600);
  assert.equal(present(hours, HOUR0 - 300).t, HOUR0); // just inside
  assert.equal(present(hours, HOUR0 - 301), null); // just outside
  assert.equal(present(hours, HOUR0 + 3 * 3600 + 300), null); // past the last hour
});

test("the sky is that of the hour; the wind starts at a higher speed than it stops at", () => {
  const run = (list) => list.reduce((done, h, i) => [...done, next(done.at(-1), { ...parse(body([h]))[0], t: HOUR0 + i * 3600 })], []);
  const rain = { symbol: "rain" }, dry = {};
  assert.deepEqual(run([dry, rain, dry, rain, dry]).map((r) => r.sky), ["clear", "rain", "clear", "rain", "clear"]);
  assert.deepEqual(run([7, 8, 7, 5.9, 7].map((wind) => ({ wind }))).map((r) => r.wind), [false, true, true, false, false]);
  assert.equal(next({ t: HOUR0 - 4 * 3600, sky: "rain", wind: true }, parse(body([{ wind: 7 }]))[0]).wind, false); // too old to carry on
  assert.deepEqual(Object.keys(next(null, parse(body())[0])).slice(0, 3), ["t", "sky", "wind"]); // the further fields come after (weather-fields.test.mjs)
});

test("a reading that is not later than the stored one changes nothing", async () => {
  const env = { WEATHER: kv({ hanoi: { t: HOUR0 - 3600, sky: "rain", wind: false } }) };
  const ask = met(reply(200, body([{}, {}])));
  await update(env, ask, NOW);
  assert.deepEqual(core(record(env)), { t: HOUR0, sky: "clear", wind: false });
  env.WEATHER.writes.length = 0;
  await update(env, ask, NOW + 1800); // the same hour again: nothing is written
  assert.deepEqual(env.WEATHER.writes, []);
  await update(env, ask, NOW + 3600); // a later, distinct one
  assert.deepEqual(core(record(env)), { t: HOUR0 + 3600, sky: "clear", wind: false });
  env.WEATHER.writes.length = 0;
  await update(env, ask, NOW); // going backwards
  assert.deepEqual(env.WEATHER.writes, []);
  assert.equal(ask.asked.length, 1);
});

test("a KV read that fails writes and asks nothing; no record yet is not a failure", async () => {
  for (const broken of ["met", "met-wait", "hanoi"]) {
    const good = kv({ met: { after: NOW - 60, confirmed: NOW - 3600, hours: parse(body()) }, hanoi: { t: HOUR0 - 3600, sky: "rain", wind: false } });
    const env = { WEATHER: { ...good, get: async (k, type) => { if (k === broken) throw new Error("KV"); return good.get(k, type); } } };
    const ask = met(reply(200, body()));
    await assert.rejects(update(env, ask, NOW));
    assert.deepEqual(good.writes, []);
    assert.equal(ask.asked.length, 0);
  }
  const env = { WEATHER: kv() };
  await update(env, met(reply(200, body([{ symbol: "heavyrain", mm: 4 }]))), NOW);
  assert.deepEqual(core(record(env)), { t: HOUR0, sky: "rain", wind: false });
});

test("MET is asked again only after Expires and never sooner than three hours; 304 keeps what is kept", async () => {
  const later = new Date((NOW + 8 * 3600) * 1000).toUTCString(), modified = "Sat, 26 Dec 2026 08:05:44 GMT";
  const env = { WEATHER: kv() };
  const ask = met(reply(200, body(Array(12).fill({})), { expires: new Date((NOW + 60) * 1000).toUTCString(), "last-modified": modified }), reply(304, null, { expires: later }));
  await update(env, ask, NOW);
  assert.equal(state(env).after, NOW + 3 * 3600);
  await update(env, ask, NOW + 3 * 3600 - 1);
  assert.equal(ask.asked.length, 1);
  await update(env, ask, NOW + 3 * 3600);
  assert.equal(ask.asked[1].headers["if-modified-since"], modified);
  assert.equal(state(env).after, NOW + 8 * 3600);
  assert.equal(state(env).hours.length, 12);
  assert.equal(record(env).t, HOUR0 + 3 * 3600);
});

test("after every request nothing is asked for three hours, longer when the answer says so", async () => {
  const hour = 3600, date = (t) => new Date(t * 1000).toUTCString();
  for (const [name, bad, wait] of [
    ["500", reply(500), 3], ["no network", new Error("no network"), 3], ["bad body", reply(200, { error: true }), 3], ["304 with nothing kept", reply(304), 3],
    ["403", reply(403), 6], ["429", reply(429), 6], ["429, asked to wait longer", reply(429, null, { "retry-after": String(9 * hour) }), 9],
    ["503 with a date", reply(503, null, { "retry-after": date(NOW + 5 * hour) }), 5], ["500 with a later Expires", reply(500, null, { expires: date(NOW + 7 * hour) }), 7],
    ["500 with an earlier Expires", reply(500, null, { expires: date(NOW + hour) }), 3],
  ]) {
    const env = { WEATHER: kv() }, ask = met(bad, reply(200, body(Array(30).fill({}))));
    await assert.rejects(update(env, ask, NOW), name);
    await update(env, ask, NOW + hour);
    await update(env, ask, NOW + wait * hour - 1);
    assert.equal(ask.asked.length, 1, name);
    await update(env, ask, NOW + wait * hour);
    assert.equal(ask.asked.length, 2, name);
  }
});

test("the wait is written down before the request", async () => {
  const env = { WEATHER: kv() };
  let during;
  await update(env, async () => { during = JSON.parse(env.WEATHER.store.get("met-wait")); return reply(200, body()); }, NOW);
  assert.deepEqual(during, { after: NOW + 3 * 3600 });
  const full = { WEATHER: { ...kv(), put: async () => { throw new Error("the day's writes are used up"); } } }, ask = met(reply(200, body()));
  await assert.rejects(update(full, ask, NOW));
  assert.equal(ask.asked.length, 0);
});

test("an answer in less than a second: no key is written twice, as KV would refuse it", async () => {
  // KV takes one write a second to a key; here a whole run is within that second
  const strict = (start) => {
    const inner = kv(start), written = new Set();
    return { ...inner, put: async (k, v) => { if (written.has(k)) throw new Error("429 Too Many Requests"); written.add(k); return inner.put(k, v); }, second: () => written.clear() };
  };
  const modified = "Sat, 26 Dec 2026 08:05:44 GMT";
  for (const [name, answer, fails] of [
    ["200", reply(200, body()), false], ["304", reply(304), false],
    ["429", reply(429, null, { "retry-after": String(9 * 3600) }), true], ["no network", new Error("no network"), true],
  ]) {
    const env = { WEATHER: strict(name === "304" ? { met: { after: NOW - 60, confirmed: NOW - 3600, modified, hours: parse(body()) } } : {}) };
    const run = update(env, met(answer), NOW);
    if (fails) await assert.rejects(run, /MET/, name); else await run;
    assert.deepEqual(env.WEATHER.writes.slice(0, 2), ["met-wait", "met"], name);
    assert.equal(state(env).after, NOW + (name === "429" ? 9 : 3) * 3600, name);
    if (!fails) assert.equal(record(env).t, HOUR0, name);
  }
  // the forecast could not be kept at all: the wait written first still holds
  const env = { WEATHER: kv({ "met-wait": { after: NOW + 3600 } }) }, ask = met(reply(200, body()));
  await update(env, ask, NOW);
  assert.equal(ask.asked.length, 0);
});

test("a failed or odd answer waits before asking again, and the kept forecast is used for twelve hours at most", async () => {
  const hours = Array(30).fill({ symbol: "rain" });
  for (const [bad, pause] of [[reply(500), 3 * 3600], [reply(429), 6 * 3600], [reply(403), 6 * 3600], [reply(200, { error: true }), 3 * 3600], [new Error("no network"), 3 * 3600]]) {
    const env = { WEATHER: kv() };
    await update(env, met(reply(200, body(hours))), NOW);
    const at = NOW + 3 * 3600;
    await assert.rejects(update(env, met(bad), at));
    assert.equal(state(env).after, at + pause);
    assert.equal(record(env).t, HOUR0 + 3 * 3600);
  }
  const env = { WEATHER: kv() };
  await update(env, met(reply(200, body(hours))), NOW);
  await assert.rejects(update(env, met(reply(500)), NOW + 12 * 3600));
  assert.equal(record(env).t, HOUR0 + 12 * 3600);
  await update(env, met(reply(500)), NOW + 13 * 3600); // too soon to ask again; the forecast is now too old to use
  assert.equal(record(env).t, HOUR0 + 12 * 3600);
});

test("status 203 is used and marked", async () => {
  const env = { WEATHER: kv() };
  await update(env, met(reply(203, body())), NOW);
  assert.equal(state(env).deprecated, true);
  assert.equal(record(env).sky, "clear");
});

test("it serves GET on the one address, cached, and nothing else of the site", async () => {
  const env = { WEATHER: kv({ hanoi: '{"t":1,"sky":"clear","wind":false}' }) };
  const ask = (url, method = "GET") => worker.fetch(new Request(url, { method }), env);
  const ok = await ask("https://streakboom.com/weather.json");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "public, max-age=600");
  assert.equal(ok.headers.get("set-cookie"), null);
  assert.equal(await ok.text(), '{"t":1,"sky":"clear","wind":false}');
  assert.equal((await ask("https://streakboom.com/weather.json", "POST")).status, 405);
  assert.equal((await ask("https://streakboom.com/vi/live/")).status, 404);
  assert.equal((await ask("https://other.example/weather.json")).status, 404);
  for (const WEATHER of [kv(), undefined, { get: async () => { throw new Error("the day's reads are used up"); } }]) {
    env.WEATHER = WEATHER;
    assert.equal((await ask("https://streakboom.com/weather.json")).status, 404);
  }
});

test("the page claims nothing when the record is missing, odd, older than three hours or ahead of the clock", () => {
  const at = NOW * 1000, good = { sky: "drizzle", wind: true };
  assert.deepEqual(claim({ t: NOW - 3 * 3600, ...good }, at), good);
  assert.deepEqual(claim({ t: NOW + 300, ...good }, at), good);
  for (const bad of [null, {}, { t: NOW - 3 * 3600 - 1, ...good }, { t: NOW + 301, ...good }, { t: NOW, sky: "snow", wind: false }, { ...good },
    { t: NOW, sky: "rain" }, { t: NOW, sky: "rain", wind: "true" }]) assert.equal(claim(bad, at), null, JSON.stringify(bad));
});

test("the switch is one line of the catalog, and the live check accepts only the plain record", async () => {
  assert.equal(typeof loadWeather().on, "boolean");
  assert.equal(loadWeather().address, "/weather.json");
  const headers = { get: () => null };
  assert.deepEqual(weatherProblems('{"t":1,"sky":"rain","wind":false}', headers), []);
  assert.equal(weatherProblems('{"t":1,"sky":"rain","wind":false,"easing":true}', headers).length, 1);
  assert.equal(weatherProblems('{"t":1,"sky":"rain","wind":false,"ip":"x"}', headers).length, 1);
  assert.equal(weatherProblems("<html>", headers).length, 1);
  assert.equal(weatherProblems('{"t":1,"sky":"clear","wind":false}', { get: (n) => (n === "set-cookie" ? "a=1" : null) }).length, 1);
});
