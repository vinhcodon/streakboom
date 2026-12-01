// Run with: node --test src/lib/phrases.test.ts
// T2c (ADR-0165 point 5, ADR-0167 decision 3, ADR-0177): what invites Paws, the Japanese and unaccented forms, negatives and mentions, the bare repeat, the
// hint's words, and the page's own routing of an invitation (run with its native calls stubbed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { CALL_PARTICLES, addressees, foldAtPaws, isDuoCommand, isInvitation, parseDuoCommand, summons, typedCall } from "./duo-command.ts";
import { SendQueue } from "./send-queue.ts";
import { BOX_UI } from "./chatbox-ui.ts";
import { UI } from "./ui.ts";

const solo = { peak: true, paws: false };
const group = { peak: true, paws: true };
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0)); };

// ---------------------------------------------------------------- the 35 cases read before T2c (at f54a856), and now

/** [message, invited at f54a856, invites now] */
const TABLE: [string, boolean, boolean][] = [
  ["@paws", true, true], ["@Paws hi", true, true], ["  @PAWS hello", true, true], ["@ paws", false, false], ["@paws, what's up", true, true],
  ["hi @paws", false, false], ["＠Ｐａｗｓ", false, true], ["@paws_fan", false, false],
  ["gọi Paws", true, true], ["Gọi Paws ra", true, true], ["goi paws", false, true], ["gọi paws đi", true, true], ["gọi Paws vào đây", false, true],
  ["đừng gọi Paws", true, false], ["không gọi Paws đâu", true, false], ["gọi Peak và Paws", false, false], ["Paws ơi ra đây", true, false], ["mời Paws", true, false],
  ["call Paws", true, true], ["Call paws out", true, true], ["don't call Paws", true, false], ["never call paws", true, false], ["bring Paws", true, false],
  ["I'll call Paws later", true, false], ["paws come here", true, false], ["I like paws", false, false],
  ["Pawsを呼んで", true, true], ["Ｐａｗｓを呼んで", false, true], ["パウズを呼んで", false, true], ["Pawsを呼ばないで", true, false], ["Pawsは呼ばなくていい", true, false],
  ["Paws出てきて", true, false], ["send Paws in", false, false], ["Paws vào đi", false, false], ["gọi Paws ra chơi với mình nhé hôm nay trời đẹp quá", false, false],
];

test("ADR-0177: the 35 cases read before T2c, as they invite now (Paws not in the group)", () => {
  assert.equal(TABLE.length, 35);
  for (const [m, , now] of TABLE) assert.equal(isInvitation(m, solo), now, m);
});

// ---------------------------------------------------------------- the typed call: the whole message, small particles at most

test("ADR-0177 point 4: the typed call is the whole message, with the listed particles at most, in each language", () => {
  for (const base of ["gọi Paws", "goi Paws"]) {
    assert.ok(typedCall(base), base);
    for (const p of CALL_PARTICLES.vi) assert.ok(typedCall(`${base} ${p}`), `${base} ${p}`);
  }
  assert.ok(typedCall("gọi Paws ra đi nhé"), "particles combine");
  assert.ok(typedCall("call Paws"));
  for (const p of CALL_PARTICLES.en) assert.ok(typedCall(`call Paws ${p}`), `call Paws ${p}`);
  assert.ok(typedCall("please call Paws"));
  assert.ok(typedCall("Pawsを呼んで"));
  for (const p of CALL_PARTICLES.ja) assert.ok(typedCall(`Pawsを呼んで${p}`), `Pawsを呼んで${p}`);
  assert.ok(typedCall("Paws を 呼んで"), "spaces around を");
  for (const not of ["gọi Paws ra chơi", "gọi Paws giúp mình", "call Paws and Peak", "call Paws later", "call Paws?", "gọi Paws?", "Pawsを呼んで、遊ぼう", "call", "Paws", "gọiPaws"])
    assert.equal(typedCall(not), false, not);
});

test("ADR-0177 points 5 and 6: capitals, closing marks, unaccented Vietnamese, NFC, full-width characters and パウズ", () => {
  for (const m of ["GỌI PAWS", "Call PAWS!", "gọi Paws.", "goi paws ra", "Ｇｏｉ　Ｐａｗｓ", "ＣＡＬＬ　ｐａｗｓ", "Ｐａｗｓを呼んで！", "パウズを呼んでね", "Pawsを呼んで。"])
    assert.ok(typedCall(m), m);
  assert.ok(typedCall("gọi Paws"), "a decomposed diacritic (NFD) reads as composed");
  assert.deepEqual(summons("＠Ｐａｗｓ hi", solo), ["paws"]);
  assert.deepEqual(summons("@パウズ こんにちは", solo), ["paws"]);
  assert.deepEqual(summons("＠パウズ", solo), ["paws"]);
});

test("ADR-0165 and ADR-0177: @paws only at the start; negatives and mentions are ordinary messages", () => {
  for (const m of ["@ paws", "hi @paws", "đừng gọi Paws", "không gọi Paws", "chưa gọi Paws", "don't call Paws", "do not call Paws", "never call Paws", "Pawsを呼ばないで", "Pawsは呼ばなくていい", "I like Paws", "Paws là ai vậy?"]) {
    assert.equal(isInvitation(m, solo), false, m);
    assert.equal(isDuoCommand(m, true), false, `${m}: not a command either`);
  }
});

// ---------------------------------------------------------------- what is not changed: Peak's commands, sending in, the older Paws modes

test("caution (1): Peak's commands, sending a pet in and the older Paws modes are read as before; only calling Paws out is narrowed", () => {
  for (const m of ["gọi Peak ra", "call Peak out", "Peakを呼んで", "Peak vào đi", "send Peak in", "Paws vào đi", "send Paws in", "Pawsを戻して"]) {
    assert.ok(parseDuoCommand(m) !== null, m);
    assert.equal(isDuoCommand(m, true), true, `${m} is still a command with Paws in the chat`);
  }
  for (const m of ["mời Paws", "bring Paws", "Paws ơi ra đây", "paws come here", "Paws出てきて"]) {
    assert.equal(isDuoCommand(m, true), false, `${m}: an ordinary message with Paws as a chat member`);
    assert.equal(isDuoCommand(m, false), true, `${m}: unchanged for the older Paws modes`);
  }
  assert.equal(foldAtPaws("＠Ｐｅａｋ hi"), "＠Ｐｅａｋ hi", "Peak's full-width mention is not folded (not settled by ADR-0177)");
  assert.deepEqual(summons("@peak hi", { peak: false, paws: false }), ["peak"]);
});

// ---------------------------------------------------------------- with Paws in the group (decision 3, point 7)

test("ADR-0167 decision 3 and ADR-0177 point 7: with Paws in the group, a bare @paws or a typed call is an ordinary message to Paws; no invitation", () => {
  for (const m of ["@paws", "＠Ｐａｗｓ", "@パウズ", "gọi Paws", "goi paws", "call Paws", "Pawsを呼んで", "パウズを呼んで"]) {
    assert.equal(isInvitation(m, group), false, m);
    assert.deepEqual(addressees(m, group), ["paws"], `${m} goes to Paws`);
    assert.deepEqual(summons(m, group), [], `${m} calls nobody out`);
  }
  for (const m of ["gọi Paws vào đây", "goi paws vao day", "Ｇｏｉ　Ｐａｗｓ　ｖａｏ　ｄａｙ", "gọi Paws đây"]) {
    assert.equal(isInvitation(m, group), false, m);
    assert.deepEqual(addressees(m, group), ["paws"], `ADR-0178: ${m} with Paws in the group goes to Paws`);
  }
  assert.deepEqual(addressees("Paws vào đi", group), ["paws"], "a send-in command is addressed as before (it is acted on as a command first)");
});

// ---------------------------------------------------------------- the queue: the hold of ADR-0176 follows the narrowed rule

test("ADR-0176 with ADR-0177: a typed call in any settled form waits for Peak's line like an invitation; a negative or a wider wording goes as a plain message", async () => {
  for (const [m, held] of [["goi paws", true], ["Ｐａｗｓを呼んで", true], ["@パウズ hi", true], ["đừng gọi Paws", false], ["mời Paws", false], ["I'll call Paws later", false]] as const) {
    let reading = true;
    let release: () => void = () => {};
    const sent: string[] = [];
    const q = new SendQueue(async (t) => { sent.push(t); }, async () => {}, () => {},
      { holds: (t) => isInvitation(t, solo), delivering: () => reading, delivered: () => new Promise<void>((r) => { release = () => { reading = false; r(); }; }) });
    q.send(m, 0);
    await flush();
    assert.deepEqual(sent, held ? [] : [m], `${m}: ${held ? "held" : "goes"}`);
    release();
    await flush();
    assert.deepEqual(sent, [m]);
  }
});

// ---------------------------------------------------------------- the page's own routing (tryDuoFromChat as written), its calls stubbed

function pageRouting() {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  const a = src.indexOf("  async function tryDuoFromChat(");
  const b = src.indexOf("  // The talk among the person, Peak and Paws", a);
  assert.ok(a > 0 && b > a, "tryDuoFromChat found");
  return stripTypeScriptTypes(src.slice(a, b));
}
async function route(text: string, pawsIn: boolean) {
  const ev: string[] = [];
  const code = `let duoOn = true, pawsMode = "chat", pawsOutNow = ${pawsIn};` + pageRouting() + "; return tryDuoFromChat;";
  const fn = new Function("initDuo", "parseCallMe", "answerInput", "lt", "parseDuoCommand", "typedCall", "refreshPawsOut", "enterChatVisit", "entries", "closePanel", "enter",
    "tuckPaws", "endEntry", "membership", "invoke", "talk", "dropPetLines", "soloWork", code)(
    async () => {}, () => null, () => {}, (l: string) => ev.push(`lt ${l}`), parseDuoCommand, typedCall, async () => {},
    async (t: string) => { ev.push(`ENTRY ${t}`); return { outcome: "committed", g: 1 }; }, { takeHeld: () => true }, () => {}, () => {},
    async () => { ev.push("TUCK paws"); return true; }, () => {}, {}, async (n: string, x: { target: string; act: string }) => { ev.push(`${n} ${x?.target} ${x?.act}`); return true; },
    { tucked() {} }, () => {}, { cancel() {} });
  const handled = await fn(text);
  return { handled, ev };
}

test("the page's own routing (tryDuoFromChat as written): who enters, what is an ordinary message, and what is unchanged", async () => {
  for (const m of ["goi paws", "gọi Paws ra nhé", "Ｐａｗｓを呼んで", "パウズを呼んで", "call Paws please", "gọi Paws vào đây"]) {
    const r = await route(m, false);
    assert.equal(r.handled, true, m);
    assert.ok(r.ev.includes(`ENTRY ${m}`), `${m} enters (${r.ev.join(" | ")})`);
  }
  for (const m of ["mời Paws", "đừng gọi Paws", "don't call Paws", "bring Paws", "Pawsを呼ばないで"]) {
    const r = await route(m, false);
    assert.equal(r.handled, false, `${m} is an ordinary message`);
    assert.ok(!r.ev.some((e) => e.startsWith("ENTRY") || e.startsWith("duo_command")), m);
  }
  for (const m of ["gọi Paws", "call Paws", "Pawsを呼んで", "mời Paws"]) {
    const r = await route(m, true);
    assert.equal(r.handled, false, `${m} with Paws in the group: an ordinary message (to Paws, by addressees)`);
    assert.deepEqual(r.ev, [], m);
  }
  for (const m of ["gọi Paws vào đây", "goi paws vao day", "Ｇｏｉ　Ｐａｗｓ　ｖａｏ　ｄａｙ", "gọi Paws đây", "gọi Paws vào đây nhé"]) {
    const into = await route(m, true);
    assert.equal(into.handled, false, `ADR-0178: ${m} with Paws in the group is an ordinary message`);
    assert.deepEqual(into.ev, [], `${m}: Paws is not sent in and nothing else happens`);
  }
  for (const m of ["Paws vào đi", "send Paws in", "Pawsを戻して"]) {
    const r = await route(m, true);
    assert.ok(r.handled && r.ev.includes("TUCK paws"), `${m}: sending Paws in is unchanged`);
  }
  const peak = await route("gọi Peak ra", false);
  assert.ok(peak.handled && peak.ev.includes("duo_command peak out"), "Peak's command is unchanged");
  const tuck = await route("Paws vào đi", true);
  assert.ok(tuck.handled && tuck.ev.includes("TUCK paws"), "sending Paws in is unchanged");
});

// ---------------------------------------------------------------- the hint: its words, where and when it shows

test("ADR-0177 point 3: the hint's words, exactly, in every language; the names are not translated", () => {
  assert.equal(BOX_UI.en.sayInvite, "Say something… or @Paws to invite Paws");
  assert.equal(BOX_UI.vi.sayInvite, "Nói gì đó đi… hoặc gõ @Paws để mời Paws");
  assert.equal(BOX_UI.ja.sayInvite, "なにか話しかけてね…@PawsでPawsも呼べるよ");
  assert.equal(UI.en.shortcutInvite, "To bring Paws into the chat, start a message with @Paws or type “call Paws”.");
  assert.equal(UI.vi.shortcutInvite, "Để rủ Paws vào trò chuyện, bắt đầu tin nhắn bằng @Paws hoặc gõ “gọi Paws”.");
  assert.equal(UI.ja.shortcutInvite, "Pawsをチャットに呼ぶには、メッセージを@Pawsで始めるか「Pawsを呼んで」と入力してね。");
});

test("ADR-0177 points 1 and 2: the box's empty field shows the hint while Paws is not in the group; the Shortcuts card, shown with the experiment only, has the line", () => {
  const box = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8");
  assert.ok(box.includes('const placeholder = $derived(!view.canChat ? t.noBrain : !anyOut ? t.bothResting : pawsMode === "chat" && !presence.paws ? t.sayInvite : t.say);'));
  assert.ok(box.includes('!isDuoCommand(text, pawsMode === "chat")'), "the box's filter reads the commands as ADR-0177 does");
  const settings = readFileSync(new URL("../routes/settings/+page.svelte", import.meta.url), "utf8");
  const card = settings.slice(settings.indexOf('{#if page === "general" && duoOn && keys}'));
  assert.ok(card.indexOf("{ui.shortcutsIntro}") > 0 && card.indexOf("{ui.shortcutInvite}") > card.indexOf("{ui.shortcutsIntro}"), "the line follows the card's introduction, inside the experiment-only card");
  const page = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(page.includes('!isDuoCommand(text, pawsMode === "chat")'), "the page's filter too");
});
