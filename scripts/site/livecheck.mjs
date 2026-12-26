// A check of the LIVE site (ADR-0096). The build checks the files it makes; Cloudflare sits in front of streakboom.com and can add things after
// that (an analytics script, a bot-detection script, error-reporting headers, a cookie). This reads the live pages and fails when they carry anything
// the privacy page does not say: any script that is not the site's own (or the one Cloudflare Web Analytics script, only when measurement.json has a
// token), the bot-detection script, the automatic copy of the analytics script (its address has a suffix), the headers of Network Error Logging, a cookie.
//   node scripts/site/livecheck.mjs            checks the live site (the Pages workflow runs it after the deploy)
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { ORIGIN } from "./facts.mjs";
import { loadWeather } from "./weather.mjs";
import { BEACON_SRC, allowsBotScript, behindCloudflare, clarityOn, loadMeasurement, webAnalyticsManual, webAnalyticsMode } from "./counting.mjs";

// the Live pages carry the count of visits and never Microsoft Clarity (the author, ADR-0209)
const LIVE_PAGES = ["", "/vi", "/ja"].flatMap((l) => [l + "/live/", l + "/live/still/"]);
const PAGES = ["/", "/vi/", "/ja/", "/stickers/", "/vi/stickers/", "/ja/stickers/", "/privacy/", ...LIVE_PAGES];

/** What is wrong with one live page: `html` is its text, `headers` a Headers object (or anything with get()), `ctx` has `measurement`. */
export function liveProblems(path, html, headers, ctx) {
  const problems = [];
  const mode = webAnalyticsMode(ctx);
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
    const src = /\ssrc="([^"]*)"/.exec(m[1])?.[1];
    if (!src || src.startsWith("/")) continue;
    if (src.startsWith(`${BEACON_SRC}/`)) { if (mode !== "auto") problems.push(`${path}: the automatic copy of the analytics script (${src}) while measurement.json says "${mode}"; set the Cloudflare automatic setup to match`); }
    else if (src !== BEACON_SRC) problems.push(`${path}: a script from a third party: ${src}`);
    else if (mode !== "manual") problems.push(`${path}: the analytics tag of manual mode is on the page while measurement.json says "${mode}"`);
  }
  if (webAnalyticsManual(ctx) && !html.includes(`data-cf-beacon='{"token": "${ctx.measurement.webAnalyticsToken}"}'`)) problems.push(`${path}: the analytics script of measurement.json is not on the page`);
  // Microsoft Clarity (ADR-0118): its loader is on the page exactly when measurement.json says so
  const loader = /<script id="clarity-loader">/.test(html), mentions = /clarity\.ms/.test(html);
  const live = LIVE_PAGES.includes(path);
  if (live && (loader || mentions)) problems.push(`${path}: a Live page carries Microsoft Clarity`);
  if (clarityOn(ctx) && !live && !loader) problems.push(`${path}: Clarity is on in measurement.json but the loader is not on the page`);
  if (!clarityOn(ctx) && (loader || mentions)) problems.push(`${path}: the page carries Microsoft Clarity while measurement.json says it is off`);
  const bot = allowsBotScript(ctx);
  if (!bot && /\/cdn-cgi\/challenge-platform/.test(html)) problems.push(`${path}: the bot-detection script of Cloudflare (JavaScript detections); turn it off`);
  const has = (n) => (headers?.get?.(n) ? true : false);
  if (has("nel") || has("report-to")) problems.push(`${path}: the headers of Network Error Logging (nel, report-to); turn it off`);
  // a cookie of Cloudflare's bot protection (__cf_bm, cf_clearance) is covered by the privacy words when the bot script is allowed; any other cookie is not
  if (has("set-cookie")) { const name = headers.get("set-cookie").split("=")[0].trim(); if (!(bot && /^(__cf|cf_)/.test(name))) problems.push(`${path}: a cookie is set (${name})`); }
  return problems;
}

/** What is wrong with the live weather file: it holds the time, the sky and the wind, nothing else, and sets no cookie. */
export function weatherProblems(text, headers) {
  let record = null;
  try { record = JSON.parse(text); } catch {}
  const problems = [];
  if (!record || typeof record !== "object" || Object.keys(record).some((k) => !["t", "sky", "wind"].includes(k))) problems.push("/weather.json: not the record the privacy page speaks of");
  if (headers?.get?.("set-cookie")) problems.push("/weather.json: a cookie is set");
  return problems;
}

/** Reads the live pages; a page that is turned away (403, 429, 503) is reported as not checked, not as clean. */
export async function checkLive({ origin = ORIGIN, fetchFn = fetch, ctx = { measurement: loadMeasurement(), weather: loadWeather() } } = {}) {
  const problems = [], skipped = [];
  if (ctx.weather?.on) {
    const res = await fetchFn(origin + ctx.weather.address, { headers: { "User-Agent": "streakboom-site-livecheck", "Cache-Control": "no-cache" } });
    if (!res.ok) skipped.push(`${ctx.weather.address}: answered ${res.status}, not checked (the page shows the plain day)`);
    else problems.push(...weatherProblems(await res.text(), res.headers));
  }
  for (const path of PAGES) {
    const res = await fetchFn(origin + path, { headers: { "User-Agent": "streakboom-site-livecheck", "Accept": "text/html,application/xhtml+xml", "Cache-Control": "no-cache" } });
    if ([403, 429, 503].includes(res.status)) { skipped.push(`${path}: answered ${res.status} (${res.headers.get("server") || "?"}), not checked`); continue; }
    if (!res.ok) { problems.push(`${path}: answered ${res.status}`); continue; }
    // a page that did not come through Cloudflare (a resolver that still hands out the GitHub address, a cache) shows nothing of what Cloudflare adds: that is not a pass
    if (behindCloudflare(ctx) && !res.headers.get("cf-ray")) { skipped.push(`${path}: not answered through Cloudflare (server ${res.headers.get("server") || "?"}), so what Cloudflare adds cannot be seen; try another network, or curl --resolve to a Cloudflare address`); continue; }
    problems.push(...liveProblems(path, await res.text(), res.headers, ctx));
  }
  return { problems, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { problems, skipped } = await checkLive();
  for (const s of skipped) console.log(`::warning::live check: ${s}`);
  if (problems.length) {
    console.error(`The live site does not say what it does (${problems.length}):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }
  console.log(skipped.length ? `live check: nothing wrong in the pages that answered (${skipped.length} not checked)` : "live check: the live pages carry only what the privacy page says");
}
