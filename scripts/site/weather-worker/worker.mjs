// The weather of the Live page (ADR-0209): this Worker reads MET Norway's forecast for Hanoi, keeps one record in KV and serves it as
// https://streakboom.com/weather.json. One file, so it can be pasted into the Cloudflare editor. No key, no secret, nothing about a visitor
// is read, kept or logged by this code (Cloudflare itself processes each request). Set-up: README.md beside this file.
// Needs: a KV binding named WEATHER, a cron trigger "7,37 * * * *".
// Data from MET Norway (CC BY 4.0 / NLOD 2.0). Terms: https://api.met.no/doc/TermsOfService

const SOURCE = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=21.0285&lon=105.8542"; // at most 4 decimals (their rule)
const AGENT = "streakboom.com https://streakboom.com/"; // who asks, as their terms require: the site's public address and nothing else
const KEY = "hanoi"; // the record the page reads
const STATE = "met"; // the forecast kept between requests, and when MET may be asked again
const WAIT = "met-wait"; // the same wait, written before a request. A key of its own: KV takes one write a second to a key
const HOST = "streakboom.com";
const PATH = "/weather.json";
const CACHE_SECONDS = 600; // a visitor's browser asks again after ten minutes at the earliest
const HOUR = 3600;
const EVERY = 3 * HOUR; // after any request, whatever it answered: outside the Nordic area, no more often than every third hour (their rule)
const AFTER_REFUSAL = 6 * HOUR; // 403 or 429: slow down, longer if the server asks
const KEEP_SECONDS = 12 * HOUR; // a forecast that MET has not confirmed for this long says nothing
const STALE_SECONDS = 3 * HOUR; // a record older than this claims nothing
const SKEW = 300; // how far two clocks may differ
const HOURS = 36; // forecast hours kept

// MET Norway's symbol names (github.com/metno/weathericons, read 2026-12-26), their two spellings with "lights" included
const SYMBOLS = new Set(["clearsky", "fair", "partlycloudy", "cloudy", "fog"]);
for (const strength of ["light", "", "heavy"]) {
  for (const kind of ["rain", "sleet", "snow"]) {
    for (const shower of ["", "showers"]) {
      for (const thunder of ["", "andthunder"]) {
        const s = strength === "light" && kind !== "rain" && shower && thunder ? "lights" : strength;
        SYMBOLS.add(s + kind + shower + thunder);
      }
    }
  }
}

const within = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const seconds = (date) => Math.floor(Date.parse(date) / 1000); // NaN when it is no date

/** MET's answer as the hours it says something about, or null when it is not the expected shape or in other units. */
function parse(body) {
  const units = body?.properties?.meta?.units, series = body?.properties?.timeseries;
  if (!units || !Array.isArray(series) || units.cloud_area_fraction !== "%" || units.precipitation_amount !== "mm" || units.wind_speed !== "m/s") return null;
  const hours = [];
  for (const entry of series) {
    const t = seconds(entry?.time), now = entry?.data?.instant?.details, next = entry?.data?.next_1_hours;
    const code = next?.summary?.symbol_code, mm = next?.details?.precipitation_amount; // later hours have no next hour: normal
    const symbol = typeof code === "string" ? code.split("_")[0] : null; // anything else costs that hour and no other
    if (!Number.isFinite(t) || !now || !SYMBOLS.has(symbol) || !within(mm, 0, 500) || !within(now.cloud_area_fraction, 0, 100) || !within(now.wind_speed, 0, 120)) continue;
    hours.push({ t, symbol, mm, cloud: now.cloud_area_fraction, wind: now.wind_speed }); // wind: the 10-minute mean; no gust and no direction is read
    if (hours.length === HOURS) break;
  }
  return hours.length ? hours : null;
}

/** The entry of the hour we are in, or null when the forecast has none for it. */
const present = (hours, now) => hours.findLast((h) => h.t <= now + SKEW && now - h.t < HOUR + SKEW) ?? null;

/** The sky one hour's forecast says. `mm` is the amount of that hour. Snow claims nothing: it does not snow in Hanoi. */
function skyOf({ symbol, cloud, mm }) {
  const wet = symbol.includes("rain") || symbol.includes("sleet");
  if (mm >= 1 || (wet && !symbol.startsWith("light"))) return "rain";
  if (wet || mm >= 0.2) return "drizzle";
  return cloud >= 70 ? "cloudy" : "clear";
}

/** How hard it rains, in three steps beside 0 for dry: 1 is what `skyOf` calls drizzle, 2 and 3 are what it calls rain. */
function stepOf({ symbol, mm }, sky) {
  if (sky === "drizzle") return 1;
  if (sky !== "rain") return 0;
  return mm >= 4 || symbol.startsWith("heavy") ? 3 : 2;
}

/**
 * The record of a new hour: the sky is that hour's, as MET says it. `last` matters only for the wind, which starts at a higher number than
 * it stops at.
 */
function next(last, reading) {
  const windy = last?.wind === true && within(reading.t - last.t, 0, STALE_SECONDS);
  const wind = reading.wind >= (windy ? 6 : 8);
  // thunder is not drawn: it only shows as the heaviest rain, so that is all the record says of it
  const thunder = reading.symbol.includes("thunder") && !reading.symbol.includes("snow");
  const sky = thunder ? "rain" : skyOf(reading);
  // further fields (ADR-0214): added beside the three, which a page of before goes on reading as it did
  return {
    t: reading.t, sky, wind,
    cloud: Math.round(reading.cloud), speed: Math.round(reading.wind * 10) / 10,
    fog: reading.symbol === "fog", rain: thunder ? 3 : stepOf(reading, sky),
  };
}

/** The earliest moment MET may be asked again after a request: three hours at least, later when the answer says so. */
function askAgain(answer, now) {
  const expires = seconds(answer?.headers.get("expires") ?? "");
  const retry = answer?.headers.get("retry-after") ?? ""; // seconds, or a date
  const wait = /^\d+$/.test(retry) ? now + Number(retry) : seconds(retry);
  const refused = [403, 429].includes(answer?.status) ? now + AFTER_REFUSAL : 0;
  return Math.max(now + EVERY, refused, Number.isFinite(expires) ? expires : 0, Number.isFinite(wait) ? wait : 0);
}

/** Ask MET once. Returns the state that follows `state`; `problem` says why it is not a fresh confirmation. */
async function refresh(state, ask, now) {
  let answer;
  const failed = (problem) => ({ state: { ...state, after: askAgain(answer, now) }, problem });
  try {
    const headers = { accept: "application/json", "user-agent": AGENT, ...(state.modified && state.hours && { "if-modified-since": state.modified }) };
    answer = await ask(SOURCE, { headers, signal: AbortSignal.timeout(10_000) });
  } catch (error) {
    return failed(`MET could not be asked: ${error.message}`);
  }
  if (![200, 203, 304].includes(answer.status)) return failed(`MET answered ${answer.status}`);
  const after = askAgain(answer, now);
  if (answer.status === 304) return state.hours ? { state: { ...state, after, confirmed: now } } : failed("MET answered 304 and nothing is kept");
  const hours = parse(await answer.json().catch(() => null));
  if (!hours) return failed("MET's answer was not the expected shape");
  // 203: this version of their product is deprecated or in beta. It still works; the mark is kept where it can be seen (KV, key "met")
  const deprecated = answer.status === 203;
  return { state: { after, confirmed: now, modified: answer.headers.get("last-modified"), hours, ...(deprecated && { deprecated }) } };
}

/**
 * One run. All three keys are read before anything is written or asked: a read that fails stops the run there (that is not the same as
 * nothing stored). MET is asked only when allowed (the latest of the waits found), and the three-hour wait is written down before the
 * request, so that a run that dies after it cannot ask again. No key is written twice in a run. A reading that is not later than the
 * stored one changes nothing. A failed request throws at the end; until the kept forecast is too old, the record still follows it.
 */
async function update(env, ask, now) {
  const [kept, waiting, last] = await Promise.all([STATE, WAIT, KEY].map((key) => env.WEATHER.get(key, "json")));
  let state = kept ?? {};
  let problem;
  if (!(Math.max(state.after ?? 0, waiting?.after ?? 0) > now)) {
    await env.WEATHER.put(WAIT, JSON.stringify({ after: now + EVERY }));
    ({ state, problem } = await refresh(state, ask, now));
    await env.WEATHER.put(STATE, JSON.stringify(state));
  }
  const reading = state.hours && within(now - state.confirmed, 0, KEEP_SECONDS) ? present(state.hours, now) : null;
  if (reading && (!last || !(reading.t <= last.t))) await env.WEATHER.put(KEY, JSON.stringify(next(last, reading)));
  if (problem) throw new Error(problem);
}

const plain = (status, headers = {}) => new Response(null, { status, headers: { "cache-control": "public, max-age=60", ...headers } });

/** GET https://streakboom.com/weather.json and nothing else. Without the binding or without a record it is a plain 404. */
async function serve(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== HOST || url.pathname !== PATH) return plain(404);
  if (request.method !== "GET") return plain(405, { allow: "GET" });
  let record = null;
  try {
    record = await env.WEATHER.get(KEY);
  } catch {
    // no binding, or the day's reads are used up: no news
  }
  if (!record) return plain(404);
  return new Response(record, {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${CACHE_SECONDS}`, "x-content-type-options": "nosniff" },
  });
}

// One export only: the editor and the runtime take the other names of a module for handlers. `logic` is for the tests.
export default {
  async scheduled(controller, env) {
    await update(env, fetch, Math.floor(Date.now() / 1000));
  },
  fetch: serve,
  logic: { SOURCE, AGENT, SYMBOLS, parse, present, skyOf, next, update },
};
