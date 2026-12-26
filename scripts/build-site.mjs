// Builds the website (ADR-0034): static files in _site/, ready for GitHub Pages.
//   node scripts/build-site.mjs        builds and prints what it wrote; exits with an error if a check fails
// 1. Peak: the app's cat rig (TypeScript in app/src/lib/rig) becomes plain browser JavaScript in site/peak/, so the page
//    draws the same cat the app does and cannot drift from it. Needs Node 22.13 or newer (module.stripTypeScriptTypes).
// 2. Pages: home and privacy in English, Vietnamese and Japanese, the changelog and a 404 page, plus sitemap.xml, robots.txt,
//    llms.txt and llms-full.txt, filled in from site/strings.mjs, tauri.conf.json (version) and CHANGELOG.md (notes).
// 3. Checks (scripts/site/checks.mjs): version, FAQ against JSON-LD, hreflang, canonical, headings, alt text, links,
//    static facts, banned claims. A failed check throws: the deploy does not happen.
import { stripTypeScriptTypes } from "node:module";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, context } from "./site/facts.mjs";
import { PATHS, changelogPage, homePage, howPage, notFoundPage, privacyPage, stickersPage, storyChapter2Page, storyChapter3Page, storyPage, comicPage, livePage, liveStillPage } from "./site/pages.mjs";
import { loadStickers } from "./site/stickers.mjs";
import { LANGS } from "../site/strings.mjs";
import { COMIC_KIND } from "../site/comic.mjs";
import { changelogFeed, llms, llmsFull, robots, sitemap } from "./site/files.mjs";
import { indexNowOn, loadIndexNow } from "./site/indexnow.mjs";
import { check } from "./site/checks.mjs";
import { versionOf, versionScripts } from "./site/assetversion.mjs";
import { loadCounting, loadMeasurement } from "./site/counting.mjs";
import { loadWeather } from "./site/weather.mjs";
import { assertInstaller, liveData } from "./site/downloads.mjs";
import { buildCatalog, loadVocabulary } from "./site/catalog.mjs";
import { KINDS, buildSearchIndex, indexPath } from "./site/search-index.mjs";

export const OUT = join(ROOT, "_site");
const SITE = join(ROOT, "site");

/** A script without the lines that are only a comment (and without blank lines). Comments after code stay. */
export const withoutCommentLines = (js) => js.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\r?\n/gm, "").replace(/^[ \t]*(\/\/.*)?\r?\n/gm, "");

/** The cat rig as browser JavaScript, in site/peak/. */
export function buildRig() {
  const src = join(ROOT, "app", "src", "lib", "rig");
  const out = join(SITE, "peak");
  mkdirSync(out, { recursive: true });
  for (const name of ["keys", "engine", "draw"]) {
    const ts = readFileSync(join(src, `${name}.ts`), "utf8");
    const js = stripTypeScriptTypes(ts, { mode: "strip" }).replace(/(from\s+["']\.\/\w+)\.ts(["'])/g, "$1.js$2");
    const target = join(out, `${name}.js`);
    if (!existsSync(target) || readFileSync(target, "utf8") !== js) writeFileSync(target, js); // unchanged files are left alone (tests build in parallel)
  }
}

const write = (out, rel, text) => {
  const file = join(out, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** `downloads` is the ledger of the download counter (ADR-0052) or null: no number on the pages, no downloads.json. */
export function build({ out = OUT, downloads = null, stickerDir, extraStickerDirs, weather } = {}) {
  buildRig();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // what the browser loads
  for (const f of ["style.css", "app.js", "peak.js", "ui.js", "scenes.js", "tour.js", "stickers.js", "normalize.js", "search.js", "comic-reader.js"]) cpSync(join(SITE, f), join(out, f));
  // the Live page's scripts go out without their comment lines: they have their own budget (ADR-0209)
  for (const f of ["live.js", "live-day.js", "live-light.js"]) writeFileSync(join(out, f), withoutCommentLines(readFileSync(join(SITE, f), "utf8")));
  cpSync(join(SITE, "assets"), join(out, "assets"), { recursive: true });
  cpSync(join(SITE, "peak"), join(out, "peak"), { recursive: true });

  const ctx = context();
  ctx.downloads = downloads;
  ctx.measurement = loadMeasurement(); // the visit count of Cloudflare Web Analytics: off while its token is empty (ADR-0096)
  ctx.indexnow = loadIndexNow(); // IndexNow (ADR-0124): the key file served at the root, and the ping of the workflow
  ctx.weather = loadWeather(); // the Live page's weather (ADR-0209): off
  if (weather !== undefined) ctx.weather.on = weather; // the tests and the local preview alone ask; the command line that Pages runs follows the file
  if (ctx.weather.on) writeFileSync(join(out, "live-weather.js"), withoutCommentLines(readFileSync(join(SITE, "live-weather.js"), "utf8")));
  ctx.counting = loadCounting(); // the anonymous counting of sticker copies: off while its endpoint is empty (ADR-0092)
  // the Peak stickers: one folder of the repository, read at build time (ADR-0053); the manifest decides the count and the order
  ctx.stickers = loadStickers(stickerDir, extraStickerDirs);
  ctx.catalog = buildCatalog(ctx.stickers); // the tags of each sticker, given by the rules (ADR-0077)
  // the search index of the sticker pages: one file per language, read when the search box is first used (plan v0.2)
  const searchIndex = buildSearchIndex(ctx.stickers, ctx.catalog, loadVocabulary());
  const indexText = Object.fromEntries(KINDS.map((kind) => [kind, JSON.stringify(searchIndex[kind])]));
  // a version in the addresses of the stylesheet, the scripts and the indexes (ADR-0087): the browser asks again exactly when they changed
  ctx.assetVersion = versionOf(out, KINDS.map((k) => indexText[k]));
  versionScripts(out, ctx.assetVersion);
  for (const lang of LANGS) {
    mkdirSync(join(out, "assets", "stickers", lang), { recursive: true });
    for (const st of ctx.stickers.stickers) cpSync(join(st.srcDir || ctx.stickers.dir, lang, st.srcFile || `${st.id}.png`), join(out, "assets", "stickers", lang, `${st.id}.png`));
  }
  const fileOf = (path) => `${path.replace(/^\//, "")}index.html`;
  const pages = [
    ...LANGS.map((l) => ({ path: PATHS[l].home, file: fileOf(PATHS[l].home), lang: l, html: homePage(l, ctx) })),
    ...LANGS.map((l) => ({ path: PATHS[l].how, file: fileOf(PATHS[l].how), lang: l, html: howPage(l, ctx) })),
    ...LANGS.map((l) => ({ path: PATHS[l].stickers, file: fileOf(PATHS[l].stickers), lang: l, html: stickersPage(l, ctx) })),
    ...LANGS.map((l) => ({ path: PATHS[l].privacy, file: fileOf(PATHS[l].privacy), lang: l, html: privacyPage(l, ctx) })),
    ...LANGS.map((l) => ({ path: PATHS[l].story, file: fileOf(PATHS[l].story), lang: l, html: storyPage(l, ctx) })),
    ...["en", "vi", "ja"].map((l) => ({ path: PATHS[l].story3, file: fileOf(PATHS[l].story3), lang: l, html: storyChapter3Page(l, ctx) })), // Chapter 3: only the languages that have it
    ...["en", "vi", "ja"].map((l) => ({ path: PATHS[l].story2, file: fileOf(PATHS[l].story2), lang: l, html: storyChapter2Page(l, ctx) })), // Chapter 2: only the languages that have it
    ...["vi"].flatMap((l) => ["story", "story2", "story3"].map((kind) => ({ path: PATHS[l][COMIC_KIND[kind]], file: fileOf(PATHS[l][COMIC_KIND[kind]]), lang: l, html: comicPage(l, kind, ctx) }))), // the comic of each chapter: only the languages whose pictures exist
    ...LANGS.map((l) => ({ path: PATHS[l].live, file: fileOf(PATHS[l].live), lang: l, html: livePage(l, ctx) })),
    ...LANGS.map((l) => ({ path: PATHS[l].liveStill, file: fileOf(PATHS[l].liveStill), lang: l, html: liveStillPage(l, ctx) })),
    { path: PATHS.changelog, file: "changelog/index.html", lang: "en", html: changelogPage(ctx) },
    { path: "/404.html", file: "404.html", lang: "en", html: notFoundPage(ctx) },
  ];
  const files = { "sitemap.xml": sitemap(ctx), "robots.txt": robots(), "llms.txt": llms(ctx), "llms-full.txt": llmsFull(ctx), "changelog.xml": changelogFeed(ctx) };
  for (const kind of KINDS) files[indexPath(kind)] = indexText[kind];
  if (indexNowOn(ctx.indexnow)) files[`${ctx.indexnow.key}.txt`] = ctx.indexnow.key; // exactly the key, no newline
  if (downloads) files["downloads.json"] = JSON.stringify(downloads, null, 2) + "\n";
  for (const p of pages) write(out, p.file, p.html);
  for (const [name, text] of Object.entries(files)) write(out, name, text);

  check({ ctx, pages, files, out });
  return { out, ctx, pages, files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    // the counter reads GitHub and the live site, so it runs only where asked to (the Pages workflow), never in a local build
    let downloads = null;
    if (process.env.STREAKBOOM_DOWNLOADS === "live") {
      const live = await liveData({ today: new Date().toISOString().slice(0, 10), token: process.env.GITHUB_TOKEN || "" });
      downloads = live.ledger;
      // the button downloads the .exe at once (ADR-0065): it must exist, or nothing is deployed
      const c = context();
      assertInstaller(live.releases, c.version, c.exe);
    }
    const r = build({ downloads });
    console.log(`site built in ${r.out}: version ${r.ctx.version} (${r.ctx.date}), ${r.pages.length} pages, ${Object.keys(r.files).length} files${downloads ? `, ${downloads.total} downloads` : ""}; all checks passed`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
