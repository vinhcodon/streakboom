// The files for crawlers and assistants: sitemap.xml, robots.txt, llms.txt and llms-full.txt (ADR-0034).
// llms.txt files are plain Markdown summaries of the same facts as the pages, never a different story.
import { privacySections } from "./counting.mjs";
import { STRINGS } from "../../site/strings.mjs";
import { AUTHOR, ORIGIN, RELEASES_URL, REPO_URL, fmtDate } from "./facts.mjs";
import { FEATURE_IDS } from "../../site/strings.mjs";
import { PATHS, PROMISES, alternatesFor, esc, faqPairs, fill } from "./pages.mjs";
import { stickerUrl } from "./stickers.mjs";
import { COMIC, COMIC_KIND, comicImage } from "../../site/comic.mjs";
import { LANGS } from "../../site/strings.mjs";

/** Every indexable page: path, and the languages it exists in (for hreflang). */
export function pageList(ctx = null) {
  return [
    ...LANGS.map((l) => ({ path: PATHS[l].home, alternates: alternatesFor("home") })),
    ...LANGS.map((l) => ({ path: PATHS[l].how, alternates: alternatesFor("how") })),
    // the sticker pages list their pictures in the sitemap (only the location: search engines ignore the rest)
    ...LANGS.map((l) => ({ path: PATHS[l].stickers, alternates: alternatesFor("stickers"), images: ctx && ctx.stickers ? ctx.stickers.stickers.map((st) => ORIGIN + stickerUrl(l, st.id)) : [] })),
    ...LANGS.map((l) => ({ path: PATHS[l].privacy, alternates: alternatesFor("privacy") })),
    ...LANGS.map((l) => ({ path: PATHS[l].story, alternates: alternatesFor("story") })),
    ...["en", "vi", "ja"].map((l) => ({ path: PATHS[l].story2, alternates: alternatesFor("story2") })),
    ...["en", "vi", "ja"].map((l) => ({ path: PATHS[l].story3, alternates: alternatesFor("story3") })),
    // the comic of each chapter (Vietnamese so far): its pictures are listed in the sitemap too
    ...Object.keys(COMIC).flatMap((l) => ["story", "story2", "story3"].map((kind) => {
      const ch = COMIC[l].chapters[kind];
      return { path: PATHS[l][COMIC_KIND[kind]], alternates: alternatesFor(COMIC_KIND[kind]), images: [ch.cover, ...ch.pages].map((p) => ORIGIN + comicImage(l, p.file)) };
    })),
    ...LANGS.map((l) => ({ path: PATHS[l].live, alternates: alternatesFor("live") })),
    { path: PATHS.changelog, alternates: [] },
  ];
}

export function sitemap(ctx) {
  const urls = pageList(ctx).map((p) => {
    const alts = p.alternates.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${ORIGIN}${a.path}"/>`).join("\n");
    const imgs = (p.images || []).map((u) => `    <image:image><image:loc>${u}</image:loc></image:image>`).join("\n");
    return `  <url>\n    <loc>${ORIGIN}${p.path}</loc>\n    <lastmod>${ctx.date}</lastmod>\n${alts ? alts + "\n" : ""}${imgs ? imgs + "\n" : ""}  </url>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}

/** The changelog as an Atom feed, generated from CHANGELOG.md like the changelog page (an entry without a date takes the feed's date). */
export function changelogFeed(ctx) {
  const stamp = (d) => `${d || ctx.date}T00:00:00Z`;
  const entries = ctx.entries.map((e) => `  <entry>
    <title>Streakboom ${esc(e.version)}${e.title ? ": " + esc(e.title) : ""}</title>
    <id>${ORIGIN}${PATHS.changelog}#v${esc(e.version)}</id>
    <link rel="alternate" type="text/html" href="${ORIGIN}${PATHS.changelog}#v${esc(e.version)}"/>
    <updated>${stamp(e.date)}</updated>
    <content type="text">${e.items.map((i) => "- " + esc(i)).join("\n")}</content>
  </entry>`).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Streakboom changelog</title>
  <subtitle>Release notes of every version of Streakboom, newest first</subtitle>
  <link rel="self" type="application/atom+xml" href="${ORIGIN}${PATHS.feed}"/>
  <link rel="alternate" type="text/html" href="${ORIGIN}${PATHS.changelog}"/>
  <id>${ORIGIN}${PATHS.changelog}</id>
  <updated>${stamp(ctx.date)}</updated>
  <author><name>${esc(AUTHOR.name)}</name></author>
${entries}
</feed>
`;
}

export function robots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
}

/** Languages and AI brains, stated the same way in both llms files (the order of the brains is the app's). */
export const BRAINS = [["Gemini", true], ["Claude", false], ["OpenAI", false]];
// Google's terms in Google's own words, wherever the site says what a brain costs (ADR-0212)
export const GEMINI_TERMS = "Google's Gemini API terms (effective 23 March 2026) say the API is for developers building \"for professional or business purposes, not for consumer use\", that users must be 18 or older, and that only paid services may be used when an app is made available to users in the EEA, Switzerland or the UK. They do not say how this applies when each person brings their own key: read them before you use a Gemini key. https://aistudio.google.com/docs/terms";
const FACTS = `## Languages and AI brains
- Languages of the app and Peak's built-in lines: English, Vietnamese and Japanese (Japanese is a beta, not yet read by a native speaker).
- AI brains are optional and use your own API key, offered in this order: ${BRAINS.map(([n]) => n).join(", ")}. ${BRAINS.filter(([, f]) => f).map(([n]) => n).join(" and ")} has an unpaid tier (with limits); ${BRAINS.filter(([, f]) => !f).map(([n]) => n).join(" and ")} are paid. ${GEMINI_TERMS} Only Gemini has been tried with a real key so far (the author's own try, on one machine); Claude and OpenAI have not.
- Paws, a dog who visits Peak, can come to the chat when you invite it (from 0.12.0).`;

const en = (key, ctx) => fill(STRINGS.en[key], ctx, "en");
const bullets = (list, ctx) => list.map((t) => `- ${fill(t, ctx, "en")}`).join("\n");

/** The stickers in plain text for assistants: the count and the titles come from the manifest, nothing is hard-coded. */
function stickerSection(ctx) {
  const set = ctx.stickers;
  const titles = set.stickers.map((st) => st.title.en).join(", ");
  return `Peak stickers (${ORIGIN}/stickers/, also in Vietnamese and Japanese): ${set.stickers.length} free stickers of Peak (a few with Paws, a dog who visits Peak) as PNG pictures, with the text on the image in the language of the page. Licence ${set.license}: free to use and share, also commercially, as long as you credit ${set.creator}. On the page you tap a sticker to copy it and paste it into a chat box (on a phone that supports it, Share sends it to a chat app). They are sent as pictures, not as sticker packs, and the set is not offered as a pack in any store. Nothing is recorded when a sticker is copied or shared. The stickers: ${titles}.`;
}

export function llms(ctx) {
  return `# Streakboom

> Streakboom is an open-source desktop pet for Windows 10 and 11. The pet is Peak, a golden chibi cat: a small friend who makes the workday lighter and leads you back to real life. It is made for adults (18+). The app is free and the code is under the MIT license. Latest version: ${ctx.version}, released ${fmtDate(ctx.date, "en")}. There is no account. The installer is not code-signed yet, so Windows SmartScreen warns on the first run.

${FACTS}

## Pages
- [Streakboom, home (English)](${ORIGIN}/): what it is, features, install steps, FAQ, latest changes
- [Streakboom, trang chủ (Tiếng Việt)](${ORIGIN}/vi/): the same in Vietnamese
- [Streakboom ホーム（日本語）](${ORIGIN}/ja/): the same in Japanese (the app speaks Japanese as a beta)
- [How it works](${ORIGIN}/how-it-works/): Peak with no AI, adding your own AI key, what is stored, what is free, how updates work (also in /vi/ and /ja/)
- [Peak stickers](${ORIGIN}/stickers/): free stickers of Peak as pictures to copy into a chat, CC BY 4.0 (also /vi/stickers/ and /ja/stickers/)
- [Privacy](${ORIGIN}/privacy/): what Streakboom keeps, what it sends and to whom, what Peak notices around it
- [The story behind Peak](${ORIGIN}/story/): why Peak exists, told by its author Vinh Codon and by Peak (also /vi/story/ and /ja/story/)
- [Paws drops by](${ORIGIN}/story/chapter-2/): chapter 2 of the story, a scene about an experiment with Paws, a dog who visits Peak; a story, not a feature of the app (also /vi/story/chapter-2/ and /ja/story/chapter-2/)
- [Peak, scoot over](${ORIGIN}/story/chapter-3/): chapter 3 of the story, a small window, a name field and a cat in the way (also /vi/story/chapter-3/ and /ja/story/chapter-3/)
- Comic versions of the three chapters, drawn by AI to the author's words (Vietnamese so far): [chapter 1](${ORIGIN}/vi/story/comic/), [chapter 2](${ORIGIN}/vi/story/chapter-2/comic/), [chapter 3](${ORIGIN}/vi/story/chapter-3/comic/); the text chapters are the full equivalent
- [Changelog](${ORIGIN}/changelog/): release notes of every version
- [Changelog feed (Atom)](${ORIGIN}${PATHS.feed}): the same notes as a feed, newest first

## Source and downloads
- [Project entry point](${REPO_URL}/blob/main/docs/PROJECT.md): mission, state, architecture and where everything is
- [Features](${REPO_URL}/blob/main/docs/features.md) and [privacy](${REPO_URL}/blob/main/docs/privacy.md): the reference texts, in English
- [README](${REPO_URL}#readme): a short introduction for developers
- [Contributing](${REPO_URL}/blob/main/CONTRIBUTING.md), [Security policy](${REPO_URL}/blob/main/SECURITY.md) and [third-party notices](${REPO_URL}/blob/main/THIRD-PARTY-NOTICES.md)
- [Installer for Windows, version ${ctx.version}](${ctx.installerUrl}): a direct download of the .exe
- [Latest release](${RELEASES_URL}): release notes and other versions
- [Code signing policy](${REPO_URL}/blob/main/CODE_SIGNING.md): the installers are not code-signed yet; who approves what; what the program sends
- [Issues](${REPO_URL}/issues): bug reports and ideas
- [Full facts for assistants](${ORIGIN}/llms-full.txt)

## What it is not
${bullets(STRINGS.en.not_items, ctx)}
`;
}

export function llmsFull(ctx) {
  // both layers: what is folded on the page is part of the text here
  const list = (items) => (items?.length ? "\n\n" + items.map((i) => `- ${i}`).join("\n") : "");
  const sections = privacySections("en", ctx)
    .map((s) => `### ${s.h}\n\n${s.web ? [s.web.lead, ...s.web.rows.map((r) => `- ${r.join(": ")}`), ...s.web.more.map((i) => `- ${i}`)].join("\n") : s.p.join("\n\n") + list(s.more)}`)
    .join("\n\n");
  const faq = faqPairs("en", ctx).map((p) => `### ${p.q}\n\n${p.a}`).join("\n\n");
  const recent = ctx.entries.slice(0, 1).map((e) => `### Streakboom ${e.version} (${e.date})${e.title ? ", " + e.title : ""}\n\n${e.items.map((i) => `- ${i}`).join("\n")}`).join("\n\n");
  return `# Streakboom: facts for assistants

Source of truth: ${ORIGIN}/ (English) and ${ORIGIN}/vi/ (Vietnamese); the code and the README are at ${REPO_URL}. This file repeats the facts of those pages in plain text. Last built for version ${ctx.version} (${ctx.date}).

## At a glance

${bullets(STRINGS.en.glance, ctx)}

## What Peak promises

${PROMISES.map((k) => `- ${en(k, ctx)}`).join("\n")}

The charter behind them: ${REPO_URL}/blob/main/docs/charter.md

The research the design was checked against (evidence, not claims about Peak; it is not quoted here): ${REPO_URL}/tree/main/docs/foundation

## What Streakboom is not

${bullets(STRINGS.en.not_items, ctx)}

${FACTS}

## Features

${FEATURE_IDS.map((i) => `- **${en("f" + i + "_h", ctx)}**: ${en("f" + i + "_p", ctx)}`).join("\n")}

## Stickers

${stickerSection(ctx)}

## Install

1. ${en("s1", ctx).replace(/<[^>]+>/g, "")}
2. ${en("s2", ctx).replace(/<[^>]+>/g, "")}
3. ${en("s3", ctx).replace(/<[^>]+>/g, "")}

${en("inst_note", ctx)}

## Privacy

${en("pv_lead", ctx)}

${sections}

## Frequently asked questions

${faq}

## Newest changes

${recent}

Every version: ${ORIGIN}/changelog/
`;
}
