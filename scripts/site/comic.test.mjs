// The comic version of the story: a comic page per chapter in the languages whose pictures exist (Vietnamese so far), the text/comic switch on both pages, the links, hreflang and the sitemap.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";
import { check } from "./checks.mjs";
import { PATHS } from "./pages.mjs";
import { COMIC, COMIC_KIND, comicImage } from "../../site/comic.mjs";

const b = build({ out: join(mkdtempSync(join(tmpdir(), "sb-cm-")), "_site") });
const page = (c, path) => c.pages.find((p) => p.path === path);
const tryRun = (mutate) => { const c = { ctx: { ...b.ctx }, pages: b.pages.map((p) => ({ ...p })), files: { ...b.files }, out: b.out }; mutate(c); return () => check(c); };
const KINDS = ["story", "story2", "story3"];
const text = (h) => h.replace(/<[^>]+>/g, "\n");

test("a comic page per chapter in Vietnamese, none in English or Japanese; the pictures are the ten files, each with a size and an alt", () => {
  assert.deepEqual(Object.keys(COMIC), ["vi"]);
  for (const kind of KINDS) {
    assert.ok(page(b, PATHS.vi[COMIC_KIND[kind]]), kind);
    for (const l of ["en", "ja"]) assert.equal(PATHS[l][COMIC_KIND[kind]], undefined, `${l} has no comic address`);
    const ch = COMIC.vi.chapters[kind], h = page(b, PATHS.vi[COMIC_KIND[kind]]).html;
    for (const img of [ch.cover, ...ch.pages]) {
      assert.ok(existsSync(join(b.out, comicImage("vi", img.file))), img.file);
      assert.ok(img.alt.length > 40 && img.alt.length < 260, img.file + " alt is a sentence or two, not the whole page");
      assert.ok(h.includes(`src="${comicImage("vi", img.file)}" srcset="${comicImage("vi", img.file.replace(".webp", "-750.webp"))} 750w, ${comicImage("vi", img.file)} 1500w" sizes="(min-width: 64em) 760px, 100vw" width="1500" height="${img.h || 2000}" alt="`), img.file);
    }
    const imgs = [...h.matchAll(/<img src="\/assets\/comic[^>]*>/g)].map((m) => m[0]);
    assert.equal(imgs.length, 1 + ch.pages.length);
    assert.ok(!imgs[0].includes('loading="lazy"') && imgs.slice(1).every((i) => i.includes('loading="lazy"')), "the cover first, the rest lazy");
  }
  assert.equal(KINDS.reduce((n, k) => n + 1 + COMIC.vi.chapters[k].pages.length, 0), 10);
});

test("the switch: a pair of links under the title of the text and of the comic page, the current one marked; only in Vietnamese; no script", () => {
  for (const kind of KINDS) {
    const textPath = PATHS.vi[kind], comicPath = PATHS.vi[COMIC_KIND[kind]];
    for (const [path, current] of [[textPath, "text"], [comicPath, "comic"]]) {
      const h = page(b, path).html;
      const nav = h.match(/<nav class="story-mode" aria-label="Cách đọc">([\s\S]*?)<\/nav>/);
      assert.ok(nav, path);
      assert.deepEqual([...nav[1].matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)].map((m) => [m[1], Boolean(m[2]), m[3]]),
        [[textPath, current === "text", "Đọc chữ"], [comicPath, current === "comic", "Xem truyện tranh"]], path);
      assert.ok(h.indexOf("<h1>") < h.indexOf('class="story-mode"') && h.indexOf('class="story-mode"') < h.indexOf('class="story-scene"'), "right under the title");
      assert.doesNotMatch(h, /role="tab"|<script type="module" src="\/app\.js/, path); // links, not tabs; the page's own script is not loaded
    }
    for (const l of ["en", "ja"]) assert.ok(!page(b, PATHS[l][kind]).html.includes("story-mode"), `${l} ${kind} has no switch`);
  }
});

test("on a comic page the chapter list and the next and back links lead to the other comics; the text pages keep their own", () => {
  const list = (h) => [...h.match(/<nav class="chapters chapters-wide"[\s\S]*?<\/nav>/)[0].matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(list(page(b, PATHS.vi.comic2).html), [PATHS.vi.comic, PATHS.vi.comic2, PATHS.vi.comic3]);
  assert.deepEqual(list(page(b, PATHS.vi.story2).html), [PATHS.vi.story, PATHS.vi.story2, PATHS.vi.story3]);
  const next = (h) => [...h.matchAll(/<p class="story-next"><a href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(next(page(b, PATHS.vi.comic).html), [PATHS.vi.comic2]);
  assert.deepEqual(next(page(b, PATHS.vi.comic2).html), [PATHS.vi.comic, PATHS.vi.comic3]);
  assert.deepEqual(next(page(b, PATHS.vi.comic3).html), [PATHS.vi.comic2]);
});

test("honest and safe: every comic page says the pictures are AI-made; Chapter 2's comic carries the note that it is a story and that Paws visits only when invited; no promise, no download", () => {
  for (const kind of KINDS) {
    const h = page(b, PATHS.vi[COMIC_KIND[kind]]).html, art = text(h.match(/<article[\s\S]*?<\/article>/)[0]);
    assert.match(art, /do AI vẽ, theo ý tưởng và lời của Vinh Codon/);
    assert.match(art, /Chạm vào trang để đọc toàn màn hình, lướt trái hoặc phải để lật trang/);
    assert.doesNotMatch(art, /sắp ra mắt|sẽ có|coming soon|tải về|download|chữa lành|healing|therapy/i);
    assert.equal(h.includes('class="story-note"'), kind === "story2");
  }
  assert.match(text(page(b, PATHS.vi.comic2).html), /không phải mô tả ứng dụng; từ bản 0\.12\.0, Paws có thể ghé khung chat khi bạn mời/);
});

test("hreflang: Vietnamese and x-default on the same page; in the sitemap with its pictures; in llms.txt; the style serves full-bleed pictures on a phone", () => {
  for (const kind of KINDS) {
    const path = PATHS.vi[COMIC_KIND[kind]], h = page(b, path).html;
    assert.deepEqual([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]).sort(),
      [["vi", "https://streakboom.com" + path], ["x-default", "https://streakboom.com" + path]], path);
    const at = b.files["sitemap.xml"].indexOf(`<loc>https://streakboom.com${path}</loc>`);
    assert.ok(at > 0, path + " is in the sitemap");
    const block = b.files["sitemap.xml"].slice(at, b.files["sitemap.xml"].indexOf("</url>", at));
    assert.equal([...block.matchAll(/<image:loc>/g)].length, 1 + COMIC.vi.chapters[kind].pages.length, path + " lists its pictures");
    assert.ok(b.files["llms.txt"].includes(path), path + " in llms.txt");
  }
  const css = readFileSync(join(b.out, "style.css"), "utf8").replaceAll("\r\n", "\n");
  assert.match(css, /@media \(max-width: 760px\) \{\n  \.story-mode a \{ min-height: 44px; \}\n  \.comic-page \{ margin-left: -16px; margin-right: -16px; \}/);
  for (const rule of css.split("\n").filter((r) => /\.comic|\.story-mode/.test(r))) assert.doesNotMatch(rule, /transition|animation/, rule);
});

test("the build refuses: no switch, a missing picture, a picture without alt, no AI note, a comic that has no text chapter behind it", () => {
  const change = (path, from, to) => tryRun((c) => { const p = page(c, path); assert.ok(p.html.includes(from), from); p.html = p.html.replace(from, to); });
  assert.throws(change(PATHS.vi.story2, 'class="story-mode"', 'class="x"'), /switch between the text and the comic/);
  assert.throws(change(PATHS.vi.comic3, '<a href="/vi/story/chapter-3/">', '<a href="/vi/">'), /switch between the text and the comic/);
  assert.throws(change(PATHS.vi.comic, "ch1-p2.webp", "ch1-zz.webp"), /is not a file of the site/);
  assert.throws(change(PATHS.vi.comic2, 'alt="Trang 1', 'alt=""'), /picture without an alt/);
  assert.throws(change(PATHS.vi.comic3, "do AI vẽ", "do ai vẽ"), /does not say the pictures are AI-made/);
});

test("the reader: the comic pages carry its words and load its script, the text pages do not; the pictures stay plain links without it; the script keeps and sends nothing", () => {
  for (const kind of KINDS) {
    const h = page(b, PATHS.vi[COMIC_KIND[kind]]).html;
    const words = JSON.parse(h.match(/<article[^>]*data-reader="([^"]*)"/)[1].replaceAll("&quot;", '"'));
    assert.deepEqual(Object.keys(words), ["label", "close", "prev", "next", "cover", "page"]);
    assert.ok(words.page.includes("{n}") && words.page.includes("{total}"));
    assert.match(h, /<script type="module" src="\/comic-reader\.js\?v=[0-9a-f]+"><\/script>/);
    assert.equal([...h.matchAll(/<figure class="comic-page"><a href="\/assets\/comic\/vi\/[^"]+\.webp"/g)].length, 1 + COMIC.vi.chapters[kind].pages.length, "each picture is still a link to the full file");
    assert.ok(!page(b, PATHS.vi[kind]).html.includes("comic-reader"), "the text chapter does not load it");
  }
  const js = readFileSync(join(b.out, "comic-reader.js"), "utf8");
  for (const w of ["localStorage", "sessionStorage", "cookie", "fetch(", "XMLHttpRequest", "sendBeacon"]) assert.ok(!js.includes(w), w);
  assert.match(js, /showModal\(\)/); assert.match(js, /ArrowLeft/); assert.match(js, /pointerup/);
  const css = readFileSync(join(b.out, "style.css"), "utf8");
  for (const rule of css.split("\n").filter((r) => /\.comic-reader/.test(r))) assert.doesNotMatch(rule, /transition|animation/, rule);
});
