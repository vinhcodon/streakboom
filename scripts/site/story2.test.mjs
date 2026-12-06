// Chapter 2 of the story (English and Vietnamese): the pages, the links between the chapters, hreflang and the sitemap, and the words that make it a story.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";
import { check } from "./checks.mjs";
import { STRINGS } from "../../site/strings.mjs";

const b = build({ out: join(mkdtempSync(join(tmpdir(), "sb-s2-")), "_site") });
const page = (c, path) => c.pages.find((p) => p.path === path);
const tryRun = (mutate) => { const c = { ctx: { ...b.ctx }, pages: b.pages.map((p) => ({ ...p })), files: { ...b.files }, out: b.out }; mutate(c); return () => check(c); };
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "\n");

test("Chapter 2 exists in English and Vietnamese, not in Japanese; the scene's own words are the ones handed over", () => {
  assert.ok(page(b, "/story/chapter-2/") && page(b, "/vi/story/chapter-2/"));
  assert.ok(!b.pages.some((p) => p.path.startsWith("/ja/story/") && p.path !== "/ja/story/"), "no Japanese Chapter 2");
  assert.equal(STRINGS.ja.sb2_blocks, undefined);
  const en = text(page(b, "/story/chapter-2/").html), vi = text(page(b, "/vi/story/chapter-2/").html);
  for (const w of ["Paws drops by", "I got up for a glass of water.", "“Then I’m right on time.”", "“Nothing yet,” he said.", "Paws asked permission to stand guard over it.", "My human went back to clattering away.", "I still had a sitting shift to finish. Mine needs no guard.", "I said I had one bug left", "I have never seen a moment that needed a dog."]) assert.ok(en.includes(w), w);
  for (const w of ["Paws ghé chơi", "Tôi đứng dậy lấy nước.", "— Thế thì tôi tới đúng lúc.", "— Chưa nói gì, anh ấy đáp.", "Paws xin phép đứng canh nó.", "Chủ tôi lại gõ lạch cạch.", "Tôi vẫn còn ca ngồi. Ca của tôi không cần ai canh.", "Tôi bảo còn một con bug", "chưa thấy lúc nào cần thêm một con chó."]) assert.ok(vi.includes(w), w);
  // the voices: the author twice, Peak twice, the dialogue lines in one block
  for (const path of ["/story/chapter-2/", "/vi/story/chapter-2/"]) {
    const h = page(b, path).html;
    assert.equal((h.match(/<section class="voice /g) || []).length, 4, path);
    assert.equal((h.match(/class="voice voice-peak"/g) || []).length, 2, path);
    assert.equal((h.match(/<blockquote>/g) || []).length, 1, path);
  }
});

test("it says it is a story and not a feature, and Peak the only desktop character; no promise of Paws in the app, no illustration claimed", () => {
  const en = text(page(b, "/story/chapter-2/").html), vi = text(page(b, "/vi/story/chapter-2/").html);
  assert.match(en, /not an announcement: Paws is not part of the app, and Peak is still the only desktop character/);
  assert.match(vi, /không phải thông báo: Paws không nằm trong ứng dụng, và Peak vẫn là nhân vật duy nhất/);
  // C4 gate G4: Paws never judges the person's speed; the old line about the same paragraph is gone
  assert.doesNotMatch(en, /same paragraph as last time|It was\. I finished/); assert.doesNotMatch(vi, /vẫn là cái đoạn lần trước|Đúng là cái đoạn lần trước|mình tới đúng lúc/);
  // Vinh's rewrite of Peak's two sections: Peak teases Paws and the bug, never the person; the old lines are gone
  assert.doesNotMatch(en, /hadn’t thought of an answer|one paragraph left|Paws said goodbye and left/); assert.doesNotMatch(vi, /chưa kịp nghĩ ra câu trả lời|còn một đoạn nữa|Paws chào rồi đi/);
  for (const t of [en, vi]) assert.doesNotMatch(t, /coming soon|sắp ra mắt|will be (added|available)|sẽ có|illustrat|minh họa|download|tải về/i);
});

test("the links: Chapter 1 ends with the link to Chapter 2 in English and Vietnamese, Chapter 2 links back, Japanese Chapter 1 has no link", () => {
  assert.match(page(b, "/story/").html, /<p class="story-next"><a href="\/story\/chapter-2\/">Chapter 2: Paws drops by<\/a><\/p>/);
  assert.match(page(b, "/vi/story/").html, /<p class="story-next"><a href="\/vi\/story\/chapter-2\/">Chương 2: Paws ghé chơi<\/a><\/p>/);
  assert.match(page(b, "/story/chapter-2/").html, /<p class="story-next"><a href="\/story\/">Chapter 1: The story behind Peak<\/a><\/p>/);
  assert.match(page(b, "/vi/story/chapter-2/").html, /<p class="story-next"><a href="\/vi\/story\/">Chương 1: Câu chuyện đằng sau Peak<\/a><\/p>/);
  assert.ok(!page(b, "/ja/story/").html.includes("chapter-2"));
  // the words of Chapter 1 are not touched: the five voices and the blockquote stay
  for (const path of ["/story/", "/vi/story/", "/ja/story/"]) assert.equal((page(b, path).html.match(/<section class="voice /g) || []).length, 5, path);
});

test("hreflang: English, Vietnamese and x-default only; one language link, to the other language; no Japanese suggestion; in the sitemap with the same set", () => {
  for (const [path, other] of [["/story/chapter-2/", "/vi/story/chapter-2/"], ["/vi/story/chapter-2/", "/story/chapter-2/"]]) {
    const h = page(b, path).html;
    assert.deepEqual([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)"/g)].map((m) => m[1]).sort(), ["en", "vi", "x-default"], path);
    assert.deepEqual([...h.matchAll(/<a class="lang" href="([^"]+)"/g)].map((m) => m[1]), [other], path + ": one language link");
    assert.ok(!/"ja":\{"href"/.test(h) && !h.includes("/ja/"), path + ": nothing for Japanese");
    assert.match(b.files["sitemap.xml"], new RegExp(`<loc>https://streakboom.com${path}</loc>\\s*<lastmod>[^<]*</lastmod>\\s*<xhtml:link rel="alternate" hreflang="en"[^>]*/>\\s*<xhtml:link rel="alternate" hreflang="vi"[^>]*/>\\s*<xhtml:link rel="alternate" hreflang="x-default"[^>]*/>\\s*</url>`));
  }
  assert.ok(b.files["llms.txt"].includes("/story/chapter-2/"));
});

test("the build refuses: a missing link either way, a Japanese hreflang or link on Chapter 2, a link to a Chapter 2 in Japanese, no note", () => {
  assert.throws(tryRun((c) => { page(c, "/story/").html = page(c, "/story/").html.replace('<p class="story-next"><a href="/story/chapter-2/">', '<p><a href="/story/chapter-2/">'); }), /does not link to Chapter 2/);
  assert.throws(tryRun((c) => { page(c, "/vi/story/chapter-2/").html = page(c, "/vi/story/chapter-2/").html.replace('<p class="story-next"><a href="/vi/story/">', '<p><a href="/vi/story/">'); }), /does not link back/);
  assert.throws(tryRun((c) => { const p = page(c, "/story/chapter-2/"); p.html = p.html.replace('<link rel="alternate" hreflang="x-default"', '<link rel="alternate" hreflang="ja" href="https://streakboom.com/ja/story/chapter-2/"><link rel="alternate" hreflang="x-default"'); }), /hreflang is/);
  assert.throws(tryRun((c) => { const p = page(c, "/vi/story/chapter-2/"); p.html = p.html.replace("</main>", '<a class="lang" href="/ja/story/" hreflang="ja" lang="ja">JA</a></main>'); }), /Japanese, which has no Chapter 2/);
  assert.throws(tryRun((c) => { const p = page(c, "/ja/story/"); p.html = p.html.replace("</main>", '<a href="/ja/story/chapter-2/">2</a></main>'); }), /does not exist in ja/);
  assert.throws(tryRun((c) => { const p = page(c, "/story/chapter-2/"); p.html = p.html.replace('class="story-note"', 'class="x"'); }), /note that this is a story/);
});
