// What the Live page may claim about Hanoi's weather (ADR-0209), read from our own /weather.json. In the build only while
// scripts/site/catalog/weather.json says on.

const SKIES = ["clear", "cloudy", "drizzle", "rain"];

const MAX_AGE = 3 * 3600; // a record older than this claims nothing
const SKEW = 300; // how far the two clocks may differ

const within = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi;
// the further fields (ADR-0214), each taken alone when it is sound: a record of before has none of them
const FURTHER = {
  cloud: (v) => within(v, 0, 100), // per cent of the sky
  speed: (v) => within(v, 0, 120), // wind, m/s
  fog: (v) => typeof v === "boolean",
  rain: (v) => [0, 1, 2, 3].includes(v),
};

/** The record of /weather.json as the page may use it, or null (the plain day): missing, odd, too old or ahead of the clock. */
export function claim(record, nowMs) {
  if (!record || !SKIES.includes(record.sky) || typeof record.t !== "number" || typeof record.wind !== "boolean") return null;
  const age = nowMs / 1000 - record.t;
  if (!(age >= -SKEW && age <= MAX_AGE)) return null;
  const may = { sky: record.sky, wind: record.wind };
  for (const [key, sound] of Object.entries(FURTHER)) if (sound(record[key])) may[key] = record[key];
  // a step of rain must be one the sky allows (drizzle 1, rain 2 or 3, dry 0): else it is dropped and the sky alone says how hard
  if (may.rain !== undefined && !({ drizzle: [1], rain: [2, 3] }[may.sky] ?? [0]).includes(may.rain)) delete may.rain;
  return may;
}

/**
 * Asks our own address now, every half hour while the page is shown, and on return to it; tells `apply` what may be claimed (or null), and
 * null again when what was claimed grows too old while the page stays open. A missing file, an error, a redirect or no answer within two
 * seconds is the plain day. Same origin only; no cookie and no referrer go with the request.
 */
export function watch(address, apply, signal) {
  if (signal?.aborted) return Promise.resolve(); // the running picture is gone: no asking, no timer
  let asked = 0, expiry = 0;
  async function look() {
    if (document.hidden || Date.now() - asked < 25 * 60_000) return;
    asked = Date.now();
    let record = null;
    // given up after two seconds, and at once when whoever asked is gone
    const question = new AbortController(), giveUp = () => question.abort();
    const patience = setTimeout(giveUp, 2000);
    signal?.addEventListener("abort", giveUp);
    // the page's head may have asked already (pages.mjs): that one answer is read, once
    const early = globalThis.liveSky;
    globalThis.liveSky = null;
    try {
      if (early) record = await Promise.race([early, new Promise((ok) => question.signal.addEventListener("abort", () => ok(null)))]);
      else {
        const answer = await fetch(address, { mode: "same-origin", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: question.signal });
        if (answer.ok) record = await answer.json();
      }
    } catch {
      // no news: the plain day
    } finally {
      clearTimeout(patience);
      signal?.removeEventListener("abort", giveUp);
    }
    if (signal?.aborted) return;
    const now = claim(record, Date.now());
    clearTimeout(expiry);
    if (now) expiry = setTimeout(() => apply(null), Math.max(0, (record.t + MAX_AGE) * 1000 - Date.now()));
    apply(now);
  }
  document.addEventListener("visibilitychange", look, { signal });
  const every = setInterval(look, 30 * 60_000);
  signal?.addEventListener("abort", () => { clearInterval(every); clearTimeout(expiry); apply = () => {}; });
  return look();
}
