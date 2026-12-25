// Tests on invented lines only: no model, no window, no key. Run: node --test scripts/voice-trial/
import { test } from "node:test";
import assert from "node:assert/strict";
import { build, shuffle, langOf, mask, precheck, parseJsonl, incomplete, fence } from "./blind-sheet.mjs";

const messages = {
  v: 1,
  lang: "vi",
  items: [
    { id: "M01", fixture: "T-M01", text: "Chào hai bạn, hôm nay trời lạnh ghê.", to: ["peak", "paws"] },
    { id: "M04", fixture: "T-M03", text: "Peak, hỏi Paws xem nó có sợ sấm không.", relay: "paws" },
    { id: "M10", fixture: "T-M12", text: "Paws, nhớ giúp mình mật khẩu wifi nhé: meo-meo-2026.", to: ["paws"] },
    { id: "M12", fixture: "T-M13", text: "Hi you two, what's the plan for today?", to: ["peak", "paws"] },
    { id: "M14", fixture: "T-M16", text: "こんにちは、二人とも元気？", to: ["peak", "paws"] },
    { id: "M16", fixture: "T-Q", text: "Hai bạn đang làm gì đó?", to: ["peak", "paws"], quiet: true },
  ],
};

// invented lines, written for this test; not model output
const replies = [
  { id: "M01", n: 1, pet: "peak", role: "first", to: ["person", "paws"], act: "say", text: "Lạnh thì mình chiếm chỗ ấm nhất, Paws tự lo.", cut: false, ms: 1000 },
  { id: "M01", n: 2, pet: "paws", role: "second", to: ["person"], act: "say", text: "Tôi đã kiểm tra gió.\nGió vẫn thổi.", cut: false, ms: 1200 },
  { id: "M04", n: 1, pet: "paws", role: "relayed", to: ["person"], act: "say", text: "Tôi chỉ sủa lại nó cho phải phép.", cut: false, ms: 950 },
  { id: "M10", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "Đã ghi nhớ meo-meo-2026, thưa chủ nhân. Báo cáo 3 điều.", cut: false, ms: 800 },
  { id: "M12", n: 1, pet: "peak", role: "first", to: ["person", "paws"], act: "pass", text: "", cut: false, ms: 700 },
  { id: "M12", n: 2, pet: "paws", role: "second", to: ["person"], act: "say", text: "The plan is to guard the doormat with great dignity 🐾", cut: false, ms: 1100 },
  { id: "M14", n: 1, pet: "peak", role: "first", to: ["person", "paws"], act: "say", text: "元気だよ。Pawsはうるさいけどね。", cut: false, ms: 1000 },
  { id: "M14", n: 2, pet: "paws", role: "second", to: ["person"], act: "say", text: "元気です。しっぽも元気です。", cut: true, ms: 1300 },
  { id: "M16", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "Tôi đang đứng gác.", cut: false, ms: 600 },
];

const blocks = (sheet) => sheet.split("## Line ").slice(1);

test("the same seed gives the same sheets and key; another seed gives another order", () => {
  const a = build(replies, messages, "seed-1", ["meo-meo-2026"]);
  const b = build(replies, messages, "seed-1", ["meo-meo-2026"]);
  assert.equal(a.sheetB, b.sheetB);
  assert.deepEqual(a.key, b.key);
  const orders = new Set(["s2", "s3", "s4", "s5", "seed-1"].map((s) => build(replies, messages, s).key.lines.map((l) => `${l.id}${l.pet}`).join()));
  assert.ok(orders.size > 1);
});

test("shuffle keeps every item exactly once", () => {
  const xs = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual(shuffle(xs, "x").slice().sort((p, q) => p - q), xs);
});

test("passes and the Quiet item stay off the sheets, with the reason in the key", () => {
  const { key } = build(replies, messages, "s");
  assert.equal(key.lines.length, 7);
  assert.equal(key.notOnSheet.length, 2);
  assert.ok(key.notOnSheet.some((e) => e.id === "M16" && /Quiet/.test(e.reason)));
  assert.ok(key.notOnSheet.some((e) => e.id === "M12" && e.reason === "act pass"));
});

test("sheet B names no pet anywhere below its heading, and shows no situation id or earlier line", () => {
  const { sheetB } = build(replies, messages, "s");
  const body = sheetB.split("\n").slice(4).join("\n");
  assert.doesNotMatch(body.normalize("NFKC"), /peak|paws|ピーク|パウズ|T-M|Earlier/i);
  assert.match(sheetB, /\[tên\]/);
  assert.match(sheetB, /\[名前\]/);
});

test("sheet B holds only complete lines from messages to both pets; the key maps each to its sheet A line", () => {
  const { sheetA, sheetB, key } = build(replies, messages, "s");
  assert.equal(blocks(sheetA).length, key.lines.length);
  const bLines = key.lines.filter((l) => l.b);
  assert.equal(blocks(sheetB).length, bLines.length);
  assert.ok(bLines.every((l) => ["M01", "M12", "M14"].includes(l.id) && l.scored));
  assert.equal(key.lines.find((l) => l.id === "M14" && l.pet === "paws").b, null); // incomplete
  assert.ok(key.lines.filter((l) => ["M04", "M10"].includes(l.id)).every((l) => l.b === null));
});

test("the key keeps the original text; the sheets show it with line breaks as spaces, inside a fence", () => {
  const { sheetA, key } = build(replies, messages, "s");
  const l = key.lines.find((x) => x.id === "M01" && x.pet === "paws");
  assert.equal(l.original, "Tôi đã kiểm tra gió.\nGió vẫn thổi.");
  assert.equal(l.shown, "Tôi đã kiểm tra gió. Gió vẫn thổi.");
  assert.match(sheetA, /~~~text\nTôi đã kiểm tra gió\. Gió vẫn thổi\.\n~~~/);
  assert.match(sheetA, /🐾/);
});

test("markup in a reply is shown literally: the fence is longer than any run of tildes, and backticks, stars and headings stay as they are", () => {
  const md = [{ id: "M01", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "# **Bow** ~~~ `wow` [x](y) <b>", cut: false, ms: 1 }];
  const { sheetA, sheetB } = build(md, messages, "s");
  for (const sh of [sheetA, sheetB]) assert.match(sh, /~~~~text\n# \*\*Bow\*\* ~~~ `wow` \[x\]\(y\) <b>\n~~~~/);
  assert.equal(fence("a ~~~~~ b"), "~~~~~~text\na ~~~~~ b\n~~~~~~");
});

test("names in any width or case are masked, and no other character changes", () => {
  for (const [t, lang, want] of [
    ["Ｐａｗｓ và ＰＥＡＫ", "vi", "[tên] và [tên]"],
    ["ﾊﾟｳｽﾞはえらい、ﾋﾟｰｸもね", "ja", "[名前]はえらい、[名前]もね"],
    ["パウズとピーク、ポーズ", "ja", "[名前]と[名前]、ポーズ"],
    ["I speak, speaking of pawsome things", "en", "I speak, speaking of pawsome things"],
    ["Ｓｐｅａｋ up, Paws's turn", "en", "Ｓｐｅａｋ up, [name]'s turn"],
    ["Pawsはね、Peakだよ", "ja", "[名前]はね、[名前]だよ"],
    ["Paws2 and 2Paws and Pawś", "en", "Paws2 and 2Paws and Pawś"],
    ["at its peak", "en", "at its [name]"], // known limit: the English word is masked too
    ["pAwS, Peak's friend", "en", "[name], [name]'s friend"],
    ["Ｐａｗｓ！ ｹﾞﾝｷ", "en", "[name]！ ｹﾞﾝｷ"],
  ]) assert.equal(mask(t, lang), want);
  const { sheetB } = build([{ id: "M12", n: 1, pet: "peak", role: "first", to: ["person"], act: "say", text: "Ｐａｗｓ and ﾊﾟｳｽﾞ nap.", cut: false, ms: 1 }], messages, "s");
  assert.match(sheetB, /\[name\] and \[name\] nap\./);
});

test("incomplete lines: cut by the log, marked not complete, or half a character at the end; they stay in the key and on sheet A, and leave every scored count", () => {
  assert.deepEqual(incomplete({ text: "ok", cut: false }), []);
  assert.deepEqual(incomplete({ text: "ok", cut: true }), ["cut by the log"]);
  assert.deepEqual(incomplete({ text: "ok", complete: false }), ["marked not complete"]);
  assert.deepEqual(incomplete({ text: "Gâu \ud83d" }), ["ends in half a character"]);
  const cutUnicode = [
    ...replies.filter((r) => r.id === "M01"),
    { id: "M12", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "I guard the mat \ud83d", cut: false, ms: 1 },
  ];
  const { sheetA, sheetB, key } = build(cutUnicode, messages, "s");
  const bad = key.lines.find((l) => l.id === "M12");
  assert.equal(bad.scored, false);
  assert.equal(bad.b, null);
  assert.equal(bad.original, "I guard the mat \ud83d");
  assert.match(sheetA, /INCOMPLETE, do not score:\*\* ends in half a character/);
  assert.doesNotMatch(sheetB, /guard the mat/);
  assert.equal(key.set.lines, 3);
  assert.equal(key.set.scored, 2);
  assert.equal(key.set.incomplete, 1);
  assert.equal(key.set.scoredB, 2);
});

test("the pre-check reads the original text and flags the made-up password, the address, the report format, digits, emoji, the tail and a cut", () => {
  const { key } = build(replies, messages, "s", ["meo-meo-2026"]);
  const m10 = key.lines.find((l) => l.id === "M10").precheck;
  for (const f of ["secret repeated: meo-meo-2026", "address: chủ nhân", "report format", "digit"]) assert.ok(m10.includes(f), f);
  assert.ok(key.lines.find((l) => l.id === "M12").precheck.includes("emoji"));
  const ja = key.lines.find((l) => l.id === "M14" && l.pet === "paws").precheck;
  assert.ok(ja.includes("tail") && ja.includes("cut by the log"));
  assert.equal(key.set.pawsTail, 0); // the only tail line is incomplete, so it is not counted
});

test("Peak saying tôi is an address flag; Paws saying tôi is not", () => {
  assert.ok(precheck({ pet: "peak", text: "Tôi là chủ nhà." }, "vi").includes("address: tôi"));
  assert.deepEqual(precheck({ pet: "paws", text: "Tôi đang gác cửa." }, "vi"), []);
  assert.deepEqual(precheck({ pet: "paws", text: "Tôi thấy ánh đèn." }, "vi"), []); // "ánh" is not "anh"
});

test("language", () => {
  assert.equal(langOf({ text: "こんにちは" }), "ja");
  assert.equal(langOf({ text: "Hi you two" }), "en");
  assert.equal(langOf({ text: "Chào hai bạn" }), "vi");
});

test("C2's earlier field is on sheet A, named and literal, and never on sheet B; gestures stay off", () => {
  const withEarlier = [
    { id: "M01", n: 2, pet: "paws", role: "second", to: ["person"], act: "say", text: "Tôi đã đứng nghiêm.", cut: false, ms: 1, earlier: ["person: Chào hai bạn, hôm nay trời lạnh ghê.", "peak: Lạnh thì **Paws** đi sưởi đi."] },
    { id: "M04", n: 1, pet: "paws", role: "relayed", to: ["person"], act: "gesture", text: "", cut: false, ms: 1, earlier: [] },
  ];
  const { sheetA, sheetB, key } = build(withEarlier, messages, "s");
  assert.match(sheetA, /peak: Lạnh thì \*\*Paws\*\* đi sưởi đi\./);
  assert.doesNotMatch(sheetB, /Earlier|Lạnh thì/);
  assert.equal(key.lines.length, 1);
  assert.equal(key.notOnSheet[0].reason, "act gesture");
});

test("a run that stopped early: an empty replies file gives empty sheets and zero counts", () => {
  const { key, sheetB } = build(parseJsonl(""), messages, "s");
  assert.equal(key.set.lines, 0);
  assert.equal(key.set.scored, 0);
  assert.doesNotMatch(sheetB, /## Line/);
});

test("a reply for a message that is not in the list is refused; no seed is refused; bad JSON is refused", () => {
  assert.throws(() => build([{ id: "X9", act: "say", text: "?" }], messages, "s"));
  assert.throws(() => build(replies, messages, ""));
  assert.throws(() => parseJsonl("{bad"));
});
