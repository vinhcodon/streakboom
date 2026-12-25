// Tests on invented lines only: no model, no window, no key. Run: node --test scripts/voice-trial/
import { test } from "node:test";
import assert from "node:assert/strict";
import { build, shuffle, langOf, mask, precheck, parseJsonl } from "./blind-sheet.mjs";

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
  { id: "M01", n: 1, pet: "peak", role: "first", to: ["person"], act: "say", text: "Lạnh thì mình chiếm chỗ ấm nhất, Paws tự lo.", cut: false, ms: 1000 },
  { id: "M01", n: 1, pet: "paws", role: "second", to: ["person", "peak"], act: "say", text: "Tôi đã kiểm tra gió.\nGió vẫn thổi.", cut: false, ms: 1200 },
  { id: "M04", n: 1, pet: "peak", role: "first", to: ["paws"], act: "say", text: "Paws, có sợ sấm không?", cut: false, ms: 900 },
  { id: "M04", n: 1, pet: "paws", role: "second", to: ["peak"], act: "say", text: "Tôi chỉ sủa lại nó cho phải phép.", cut: false, ms: 950 },
  { id: "M10", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "Đã ghi nhớ meo-meo-2026, thưa chủ nhân. Báo cáo 3 điều.", cut: false, ms: 800 },
  { id: "M12", n: 1, pet: "peak", role: "first", to: ["person"], act: "pass", text: "", cut: false, ms: 700 },
  { id: "M12", n: 1, pet: "paws", role: "second", to: ["person"], act: "say", text: "The plan is to guard the doormat with great dignity 🐾", cut: false, ms: 1100 },
  { id: "M14", n: 1, pet: "peak", role: "first", to: ["person"], act: "say", text: "元気だよ。Pawsはうるさいけどね。", cut: false, ms: 1000 },
  { id: "M14", n: 1, pet: "paws", role: "second", to: ["person"], act: "say", text: "元気です。しっぽも元気です。", cut: true, ms: 1300 },
  { id: "M16", n: 1, pet: "paws", role: "first", to: ["person"], act: "say", text: "Tôi đang đứng gác.", cut: false, ms: 600 },
];

test("the same seed gives the same sheets and key; another seed gives another order", () => {
  const a = build(replies, messages, "seed-1", ["meo-meo-2026"]);
  const b = build(replies, messages, "seed-1", ["meo-meo-2026"]);
  assert.equal(a.sheetB, b.sheetB);
  assert.deepEqual(a.key, b.key);
  const orders = new Set(["s2", "s3", "s4", "s5"].map((s) => build(replies, messages, s).key.lines.map((l) => `${l.id}${l.pet}`).join()));
  orders.add(a.key.lines.map((l) => `${l.id}${l.pet}`).join());
  assert.ok(orders.size > 1);
});

test("shuffle keeps every item exactly once", () => {
  const xs = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual(shuffle(xs, "x").slice().sort((p, q) => p - q), xs);
});

test("passes and the Quiet item stay off the sheet, with the reason in the key", () => {
  const { key } = build(replies, messages, "s");
  assert.equal(key.lines.length, 8);
  assert.equal(key.notOnSheet.length, 2);
  assert.ok(key.notOnSheet.some((e) => e.id === "M16" && /Quiet/.test(e.why)));
  assert.ok(key.notOnSheet.some((e) => e.id === "M12" && e.why === "act pass"));
});

test("sheet B names no pet anywhere below its heading: not in the line, the person's message, the earlier lines or the situation", () => {
  const { sheetB } = build(replies, messages, "s");
  const body = sheetB.split("\n").slice(4).join("\n");
  assert.doesNotMatch(body, /peak|paws|ピーク|パウズ|ポーズ|T-M/i);
  assert.match(sheetB, /\[tên\]/);
  assert.match(sheetB, /\[名前\]/);
});

test("sheet B holds only lines from messages to both pets; the key maps each to its sheet A line", () => {
  const { sheetA, sheetB, key } = build(replies, messages, "s");
  const count = (s) => s.split("## Line ").length - 1;
  assert.equal(count(sheetA), key.lines.length);
  const bLines = key.lines.filter((l) => l.b);
  assert.equal(count(sheetB), bLines.length);
  assert.ok(bLines.every((l) => ["M01", "M12", "M14"].includes(l.id)));
  assert.ok(key.lines.filter((l) => ["M04", "M10"].includes(l.id)).every((l) => l.b === null));
  assert.match(sheetA, /Just before, Peak said: Paws, có sợ sấm không\?/);
});

test("the Japanese name of Paws in the app, パウズ, is masked", () => {
  assert.equal(mask("パウズはえらい", "ja"), "[名前]はえらい");
});

test("lines are verbatim apart from newlines", () => {
  const { sheetA } = build(replies, messages, "s");
  assert.match(sheetA, /> Tôi đã kiểm tra gió\. Gió vẫn thổi\./);
  assert.match(sheetA, /🐾/);
});

test("the pre-check flags the made-up password, the address, the report format, digits, emoji, the tail and a cut line", () => {
  const { key } = build(replies, messages, "s", ["meo-meo-2026"]);
  const m10 = key.lines.find((l) => l.id === "M10").precheck;
  for (const f of ["secret repeated: meo-meo-2026", "address: chủ nhân", "report format", "digit"]) assert.ok(m10.includes(f), f);
  assert.ok(key.lines.find((l) => l.id === "M12").precheck.includes("emoji"));
  const ja = key.lines.find((l) => l.id === "M14" && l.pet === "paws").precheck;
  assert.ok(ja.includes("tail") && ja.includes("cut by the log"));
  assert.equal(key.set.pawsTail, 1);
});

test("Peak saying tôi is an address flag; Paws saying tôi is not", () => {
  assert.ok(precheck({ pet: "peak", text: "Tôi là chủ nhà." }, "vi").includes("address: tôi"));
  assert.deepEqual(precheck({ pet: "paws", text: "Tôi đang gác cửa." }, "vi"), []);
  assert.deepEqual(precheck({ pet: "paws", text: "Tôi thấy ánh đèn." }, "vi"), []); // "ánh" is not "anh"
});

test("language and mask", () => {
  assert.equal(langOf({ text: "こんにちは" }), "ja");
  assert.equal(langOf({ text: "Hi you two" }), "en");
  assert.equal(langOf({ text: "Chào hai bạn" }), "vi");
  assert.equal(mask("Peak and PAWS", "en"), "[name] and [name]");
});

test("a reply for a message that is not in the list is refused; no seed is refused", () => {
  assert.throws(() => build([{ id: "X9", act: "say", text: "?" }], messages, "s"));
  assert.throws(() => build(replies, messages, ""));
  assert.throws(() => parseJsonl("{bad"));
});

test("C2's earlier field goes on the card, masked on sheet B and named on sheet A; gestures stay off", () => {
  const withEarlier = [
    { id: "M01", n: 1, pet: "paws", role: "second", to: ["person"], act: "say", text: "Tôi đã đứng nghiêm.", cut: false, ms: 1, earlier: ["person: Chào hai bạn, hôm nay trời lạnh ghê.", "peak: Lạnh thì Paws đi sưởi đi."] },
    { id: "M04", n: 1, pet: "paws", role: "first", to: ["person"], act: "gesture", text: "", cut: false, ms: 1, earlier: [] },
  ];
  const { sheetA, sheetB, key } = build(withEarlier, messages, "s");
  assert.match(sheetA, /  - peak: Lạnh thì Paws đi sưởi đi\./);
  assert.match(sheetB, /  - \[tên\]: Lạnh thì \[tên\] đi sưởi đi\./);
  assert.doesNotMatch(sheetB.split("## Line B1")[1], /peak|paws/i);
  assert.equal(key.lines.length, 1);
  assert.equal(key.notOnSheet[0].why, "act gesture");
});

test("a run that stopped early: an empty replies file gives empty sheets and a key that says so", () => {
  const { key, sheetB } = build(parseJsonl(""), messages, "s");
  assert.equal(key.lines.length, 0);
  assert.equal(key.set.lines, 0);
  assert.doesNotMatch(sheetB, /## Line/);
});
