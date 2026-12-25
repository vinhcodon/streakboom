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

test("Chapter 2 exists in English, Vietnamese and Japanese; the scene's own words are the ones handed over", () => {
  assert.ok(page(b, "/story/chapter-2/") && page(b, "/vi/story/chapter-2/") && page(b, "/ja/story/chapter-2/"));
  assert.equal(STRINGS.ja.sb2_blocks.length, 4);
  const en = text(page(b, "/story/chapter-2/").html), vi = text(page(b, "/vi/story/chapter-2/").html);
  for (const w of ["Paws drops by", "I got up for a glass of water.", "“Then I’m right on time.”", "“Nothing yet,” he said.", "Paws asked permission to stand guard over it.", "My human went back to clattering away.", "I still had a sitting shift to finish. Mine needs no guard.", "I said I had one bug left", "I have never seen a moment that needed a dog."]) assert.ok(en.includes(w), w);
  for (const w of ["Paws ghé chơi", "Tôi đứng dậy lấy nước.", "— Thế thì tôi tới đúng lúc.", "— Chưa nói gì, anh ấy đáp.", "Paws xin phép đứng canh nó.", "Chủ tôi lại gõ lạch cạch.", "Tôi vẫn còn ca ngồi. Ca của tôi không cần ai canh.", "Tôi bảo còn một con bug", "chưa thấy lúc nào cần thêm một con chó."]) assert.ok(vi.includes(w), w);
  // the Japanese (an AI translation, not reviewed by a native reader): the same scene, the same four voices
  const ja = text(page(b, "/ja/story/chapter-2/").html);
  for (const w of ["Pawsが遊びに来た", "水をくみに立ち上がった。", "「じゃあ、ちょうどいいところに来たね」", "「まだ何も」と彼は言った。", "Pawsは、それを見張らせてほしいと頼んできた。", "飼い主は、またカタカタと打ち始めた。", "あと一つバグが残っている", "犬が必要だった瞬間なんて一度もない。", "腕がいいからね。", "見張りが効いている証拠だと言った。"]) assert.ok(ja.includes(w), w);
  // the voices: the author twice, Peak twice, the dialogue lines in one block
  for (const path of ["/story/chapter-2/", "/vi/story/chapter-2/", "/ja/story/chapter-2/"]) {
    const h = page(b, path).html;
    assert.equal((h.match(/<section class="voice /g) || []).length, 4, path);
    assert.equal((h.match(/class="voice voice-peak"/g) || []).length, 2, path);
    assert.equal((h.match(/<blockquote>/g) || []).length, 1, path);
    // Paws has no block of his own (Vinh's choice): his avatar only stands before his two spoken lines, in the quote
    assert.equal((h.match(/<img class="voice-paws" src="\/assets\/paws-avatar\.svg" width="22" height="22" alt="">/g) || []).length, 2, path);
    assert.equal((h.match(/paws-avatar/g) || []).length, 2, path + ": nowhere else");
  }
});

test("it says it is a story from an experiment, and that since 0.12.0 Paws can visit the chat when invited; no illustration claimed", () => {
  const en = text(page(b, "/story/chapter-2/").html), vi = text(page(b, "/vi/story/chapter-2/").html), ja = text(page(b, "/ja/story/chapter-2/").html);
  assert.match(ja, /アプリの説明ではなく、物語です。0\.12\.0からは、招くとPawsがチャットに遊びに来ます/);
  assert.match(en, /not a description of the app; since version 0\.12\.0, Paws can visit the chat when you invite it/);
  assert.match(vi, /không phải mô tả ứng dụng; từ bản 0\.12\.0, Paws có thể ghé khung chat khi bạn mời/);
  // C4 gate G4: Paws never judges the person's speed; the old line about the same paragraph is gone
  assert.doesNotMatch(en, /same paragraph as last time|It was\. I finished/); assert.doesNotMatch(vi, /vẫn là cái đoạn lần trước|Đúng là cái đoạn lần trước|mình tới đúng lúc/);
  // Vinh's rewrite of Peak's two sections: Peak teases Paws and the bug, never the person; the old lines are gone
  assert.doesNotMatch(en, /hadn’t thought of an answer|one paragraph left|Paws said goodbye and left/); assert.doesNotMatch(vi, /chưa kịp nghĩ ra câu trả lời|còn một đoạn nữa|Paws chào rồi đi/);
  for (const t of [en, vi, ja]) assert.doesNotMatch(t, /coming soon|sắp ra mắt|will be (added|available)|sẽ có|illustrat|minh họa|download|tải về|近日公開|まもなく|ダウンロード|イラスト/i);
});

test("the links: Chapter 1 ends with the link to Chapter 2 in English, Vietnamese and Japanese, and Chapter 2 links back", () => {
  assert.match(page(b, "/story/").html, /<p class="story-next"><a href="\/story\/chapter-2\/">Chapter 2: Paws drops by<\/a><\/p>/);
  assert.match(page(b, "/vi/story/").html, /<p class="story-next"><a href="\/vi\/story\/chapter-2\/">Chương 2: Paws ghé chơi<\/a><\/p>/);
  assert.match(page(b, "/story/chapter-2/").html, /<p class="story-next"><a href="\/story\/">Chapter 1: I'm Peak<\/a><\/p>/);
  assert.match(page(b, "/vi/story/chapter-2/").html, /<p class="story-next"><a href="\/vi\/story\/">Chương 1: Tôi là Peak<\/a><\/p>/);
  assert.match(page(b, "/ja/story/").html, /<p class="story-next"><a href="\/ja\/story\/chapter-2\/">第2章：Pawsが遊びに来た<\/a><\/p>/);
  assert.match(page(b, "/ja/story/chapter-2/").html, /<p class="story-next"><a href="\/ja\/story\/">第1章：わたしはPeak<\/a><\/p>/);
  // the words of Chapter 1 are not touched: the five voices and the blockquote stay
  for (const path of ["/story/", "/vi/story/", "/ja/story/"]) assert.equal((page(b, path).html.match(/<section class="voice /g) || []).length, 5, path);
});

test("hreflang: English, Vietnamese, Japanese and x-default; one language link to each other language; in the sitemap with the same set", () => {
  const all = { "/story/chapter-2/": "en", "/vi/story/chapter-2/": "vi", "/ja/story/chapter-2/": "ja" };
  for (const [path, lang] of Object.entries(all)) {
    const h = page(b, path).html;
    assert.deepEqual([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)"/g)].map((m) => m[1]).sort(), ["en", "ja", "vi", "x-default"], path);
    assert.deepEqual([...h.matchAll(/<a class="lang" href="([^"]+)"/g)].map((m) => m[1]).sort(), Object.keys(all).filter((p) => p !== path).sort(), path + ": one language link to each other chapter");
    const at = b.files["sitemap.xml"].indexOf(`<loc>https://streakboom.com${path}</loc>`);
    const block = b.files["sitemap.xml"].slice(at, b.files["sitemap.xml"].indexOf("</url>", at));
    assert.ok(at > 0, path + " is in the sitemap");
    assert.deepEqual([...block.matchAll(/hreflang="([^"]+)"/g)].map((m) => m[1]).sort(), ["en", "ja", "vi", "x-default"], path + " in the sitemap");
    assert.equal(h.match(/<html lang="([^"]+)"/)[1], lang);
  }
  assert.ok(b.files["llms.txt"].includes("/story/chapter-2/") && b.files["llms.txt"].includes("/ja/story/chapter-2/"));
});

test("the build refuses: a missing link either way (also in Japanese), a wrong hreflang set, no note", () => {
  assert.throws(tryRun((c) => { page(c, "/story/").html = page(c, "/story/").html.replace('<p class="story-next"><a href="/story/chapter-2/">', '<p><a href="/story/chapter-2/">'); }), /does not link to Chapter 2/);
  assert.throws(tryRun((c) => { page(c, "/vi/story/chapter-2/").html = page(c, "/vi/story/chapter-2/").html.replace('<p class="story-next"><a href="/vi/story/">', '<p><a href="/vi/story/">'); }), /does not link back/);
  assert.throws(tryRun((c) => { page(c, "/ja/story/").html = page(c, "/ja/story/").html.replace('<p class="story-next"><a href="/ja/story/chapter-2/">', '<p><a href="/ja/story/chapter-2/">'); }), /does not link to Chapter 2/);
  assert.throws(tryRun((c) => { const p = page(c, "/ja/story/chapter-2/"); p.html = p.html.replace('<link rel="alternate" hreflang="ja"', '<link rel="alternate" hreflang="zz"'); }), /hreflang is/);
  assert.throws(tryRun((c) => { const p = page(c, "/story/chapter-2/"); p.html = p.html.replace('class="story-note"', 'class="x"'); }), /note that this is a story/);
});
test("How it works links the sentence about Paws to Chapter 2, in each language", () => {
  for (const [how, chapter] of [["/how-it-works/", "/story/chapter-2/"], ["/vi/how-it-works/", "/vi/story/chapter-2/"], ["/ja/how-it-works/", "/ja/story/chapter-2/"]]) {
    const feature = page(b, how).html.split('<section id="features">')[1].split("<h3>")[3];
    assert.ok(feature.includes(`<a href="${chapter}">`), how);
  }
});
