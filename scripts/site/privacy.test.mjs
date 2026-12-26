// The privacy page in two layers (ADR-0210): a shorter text must not lose who receives something, what is on unless switched off, or how to
// switch it off. Each is looked up in its own section and its own layer, in every language: a match somewhere else on the page does not count
// (Codex, 2026-12-27). The negative fixtures at the end show that the search fails when a disclosure is gone or sits in the wrong layer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";
import { siteBlock } from "./counting.mjs";

const dir = mkdtempSync(join(tmpdir(), "privacy-"));
const built = build({ out: join(dir, "_site"), weather: true });
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

const LANGS = ["en", "vi", "ja"];
const PATH = { en: "/privacy/", vi: "/vi/privacy/", ja: "/ja/privacy/" };
const html = (lang) => built.pages.find((p) => p.path === PATH[lang]).html.match(/<article[\s\S]*<\/article>/)[0];
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const FOLD = /<details>[\s\S]*?<\/details>/g;

/** The text of one layer of one section: "seen" at once, or "fold". "lead" is the opening paragraph. */
function layer(page, id, which) {
  if (id === "lead") return text(page.match(/<p class="lead">([\s\S]*?)<\/p>/)[1]);
  const sec = page.match(new RegExp(`<section id="${id}">([\\s\\S]*?)</section>`))?.[1] ?? "";
  return text(which === "fold" ? (sec.match(FOLD) || []).join(" ") : sec.replace(FOLD, ""));
}

// [what, section, layer, en, vi, ja]
const SAID = [
  ["receiver: GitHub, before any key", "lead", "seen", "contacts only GitHub", "chỉ liên lạc với GitHub", "GitHubだけ"],
  ["receiver: GitHub, the updates", "updates", "seen", "from GitHub", "từ GitHub", "GitHubの"],
  ["receiver: the AI provider, the key", "keys", "seen", "sent only to the provider you chose", "chỉ được gửi tới nhà cung cấp bạn chọn", "選んだ提供元にだけ送られます"],
  ["receiver: a typed key reaches the provider before Connect", "keys", "seen", "Once you confirm your age and the key looks complete, it is checked with that provider, even before Connect.", "Khi bạn đã xác nhận tuổi và khóa trông đầy đủ, khóa được kiểm với nhà cung cấp đó, trước cả khi bấm Kết nối.", "年齢を確認し、キーが完全に見えたら、「つなぐ」を押す前でも、その提供元で確かめられます。"],
  ["receiver: Google, on the unpaid tier", "ai", "seen", "Google may read what you send", "Google có thể đọc những gì bạn gửi", "Googleが読むことがあります"],
  ["receiver: Cloudflare", "website", "seen", "Cloudflare", "Cloudflare", "Cloudflare"],
  ["receiver: Microsoft", "website", "seen", "Microsoft (Clarity)", "Microsoft (Clarity)", "Microsoft（Clarity）"],
  ["receiver: the sticker counter", "website", "seen", "Sticker counter", "Bộ đếm sticker", "ステッカーのカウンター"],
  ["receiver: MET Norway", "live", "seen", "MET Norway", "MET Norway", "MET Norway"],
  ["what goes with a reply", "ai", "seen", "the name you asked to be called", "tên bạn muốn được gọi", "呼んでほしい名前"],
  ["on by default: the memory switch", "ai", "seen", "That switch is on by default", "Công tắc này bật sẵn", "このスイッチは初期設定でオン"],
  ["the separate request that finds things to remember", "ai", "seen", "sends chat lines separately", "gửi riêng các câu chat", "発言を別に送ります"],
  ["on by default: the line after a fall", "ai", "seen", "including after a fall (on by default)", "kể cả sau một cú ngã (bật sẵn)", "落ちたあとのひとことも含みます（初期設定でオン）"],
  ["off: Quiet mode stops unprompted lines", "ai", "seen", "Quiet mode stops this", "chế độ yên lặng dừng việc này", "静かモードで止まります"],
  ["off: the line after a fall", "ai", "fold", "switched off in Settings, Brain", "tắt được trong Cài đặt, Bộ não", "設定の「脳みそ」でオフ"],
  ["off: the name, by emptying its field", "ai", "fold", "empty that field to stop it", "xóa ô đó thì không gửi nữa", "欄を空にすれば送られません"],
  ["off: the chat is emptied by /clear, not by ending a visit", "ai", "fold", "does not empty it", "không xóa chúng", "閉じても消えません"],
  ["Google's terms in Google's words", "ai", "fold", "not for consumer use", "không dành cho người tiêu dùng", "消費者向けではない"],
  ["the Connect greeting may try another model", "keys", "fold", "may try another", "có thể thử mô hình khác", "別のモデルを試すことがあります"],
  ["off: the key, where it is removed", "files", "seen", "Remove key", "Xóa key", "キーを削除"],
  ["off: the data folders, a tick at uninstall", "files", "seen", "not ticked by default", "không được đánh dấu sẵn", "初期状態ではチェックなし"],
  ["the second data folder", "files", "seen", "%LOCALAPPDATA%\\com.streakboom.app", "%LOCALAPPDATA%\\com.streakboom.app", "%LOCALAPPDATA%\\com.streakboom.app"],
  ["off: what Peak remembers", "memory", "seen", "Settings, Memory", "Cài đặt, Bộ nhớ", "設定の「記憶」"],
  ["what Forget everything keeps", "memory", "fold", "whether the one-time note about noted facts was shown", "đã hiện hay chưa", "一度だけの案内を見せたかどうか"],
  ["a separate Paws key stays after Remove key and uninstalling", "files", "fold", "neither Remove key nor uninstalling removes it", "cả Xóa key lẫn việc gỡ app đều không xóa nó", "「キーを削除」でもアンインストールでも消えません"],
  ["off by default: usage stats", "stats", "seen", "(off by default)", "(mặc định tắt)", "（初期設定はオフ）"],
  ["on by default: the picture of windows", "senses", "seen", "on by default", "bật sẵn", "初期設定でオン"],
  ["off: the picture of windows", "senses", "seen", "Settings, Privacy", "Cài đặt, Riêng tư", "設定の「プライバシー」でオフ"],
  ["the default of updates", "updates", "seen", "the default is Ask me", "mặc định là Hỏi tôi", "初期設定は「先に聞く」"],
  ["off: update checks, though the button still asks", "updates", "seen", "With Don't check, it does not check by itself", "Chọn Không kiểm tra thì app không tự kiểm tra", "「確認しない」を選ぶと自動では確かめません"],
  ["Clarity: when it does not run", "website", "seen", "Never with Do Not Track or Global Privacy Control", "Không bao giờ khi có Do Not Track hay Global Privacy Control", "Do Not TrackやGlobal Privacy Controlがあるとき"],
  ["the visit count runs whatever Do Not Track says", "website", "fold", "also when the browser sends Do Not Track", "kể cả khi trình duyệt gửi Do Not Track", "Do Not Trackを送っていても"],
];

/** What of the list is not where it belongs on this page. */
function missing(page, lang) {
  const i = 3 + LANGS.indexOf(lang);
  return SAID.filter((row) => !layer(page, row[1], row[2]).replace(/<br>/g, " ").includes(row[i])).map((row) => row[0]);
}

test("each receiver, each default and each way to switch something off is in its own section and layer, in all three languages", () => {
  for (const lang of LANGS) {
    // the headings carry "off by default" for the stats
    assert.deepEqual(missing(html(lang), lang), [], lang);
  }
});

test("negative fixtures: a bullet taken out, a default moved to the fold, a sentence moved to another section are each found", () => {
  for (const lang of LANGS) {
    const page = html(lang), i = 3 + LANGS.indexOf(lang);
    const row = (what) => SAID.find((r) => r[0] === what);
    const esc = (s) => s.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    // the whole bullet about the fall remark is gone
    const fall = row("off: the line after a fall")[i];
    const bullet = [...page.matchAll(/<li>[\s\S]*?<\/li>/g)].map((m) => m[0]).find((li) => text(li).includes(fall));
    assert.ok(bullet, lang);
    assert.ok(missing(page.replace(bullet, ""), lang).includes("off: the line after a fall"), lang + ": the bullet");
    // the default of updates moved out of sight
    const def = esc(row("the default of updates")[i]);
    const moved = page.replace(def, "").replace(/(<section id="updates">[\s\S]*?<ul>\n)/, `$1<li>${def}</li>\n`);
    assert.ok(missing(moved, lang).includes("the default of updates"), lang + ": the layer");
    // said, but under another section
    const call = esc(row("off: what Peak remembers")[i]);
    const elsewhere = page.replace(/<section id="memory">[\s\S]*?<\/section>/, (s) => s.split(call).join("")).replace('<section id="senses">', `<section id="senses">\n<p>${call}</p>`);
    assert.ok(missing(elsewhere, lang).includes("off: what Peak remembers"), lang + ": the section");
  }
});

test("negative fixture: the typed key sentence without its conditions is found", () => {
  const cut = { en: "Once you confirm your age and the key looks complete, ", vi: "Khi bạn đã xác nhận tuổi và khóa trông đầy đủ, ", ja: "年齢を確認し、キーが完全に見えたら、" };
  for (const lang of LANGS) {
    const page = html(lang);
    assert.ok(page.includes(cut[lang]), lang);
    assert.ok(missing(page.replace(cut[lang], ""), lang).includes("receiver: a typed key reaches the provider before Connect"), lang);
  }
});

test("Quiet mode is called what the app's tray calls it", () => {
  const ui = readFileSync(new URL("../../app/src/lib/ui.ts", import.meta.url), "utf8");
  const names = [...ui.matchAll(/^\s*trayQuiet: "([^"]+)",/gm)].map((m) => m[1]);
  assert.equal(names.length, 3, "en, vi, ja");
  LANGS.forEach((lang, i) => {
    const said = layer(html(lang), "ai", "seen").toLowerCase();
    assert.ok(said.includes(names[i].toLowerCase()), `${lang}: ${names[i]}`);
  });
  for (const [file, src] of SOURCES) assert.doesNotMatch(src, /(chế độ|bật) yên tĩnh|おやすみモード/i, file); // "yên tĩnh" alone is the ordinary word
});

test("where EU visitors are not counted, the Cloudflare row says only what every request reaches, and the fold says who is counted", () => {
  const measurement = { webAnalytics: "auto", excludeEu: true };
  for (const lang of LANGS) {
    const all = siteBlock(lang, { measurement }), eu = siteBlock(lang, { measurement: { ...measurement, excludeEu: false } });
    assert.notEqual(all.rows[0][1], eu.rows[0][1], lang + ": the switch changes the row");
    assert.ok(eu.rows[0][1].length > all.rows[0][1].length, lang + ": with everyone counted the row names the count");
    assert.doesNotMatch(all.rows[0][1], /cookie|Cookie/, lang);
    assert.ok(all.more.some((m) => /EU/.test(m)), lang);
  }
});

test("the fold is real, the anchors are on the sections, and the page has no script of its own", () => {
  for (const lang of LANGS) {
    const page = html(lang);
    assert.deepEqual([...page.matchAll(/<section id="([a-z]+)">/g)].map((m) => m[1]), ["promises", "keys", "ai", "memory", "stats", "senses", "files", "updates", "website", "live"], lang);
    assert.equal((page.match(/<details>/g) || []).length, 8, lang);
    assert.ok(text(page.replace(FOLD, "")).length < text(page).length * 0.65, lang);
    assert.doesNotMatch(page, /<details[^>]*id=|<script/, lang);
    assert.doesNotMatch(text(page), /Groq|paws-api-key|\*\*|\*\(/, lang);
  }
});

// The site's own words only: the released notes of 0.12.0 in CHANGELOG.md, shown on the home and changelog pages, are history and stay.
const SOURCES = ["../../site/strings.mjs", "../../site/comic.mjs", "./files.mjs"].map((f) => [f, readFileSync(new URL(f, import.meta.url), "utf8")]);

test("Paws is named as a dog who visits Peak, never as Peak's (ADR-0130, its addendum)", () => {
  for (const [file, src] of SOURCES) assert.doesNotMatch(src, /Peak['’]s dog|chó của Peak|Peakの犬/, file);
});

test("a free Gemini is not a selling point, and Google's terms are said where a brain is chosen (ADR-0212)", () => {
  for (const [file, src] of SOURCES) assert.doesNotMatch(src, /Gemini has a free tier|Gemini có gói miễn phí|Geminiには無料枠があ/, file);
  for (const [lang, path] of [["en", "/how-it-works/"], ["vi", "/vi/how-it-works/"], ["ja", "/ja/how-it-works/"]]) {
    const page = built.pages.find((p) => p.path === path).html;
    assert.match(page, /href="https:\/\/aistudio\.google\.com\/docs\/terms"/, lang);
    assert.match(text(page), /not for consumer use|không dành cho người tiêu dùng|消費者向けではない/, lang);
  }
});
