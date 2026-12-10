// Chapter 3 of the story (English, Vietnamese and Japanese): the pages, the links between the chapters, hreflang and the sitemap, and the words of the scene.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";
import { check } from "./checks.mjs";
import { STRINGS } from "../../site/strings.mjs";

const b = build({ out: join(mkdtempSync(join(tmpdir(), "sb-s3-")), "_site") });
const page = (c, path) => c.pages.find((p) => p.path === path);
const tryRun = (mutate) => { const c = { ctx: { ...b.ctx }, pages: b.pages.map((p) => ({ ...p })), files: { ...b.files }, out: b.out }; mutate(c); return () => check(c); };
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "\n");

test("Chapter 3 exists in English, Vietnamese and Japanese; the final copy (C4's voice edits, accepted by X1) is on the page in both languages", () => {
  assert.ok(page(b, "/story/chapter-3/") && page(b, "/vi/story/chapter-3/") && page(b, "/ja/story/chapter-3/"));
  assert.equal(STRINGS.ja.sb3_blocks.length, 4);
  // the Japanese (an AI translation by Voice, not reviewed by a native reader): the same scene and order
  const ja = text(page(b, "/ja/story/chapter-3/").html);
  for (const w of ["Peak、ちょっとどいて", "アカウント名を入れるために、小さなウィンドウを開いた。", "「Peak、ちょっとどいて」", "近ごろのウィンドウは礼儀を知らない。", "「お前だよ」", "「念のためね。場所を取ってるのはこっちだし」", "「vinhcodon」と打った。九文字。九十文字は入りそうなウィンドウに。", "親戚一同でも座らせるつもりなんだろう。", "ようやくウィンドウがどいた。", "初心者は責めないでおく。"]) assert.ok(ja.includes(w), w);
  assert.doesNotMatch(ja, /Peakが私を見た|親戚一同の名前/);
  assert.ok(ja.indexOf("飛び移った") < ja.indexOf("その端が、Peakが座ったばかりの場所までのびてきた") && ja.indexOf("その端が、Peakが座ったばかりの場所までのびてきた") < ja.indexOf("「Peak、ちょっとどいて」"));
  const en = text(page(b, "/story/chapter-3/").html), vi = text(page(b, "/vi/story/chapter-3/").html);
  for (const w of ["Peak, xê ra", "Tôi mở một cửa sổ nhỏ để điền tên tài khoản.", "— Peak, xê ra tí.", "Cửa sổ thời nay không biết điều.", "— Bạn bảo mình hay bảo nó?", "— Bảo mày.", "— Mình hỏi cho chắc. Nó mới là đứa lấn chỗ.", "cho có lệ", "được đằng chân lân đằng đầu", "Cửa sổ to thế này, chắc định mời cả họ nội họ ngoại vào ngồi.", "Tôi gõ “vinhcodon”. Chín chữ cái, trong một cái cửa sổ đủ chỗ cho chín mươi.", "Tôi lặng lẽ thu nó hẹp lại.", "Tôi về chỗ cũ, vẫn còn ấm.", "Cửa sổ mới tập xê. Mới tập thì đừng chê."]) assert.ok(vi.includes(w), w);
  // C4's edits: Peak says mình/bạn, Peak does not want to see the text, the beginner is the window and never the person
  assert.doesNotMatch(vi, /Anh bảo tôi|Tôi hỏi cho chắc|xem anh ấy định điền|Mới biết làm|Nó cũng đang ở đây|điền cái gì dài lắm|“Vinh”|Peak nhìn tôi|điền tên cả họ/);
  for (const w of ["Peak, scoot over", "I opened a small window to fill in an account name.", "“Peak, scoot over a bit.”", "Windows these days have no manners.", "“Do you mean me, or it?”", "“You.”", "“Just checking. It’s the one taking up space.”", "for form’s sake", "Give a window an inch and it takes a mile.", "A window this big must be meant to seat the whole extended family.", "I typed “vinhcodon”. Nine letters, in a window wide enough for ninety.", "I quietly made it narrower.", "I went back to my spot. Still warm.", "The window is still learning to scoot. Beginners get a pass."]) assert.ok(en.includes(w), w);
  assert.doesNotMatch(en, /only just learned how|see what he was going to type|I’m asking to be sure|It’s here too|must be for something long|“Vinh”|Peak looked at me|for a name with the whole family tree/);
  // the order of the joke: Peak moves first, the command comes after the window edge has caught up
  assert.ok(en.indexOf("hopped to the edge") < en.indexOf("Its edge ran right up") && en.indexOf("Its edge ran right up") < en.indexOf("“Peak, scoot over a bit.”"));
  assert.ok(vi.indexOf("nhảy sang mép") < vi.indexOf("Mép cửa sổ chạy tới") && vi.indexOf("Mép cửa sổ chạy tới") < vi.indexOf("— Peak, xê ra tí."));
  // four voices: the author twice, Peak twice, the exchange in one block
  for (const path of ["/story/chapter-3/", "/vi/story/chapter-3/", "/ja/story/chapter-3/"]) {
    const h = page(b, path).html;
    assert.equal((h.match(/<section class="voice /g) || []).length, 4, path);
    assert.equal((h.match(/class="voice voice-peak"/g) || []).length, 2, path);
    assert.equal((h.match(/<blockquote>/g) || []).length, 1, path);
  }
});

test("the scene stays out of AI, bug-fixing and any claim that the app reads the screen; no promise, no download", () => {
  // the scene only: the line about the translation (ADR-0195) names AI and is not part of it
  const art = (p) => text(page(b, p).html.match(/<article[\s\S]*?<\/article>/)[0].replace(/<p class="note story-ai-note">[^<]*<\/p>/, "").replace(/<nav class="story-mode"[\s\S]*?<\/nav>/, ""));
  const en = art("/story/chapter-3/"), vi = art("/vi/story/chapter-3/"), ja = art("/ja/story/chapter-3/");
  for (const t of [en, vi, ja]) assert.doesNotMatch(t, /\bAI\b|chatbot|reads? (your|the) (screen|text)|đọc (màn hình|chữ)|画面を読|\bbug\b|バグ|coming soon|sắp ra mắt|sẽ có|近日公開|download|tải về|ダウンロード|healing|therapy|lonel/i);
});

test("the links: Chapter 2 ends with the link to Chapter 3 (after its link back), Chapter 3 links back to Chapter 2, Chapter 1 gets no story-next to Chapter 3", () => {
  assert.match(page(b, "/story/chapter-2/").html, /<p class="story-next"><a href="\/story\/">Chapter 1: The story behind Peak<\/a><\/p>\s*<p class="story-next"><a href="\/story\/chapter-3\/">Chapter 3: Peak, scoot over<\/a><\/p>/);
  assert.match(page(b, "/vi/story/chapter-2/").html, /<p class="story-next"><a href="\/vi\/story\/">Chương 1: Câu chuyện đằng sau Peak<\/a><\/p>\s*<p class="story-next"><a href="\/vi\/story\/chapter-3\/">Chương 3: Peak, xê ra<\/a><\/p>/);
  assert.match(page(b, "/story/chapter-3/").html, /<p class="story-next"><a href="\/story\/chapter-2\/">Chapter 2: Paws drops by<\/a><\/p>/);
  assert.match(page(b, "/vi/story/chapter-3/").html, /<p class="story-next"><a href="\/vi\/story\/chapter-2\/">Chương 2: Paws ghé chơi<\/a><\/p>/);
  assert.match(page(b, "/ja/story/chapter-2/").html, /<p class="story-next"><a href="\/ja\/story\/">第1章：Peak誕生の物語<\/a><\/p>\s*<p class="story-next"><a href="\/ja\/story\/chapter-3\/">第3章：Peak、ちょっとどいて<\/a><\/p>/);
  assert.match(page(b, "/ja/story/chapter-3/").html, /<p class="story-next"><a href="\/ja\/story\/chapter-2\/">第2章：Pawsが遊びに来た<\/a><\/p>/);
  for (const path of ["/story/", "/vi/story/", "/ja/story/"]) assert.doesNotMatch(page(b, path).html, /<p class="story-next"><a href="[^"]*chapter-3/, path + " (Chapter 1) does not link to Chapter 3 at its end");
});

test("hreflang: English, Vietnamese, Japanese and x-default; one language link to each other chapter; in the sitemap with the same set and in llms.txt", () => {
  const all = ["/story/chapter-3/", "/vi/story/chapter-3/", "/ja/story/chapter-3/"];
  for (const path of all) {
    const h = page(b, path).html;
    assert.deepEqual([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)"/g)].map((m) => m[1]).sort(), ["en", "ja", "vi", "x-default"], path);
    assert.deepEqual([...h.matchAll(/<a class="lang" href="([^"]+)"/g)].map((m) => m[1]).sort(), all.filter((p) => p !== path).sort(), path + ": one language link to each other chapter");
    const at = b.files["sitemap.xml"].indexOf(`<loc>https://streakboom.com${path}</loc>`);
    assert.ok(at > 0, path + " is in the sitemap");
    const block = b.files["sitemap.xml"].slice(at, b.files["sitemap.xml"].indexOf("</url>", at));
    assert.deepEqual([...block.matchAll(/hreflang="([^"]+)"/g)].map((m) => m[1]).sort(), ["en", "ja", "vi", "x-default"], path + " in the sitemap");
  }
  assert.ok(b.files["llms.txt"].includes("/story/chapter-3/") && b.files["llms.txt"].includes("/ja/story/chapter-3/"));
});

test("the build refuses: no link to Chapter 3 at the end of Chapter 2 or back (also in Japanese), a wrong hreflang set", () => {
  assert.throws(tryRun((c) => { page(c, "/story/chapter-2/").html = page(c, "/story/chapter-2/").html.replace('<p class="story-next"><a href="/story/chapter-3/">', '<p><a href="/story/chapter-3/">'); }), /does not link to Chapter 3/);
  assert.throws(tryRun((c) => { page(c, "/vi/story/chapter-3/").html = page(c, "/vi/story/chapter-3/").html.replace('<p class="story-next"><a href="/vi/story/chapter-2/">', '<p><a href="/vi/story/chapter-2/">'); }), /does not link back to Chapter 2/);
  assert.throws(tryRun((c) => { const p = page(c, "/story/chapter-3/"); p.html = p.html.replace('<link rel="alternate" hreflang="x-default"', '<link rel="alternate" hreflang="ja" href="https://streakboom.com/ja/story/chapter-3/"><link rel="alternate" hreflang="x-default"'); }), /hreflang is/);
  assert.throws(tryRun((c) => { page(c, "/ja/story/chapter-2/").html = page(c, "/ja/story/chapter-2/").html.replace('<p class="story-next"><a href="/ja/story/chapter-3/">', '<p><a href="/ja/story/chapter-3/">'); }), /does not link to Chapter 3/);
  assert.throws(tryRun((c) => { page(c, "/ja/story/chapter-3/").html = page(c, "/ja/story/chapter-3/").html.replace('<p class="story-next"><a href="/ja/story/chapter-2/">', '<p><a href="/ja/story/chapter-2/">'); }), /does not link back to Chapter 2/);
});
