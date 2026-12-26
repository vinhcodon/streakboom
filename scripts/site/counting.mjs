// Anonymous counting of sticker copies (ADR-0092, from Q7 of ADR-0077). The switch is scripts/site/catalog/counting.json: with no endpoint nothing is
// counted, the page sends nothing and the texts say so; with an endpoint the page sends one small note per copy and the texts say that. The build
// keeps the two together (scripts/site/checks.mjs), so the page never sends before the text says so.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STRINGS } from "../../site/strings.mjs";

// the environment variable is for the tests only (they build once with counting on)
const FILE = () => process.env.STREAKBOOM_COUNTING_FILE || join(dirname(fileURLToPath(import.meta.url)), "catalog", "counting.json");
export const loadCounting = () => JSON.parse(readFileSync(FILE(), "utf8"));

// the visit count of Cloudflare Web Analytics (ADR-0096): its own switch, scripts/site/catalog/measurement.json
const MEASUREMENT = () => process.env.STREAKBOOM_MEASUREMENT_FILE || join(dirname(fileURLToPath(import.meta.url)), "catalog", "measurement.json");
export const loadMeasurement = () => JSON.parse(readFileSync(MEASUREMENT(), "utf8"));
export const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
export const WA_MODES = ["off", "auto", "manual"];
/** The mode of the visit count: off, auto (Cloudflare adds its script) or manual (the build adds the tag). */
export const webAnalyticsMode = (ctx) => ctx?.measurement?.webAnalytics || "off";
/** True when the site counts visits with Cloudflare Web Analytics, by whichever mode. */
export const webAnalyticsOn = (ctx) => webAnalyticsMode(ctx) !== "off";
/** True when the build itself puts the script tag in the pages (manual mode). */
export const webAnalyticsManual = (ctx) => webAnalyticsMode(ctx) === "manual";
/** True when the words say that visitors in the EU are not counted (auto mode and the dashboard option). */
export const excludesEu = (ctx) => webAnalyticsMode(ctx) === "auto" && ctx?.measurement?.excludeEu === true;
/** True when the privacy words and the live check accept Cloudflare's own bot-protection script (JavaScript detections). */
export const allowsBotScript = (ctx) => ctx?.measurement?.allowBotScript === true;
/** True when the site is meant to be served through Cloudflare's proxy (the default); the live check then insists that a page it reads came through it. */
export const behindCloudflare = (ctx) => ctx?.measurement?.behindCloudflare !== false;
/** What the build refuses about that switch. */
export function measurementProblems(m) {
  const problems = [];
  const mode = m?.webAnalytics;
  const t = m?.webAnalyticsToken ?? "";
  if (!WA_MODES.includes(mode)) problems.push("measurement.json: webAnalytics must be \"off\", \"auto\" or \"manual\"");
  if (typeof t !== "string") problems.push("measurement.json: the token must be a string");
  else if (mode === "manual" && !/^[0-9a-f]{32}$/.test(t)) problems.push("measurement.json: manual mode needs the 32 hex characters of a Cloudflare Web Analytics site tag");
  else if (mode !== "manual" && t) problems.push("measurement.json: a token is only for manual mode (an unused token is a mistake)");
  if (m?.allowBotScript !== undefined && typeof m.allowBotScript !== "boolean") problems.push("measurement.json: allowBotScript must be true or false");
  if (m?.behindCloudflare !== undefined && typeof m.behindCloudflare !== "boolean") problems.push("measurement.json: behindCloudflare must be true or false");
  if (m?.excludeEu !== undefined && typeof m.excludeEu !== "boolean") problems.push("measurement.json: excludeEu must be true or false");
  if (m?.excludeEu === true && mode !== "auto") problems.push("measurement.json: excludeEu is only for auto mode (it is a setting of the Cloudflare dashboard)");
  return problems;
}
/** True when Microsoft Clarity is switched on (ADR-0118): a project id in measurement.json. */
export const clarityOn = (ctx) => Boolean(ctx?.measurement?.clarity?.projectId);
/** What the build refuses about the Clarity switch. */
export function clarityProblems(m) {
  const c = m?.clarity;
  if (c === undefined) return [];
  if (typeof c !== "object" || c === null || typeof c.projectId !== "string") return ["measurement.json: clarity must be { \"projectId\": \"...\" } (empty = off)"];
  if (c.projectId && !/^[a-z0-9]{8,12}$/.test(c.projectId)) return ["measurement.json: the Clarity project id is 8 to 12 lower-case letters and digits (the last part of the address of its tag), nothing else"];
  return [];
}
/** The one script tag of the visit count in manual mode, or "" otherwise. */
export const beaconTag = (ctx) => (webAnalyticsManual(ctx) ? `<script type="module" src="${BEACON_SRC}" data-cf-beacon='{"token": "${ctx.measurement.webAnalyticsToken}"}'></script>` : "");

/**
 * The part "This website" of the privacy page, composed from what the build really does (the visit count, Clarity, the copy counter, the bot
 * script): who receives what, as a table, and the details under it (ADR-0210). `lead` and `rows` are seen at once; `more` is folded.
 */
export function siteBlock(lang, ctx) {
  const S = STRINGS[lang];
  const sep = lang === "ja" ? "" : " ";
  const clarity = clarityOn(ctx), wa = webAnalyticsOn(ctx), counted = countingOn(ctx);
  const lead = [clarity ? S.pv_web_own : S.pv_site_nocookie, allowsBotScript(ctx) && S.pv_site_bot, S.pv_web_who].filter(Boolean).join(sep);
  const [who, what, when] = S.pv_web_cf;
  // where EU visitors are not counted, the row is about the requests alone, which every visitor makes; the fold says who is counted
  const rows = [[who, wa && !excludesEu(ctx) ? what : S.pv_web_cf_plain, when], S.pv_web_gh, clarity && S.pv_web_ms, counted && S.pv_web_cnt].filter(Boolean);
  const more = [];
  if (excludesEu(ctx)) more.push([S.pv_site_wa, S.pv_site_wa_eu].join(sep));
  else if (wa) more.push(S.pv_web_wa);
  else if (!clarity) more.push(counted ? S.pv_site_pv_none : S.pv_site_none);
  more.push(S.pv_web_github);
  if (clarity) more.push(S.pv_web_clarity);
  if (counted) more.push(S.pv_web_counter);
  more.push(clarity ? S.pv_web_browser : S.pv_web_browser_plain, S.pv_web_fonts);
  return { lead, cols: S.pv_web_cols, rows, more, links: clarity ? [[S.pv_web_clarity_link, CLARITY_COOKIES_URL]] : [] };
}
/** Every text of that part, in the order of the page: the build and the tests look each one up. */
export const siteTexts = (lang, ctx) => {
  const { lead, cols, rows, more } = siteBlock(lang, ctx);
  return [lead, ...cols, ...rows.flat(), ...more];
};

/** The note of the sticker page about what is sent: the copy counter or nothing, and the visit count when it is on. */
export function stickerNote(lang, ctx) {
  const S = STRINGS[lang];
  const base = countingOn(ctx) ? S.st_privacy_on : S.st_privacy;
  const sep = lang === "ja" ? "" : " ";
  return [base, webAnalyticsOn(ctx) ? S.st_privacy_wa : "", clarityOn(ctx) ? S.st_privacy_clarity : ""].filter(Boolean).join(sep);
}

/** True when the build counts copies. */
export const countingOn = (ctx) => Boolean(ctx?.counting?.endpoint);

/** What the build refuses about the switch: an endpoint must be a plain https address of the Worker (workers.dev or streakboom.com), no query, no secret in it. */
export function countingProblems(counting) {
  const e = counting?.endpoint;
  if (e === undefined || typeof e !== "string") return ["counting.json: the endpoint must be a string (empty = off)"];
  if (!e) return [];
  let u;
  try { u = new URL(e); } catch { return ["counting.json: the endpoint is not an address"]; }
  const problems = [];
  if (u.protocol !== "https:") problems.push("counting.json: the endpoint must be https");
  if (!/(^|\.)workers\.dev$|(^|\.)streakboom\.com$/.test(u.hostname)) problems.push("counting.json: the endpoint must be on workers.dev or streakboom.com (the Worker of ADR-0092)");
  if (u.search || u.hash || u.username || u.password) problems.push("counting.json: the endpoint has a query, a fragment or a login in it (no secret goes in an address)");
  return problems;
}

/**
 * The sections of the privacy page in their order, each with what is seen at once (`p`) and what is folded (`more`); the part about this
 * website is composed from what the build does (siteBlock).
 */
export function privacySections(lang, ctx) {
  const S = STRINGS[lang];
  const out = [...S.pv_sections, { id: "website", h: S.pv_web_h, web: siteBlock(lang, ctx) }];
  // the Live page's weather (ADR-0209): said, and MET Norway credited, only while the switch is on
  if (ctx.weather?.on) out.push({ id: "live", h: S.pv_live_h, p: [S.pv_live], links: [["MET Norway", MET_URL], ["CC BY 4.0", LICENCE_URL]] });
  return out;
}

export const MET_URL = "https://www.met.no/en";
export const LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
export const CLARITY_COOKIES_URL = "https://learn.microsoft.com/en-us/clarity/cookie-list";
