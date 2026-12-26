// The privacy page in two layers (ADR-0210): a shorter text must not lose who receives something, what is on unless switched off, or how to
// switch it off. Each is looked up in every language, in what is seen at once or, where marked "folded", anywhere on the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";

const dir = mkdtempSync(join(tmpdir(), "privacy-"));
const built = build({ out: join(dir, "_site"), weather: true });
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

const PATH = { en: "/privacy/", vi: "/vi/privacy/", ja: "/ja/privacy/" };
const html = (lang) => built.pages.find((p) => p.path === PATH[lang]).html.match(/<article[\s\S]*<\/article>/)[0];
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const all = (lang) => text(html(lang));
const seen = (lang) => text(html(lang).replace(/<details>[\s\S]*?<\/details>/g, ""));

const RECEIVERS = {
  en: ["GitHub", "AI provider", "Cloudflare", "Microsoft (Clarity)", "Sticker counter", "MET Norway"],
  vi: ["GitHub", "nhà cung cấp AI", "Cloudflare", "Microsoft (Clarity)", "Bộ đếm sticker", "MET Norway"],
  ja: ["GitHub", "AI提供元", "Cloudflare", "Microsoft（Clarity）", "ステッカーのカウンター", "MET Norway"],
};
test("every receiver is named in what is seen at once", () => {
  for (const [lang, names] of Object.entries(RECEIVERS)) for (const name of names) assert.ok(seen(lang).includes(name), `${lang}: ${name}`);
});

// [what, seen at once, en, vi, ja]
const SAID = [
  ["usage stats are off until switched on", true, "Off by default", "Mặc định tắt", "初期設定はオフです"],
  ["the picture of windows is on", true, "on by default", "bật sẵn", "初期設定でオン"],
  ["the picture of windows: where it is switched off", true, "Settings, Privacy", "Cài đặt, Riêng tư", "設定の「プライバシー」でオフ"],
  ["what Peak remembers: where to delete or switch off", true, "Settings, Memory", "Cài đặt, Bộ nhớ", "設定の「記憶」"],
  ["unprompted lines: Quiet mode stops them", true, "Quiet mode stops this", "chế độ Yên tĩnh dừng việc này", "おやすみモードで止まります"],
  ["the key: where it is removed", true, "Remove key", "Xóa key", "キーを削除"],
  ["update checks can be refused (the manual button still asks)", true, "With Don't check, it does not check by itself", "Chọn Không kiểm tra thì app không tự kiểm tra", "「確認しない」を選ぶと自動では確かめません"],
  ["the data folder goes with a tick at uninstall", true, "Delete the application data", "Delete the application data", "Delete the application data"],
  ["Clarity: when it does not run", true, "Never with Do Not Track or Global Privacy Control", "Không bao giờ khi có Do Not Track hay Global Privacy Control", "Do Not TrackやGlobal Privacy Controlがあるとき"],
  ["remembering things from chats is on: in what is seen, because it sends something (ADR-0210)", true, "memory switch is on (it is by default)", "công tắc ghi nhớ đang bật (bật sẵn)", "記憶のスイッチがオン（初期設定でオン）"],
  ["uninstall: the box is not ticked", true, "not ticked by default", "không được đánh dấu sẵn", "初期状態ではチェックなし"],
  ["uninstall: the second data folder", true, "%LOCALAPPDATA%\\com.streakboom.app", "%LOCALAPPDATA%\\com.streakboom.app", "%LOCALAPPDATA%\\com.streakboom.app"],
  ["uninstall: the keys stay, one per brain", true, "for each brain you gave a key", "cho từng bộ não bạn đã nhập khóa", "キーを入れた脳みそごとに"],
  ["remembering things from chats is on", false, "is on by default", "bật sẵn", "初期設定でオンです"],
  ["with no key entered or stored nothing goes to a provider", true, "With no key entered or stored", "Khi chưa nhập hay lưu khóa nào", "キーを入力も保存もしていなければ"],
  ["a typed key is used before it is saved", false, "before saving it", "trước khi lưu", "保存する前に"],
  ["the name goes even with memory off", false, "even with the memory switch off", "kể cả khi công tắc ghi nhớ tắt", "記憶のスイッチがオフでも"],
  ["a day being asked about goes whatever the switch", false, "whatever the switch", "dù công tắc bật hay tắt", "スイッチに関係なく"],
  ["the update check asks first", false, "Ask me", "Hỏi tôi", "先に聞く"],
  ["the line after a fall: where it is switched off", false, "Settings, Brain", "Cài đặt, Bộ não", "設定の「脳みそ」"],
  ["the visit count runs whatever Do Not Track says", false, "also when the browser sends Do Not Track", "kể cả khi trình duyệt gửi Do Not Track", "Do Not Trackを送っていても"],
];
test("each default and each way to switch something off is said in all three languages", () => {
  for (const [what, atOnce, ...words] of SAID) ["en", "vi", "ja"].forEach((lang, i) => assert.ok((atOnce ? seen : all)(lang).includes(words[i]), `${lang}: ${what}`));
});

test("the fold is real, the anchors are on the sections, and the page has no script of its own", () => {
  for (const lang of Object.keys(PATH)) {
    const page = html(lang);
    assert.deepEqual([...page.matchAll(/<section id="([a-z]+)">/g)].map((m) => m[1]), ["promises", "keys", "ai", "memory", "stats", "senses", "files", "updates", "website", "live"], lang);
    assert.equal((page.match(/<details>/g) || []).length, 8, lang);
    assert.ok(seen(lang).length < all(lang).length * 0.65, lang);
    assert.doesNotMatch(page, /<details[^>]*id=|<script/, lang);
    assert.doesNotMatch(all(lang), /Groq|paws-api-key|\*\*|\*\(/, lang);
  }
});

// The site's own words only: the released notes of 0.12.0 in CHANGELOG.md, shown on the home and changelog pages, are history and stay.
test("Paws is named as a dog who visits Peak, never as Peak's (ADR-0130, its addendum)", () => {
  for (const file of ["../../site/strings.mjs", "../../site/comic.mjs", "./files.mjs"]) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), "utf8"), /Peak['’]s dog|chó của Peak|Peakの犬/, file);
});
