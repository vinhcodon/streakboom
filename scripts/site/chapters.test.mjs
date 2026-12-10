// The chapter list beside the story (ADR-0193): one source list, in the page's language, the current page marked, folded on a narrow screen, no script.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";
import { check } from "./checks.mjs";
import { CHAPTERS, PATHS } from "./pages.mjs";
import { STORY_AI_NOTE, STRINGS, LANGS } from "../../site/strings.mjs";

const b = build({ out: join(mkdtempSync(join(tmpdir(), "sb-ch-")), "_site") });
const page = (c, path) => c.pages.find((p) => p.path === path);
const tryRun = (mutate) => { const c = { ctx: { ...b.ctx }, pages: b.pages.map((p) => ({ ...p })), files: { ...b.files }, out: b.out }; mutate(c); return () => check(c); };
const navs = (h) => [...h.matchAll(/<nav class="chapters chapters-(narrow|wide)" aria-label="([^"]*)">([\s\S]*?)<\/nav>/g)];
const all = LANGS.flatMap((l) => CHAPTERS.map(([kind]) => ({ l, kind, path: PATHS[l][kind] })).filter((x) => x.path));

test("nine chapter pages, each with the list folded before the article and as a column after it, the same three chapters in its language", () => {
  assert.equal(all.length, 9);
  for (const { l, path } of all) {
    const h = page(b, path).html;
    const found = navs(h);
    assert.deepEqual(found.map((m) => m[1]), ["narrow", "wide"], path);
    assert.ok(h.indexOf("chapters-narrow") < h.indexOf("<article") && h.indexOf("</article>") < h.indexOf("chapters-wide"), path + ": the order a screen reader reads");
    for (const [, shape, name, inner] of found) {
      assert.equal(name, STRINGS[l].sb_chapters, path);
      assert.match(inner, shape === "wide" ? /<ol role="list">/ : /<ol>/, path); // the column hides the numbers, so it keeps its list role by name
      assert.deepEqual([...inner.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), CHAPTERS.map(([kind, title]) => [PATHS[l][kind], STRINGS[l][title]]), `${path} ${shape}`);
      assert.deepEqual([...inner.matchAll(/<a href="([^"]+)" aria-current="page">/g)].map((m) => m[1]), [path], `${path} ${shape}: only this page is current`);
    }
    assert.match(found[0][3], new RegExp(`<details><summary>${STRINGS[l].sb_chapters}</summary>`), path + ": closed by default");
    assert.doesNotMatch(h, /<details open/, path);
    assert.doesNotMatch(found[0][3] + found[1][3], /<script|visually-hidden|coming soon|sắp ra|近日公開/i, path);
  }
});

test("only the story pages have the list, and the story-next links are still there", () => {
  const story = new Set([...all.map((x) => x.path), ...Object.values(PATHS.vi).filter((p) => typeof p === "string" && p.includes("comic"))]);
  for (const p of b.pages) if (!story.has(p.path)) assert.ok(!p.html.includes('class="chapters '), p.path);
  for (const { path } of all) assert.match(page(b, path).html, /<p class="story-next"><a href=/, path);
});

test("the style: the column from a width in em, sticky; one of the two shown; the current page marked by weight too; nothing animated", () => {
  const css = readFileSync(join(b.out, "style.css"), "utf8").replaceAll("\r\n", "\n");
  const wide = css.match(/@media \(min-width: 64em\) \{\n([\s\S]*?)\n\}/)[1];
  assert.match(wide, /\.chapters-narrow \{ display: none; \}/);
  assert.match(wide, /\.chapters-wide \{ display: block; position: sticky;/);
  assert.match(css, /\n\.chapters-wide \{ display: none; \}/);
  assert.match(css, /\.chapters a\[aria-current="page"\] \{ font-weight: 700;/);
  assert.match(css, /\.chapters-narrow a \{ min-height: 44px;/);
  assert.match(wide, /\.chapters-wide ol \{ list-style: none;/);
  assert.match(wide, /\.chapters-wide a \{ color: var\(--muted\); text-decoration: none; \}/);
  assert.match(wide, /\.chapters-wide a:hover, \.chapters-wide a:focus-visible \{[^}]*text-decoration: underline;/);
  for (const rule of css.split("\n").filter((r) => r.includes(".chapters"))) assert.doesNotMatch(rule, /transition|animation/, rule);
});

test("the build refuses: a list that is missing, misses a chapter, marks the wrong page or has no translated name", () => {
  const change = (path, from, to) => tryRun((c) => { const p = page(c, path); assert.ok(p.html.includes(from), from); p.html = p.html.replace(from, to); });
  assert.throws(change("/story/", "chapters chapters-wide", "x"), /folded and as a column/);
  assert.throws(change("/vi/story/chapter-2/", '<li><a href="/vi/story/chapter-3/">', '<li><a href="/vi/">'), /not the chapters of vi in order/);
  assert.throws(change("/ja/story/chapter-3/", ' aria-current="page"', ""), /does not mark this page/);
  assert.throws(change("/story/chapter-2/", 'aria-label="Chapters"', 'aria-label=""'), /no translated name/);
});

test("every Japanese chapter says at its top that it is an AI translation no native speaker has read; the others say nothing of it", () => {
  for (const { l, path } of all) {
    const h = page(b, path).html;
    if (l !== "ja") { assert.ok(!h.includes("story-ai-note"), path); continue; }
    assert.match(h, new RegExp(`</em></p>\\s*<p class="note story-ai-note">${STORY_AI_NOTE.ja}</p>`), path);
  }
  assert.match(STORY_AI_NOTE.ja, /AIが翻訳/);
  assert.throws(tryRun((c) => { const p = page(c, "/ja/story/"); p.html = p.html.replace("note story-ai-note", "note"); }), /AI-translation note is missing/);
});
