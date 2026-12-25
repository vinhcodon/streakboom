// Run with: node --test src/lib/phrases.test.ts
// T2c (ADR-0165 point 5, ADR-0167 decision 3, ADR-0177): what invites Paws, the Japanese and unaccented forms, negatives and mentions, the bare repeat, the
// hint's words, and the page's own routing of an invitation (run with its native calls stubbed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { CALL_PARTICLES, SEND_IN_PARTICLES, addressees, duoCommandFor, foldAtPaws, isDuoCommand, isInvitation, leadingMentions, parseDuoCommand, sendsPawsIn, summons, typedCall } from "./duo-command.ts";
import { SendQueue } from "./send-queue.ts";
import { BOX_UI } from "./chatbox-ui.ts";
import { UI } from "./ui.ts";

const solo = { peak: true, paws: false };
const group = { peak: true, paws: true };
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise<void>((r) => setTimeout(r, 0)); };

// ---------------------------------------------------------------- the 35 cases read before T2c (at f54a856), and now

/** [message, invited at f54a856, invites now] */
const TABLE: [string, boolean, boolean][] = [
  ["@paws", true, false], ["@Paws hi", true, false], ["  @PAWS hello", true, false], ["@ paws", false, false], ["@paws, what's up", true, false],
  ["hi @paws", false, false], ["＠Ｐａｗｓ", false, false], ["@paws_fan", false, false],
  ["gọi Paws", true, true], ["Gọi Paws ra", true, true], ["goi paws", false, true], ["gọi paws đi", true, true], ["gọi Paws vào đây", false, true],
  ["đừng gọi Paws", true, false], ["không gọi Paws đâu", true, false], ["gọi Peak và Paws", false, false], ["Paws ơi ra đây", true, false], ["mời Paws", true, true],
  ["call Paws", true, true], ["Call paws out", true, true], ["don't call Paws", true, false], ["never call paws", true, false], ["bring Paws", true, false],
  ["I'll call Paws later", true, false], ["paws come here", true, false], ["I like paws", false, false],
  ["Pawsを呼んで", true, true], ["Ｐａｗｓを呼んで", false, true], ["パウズを呼んで", false, true], ["Pawsを呼ばないで", true, false], ["Pawsは呼ばなくていい", true, false],
  ["Paws出てきて", true, false], ["send Paws in", false, false], ["Paws vào đi", false, false], ["gọi Paws ra chơi với mình nhé hôm nay trời đẹp quá", false, false],
];

test("ADR-0177 and ADR-0200 decisions 1 and 2b: the 35 cases read before T2c, as they invite now (Paws not in the group; @paws no longer invites, \"mời Paws\" does)", () => {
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
  for (const not of ["gọi Paws ra chơi", "Paws ơi", "hi Paws", "call Paws and Peak", "call Paws later", "call Paws?", "gọi Paws?", "Pawsを呼んで、遊ぼう", "call", "Paws", "gọiPaws"])
    assert.equal(typedCall(not), false, not);
});

test("ADR-0177 points 5 and 6: capitals, closing marks, unaccented Vietnamese, NFC, full-width characters and パウズ", () => {
  for (const m of ["GỌI PAWS", "Call PAWS!", "gọi Paws.", "goi paws ra", "Ｇｏｉ　Ｐａｗｓ", "ＣＡＬＬ　ｐａｗｓ", "Ｐａｗｓを呼んで！", "パウズを呼んでね", "Pawsを呼んで。"])
    assert.ok(typedCall(m), m);
  assert.ok(typedCall("gọi Paws"), "a decomposed diacritic (NFD) reads as composed");
  assert.deepEqual(leadingMentions("＠Ｐａｗｓ hi"), ["paws"]);
  assert.deepEqual(leadingMentions("@パウズ こんにちは"), ["paws"]);
  assert.deepEqual(leadingMentions("＠パウズ"), ["paws"]);
});

test("ADR-0165 and ADR-0177: @paws only at the start; negatives and mentions are ordinary messages", () => {
  for (const m of ["@ paws", "hi @paws", "đừng gọi Paws", "không gọi Paws", "chưa gọi Paws", "don't call Paws", "do not call Paws", "never call Paws", "Pawsを呼ばないで", "Pawsは呼ばなくていい", "I like Paws", "Paws là ai vậy?"]) {
    assert.equal(isInvitation(m, solo), false, m);
    assert.equal(isDuoCommand(m, true), false, `${m}: not a command either`);
  }
});

// ---------------------------------------------------------------- what is not changed: Peak's commands, sending in, the older Paws modes

test("caution (1): Peak's commands, sending a pet in and the older Paws modes are read as before; only calling Paws out is narrowed", () => {
  for (const m of ["gọi Peak ra", "call Peak out", "Peakを呼んで", "Peak vào đi", "send Peak in", "Paws về đi", "send Paws away", "Pawsしまって"]) {
    assert.ok(parseDuoCommand(m) !== null, m);
    assert.equal(isDuoCommand(m, true), true, `${m} is still a command with Paws in the chat`);
  }
  // C4's copy section 1a (Vinh, 2026-12-23): a wording that reads as coming in no longer sends Paws home in the chat mode; the older modes are unchanged
  for (const m of ["Paws vào đi", "send Paws in", "Paws戻って", "Paws入って"]) {
    assert.ok(parseDuoCommand(m) !== null, `${m}: the older Paws modes`);
    assert.equal(isDuoCommand(m, true), false, `${m}: an ordinary message with Paws as a chat member`);
  }
  // ADR-0179: a send-in that is not one of the listed wordings is said with Paws as a chat member, and is unchanged for the older modes
  assert.equal(isDuoCommand("Pawsを戻して", true), false);
  assert.equal(isDuoCommand("Pawsを戻して", false), true);
  for (const m of ["bring Paws", "Paws ơi ra đây", "paws come here", "Paws出てきて"]) {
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
  for (const [m, held] of [["goi paws", true], ["Ｐａｗｓを呼んで", true], ["@パウズ hi", false], ["đừng gọi Paws", false], ["mời Paws", true], ["I'll call Paws later", false]] as const) {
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
  const fn = new Function("initDuo", "parseCallMe", "answerInput", "lt", "parseDuoCommand", "duoCommandFor", "typedCall", "refreshPawsOut", "enterChatVisit", "entries", "closePanel", "enter",
    "tuckPaws", "endEntry", "membership", "invoke", "talk", "dropPetLines", "soloWork", "invitePaws", "sendPawsHome", code)(
    async () => {}, () => null, () => {}, (l: string) => ev.push(`lt ${l}`), parseDuoCommand, duoCommandFor, typedCall, async () => {},
    async (t: string) => { ev.push(`ENTRY ${t}`); return { outcome: "committed", g: 1 }; }, { takeHeld: () => true }, () => {}, () => {},
    async () => { ev.push("TUCK paws"); return true; }, () => {}, {}, async (n: string, x: { target: string; act: string }) => { ev.push(`${n} ${x?.target} ${x?.act}`); return true; },
    { tucked() {} }, () => {}, { cancel() {} },
    async (_source: string, words: string) => { ev.push(`ENTRY ${words}`); return "entered"; }, async () => { ev.push("TUCK paws"); return "left"; });
  const handled = await fn(text);
  return { handled, ev };
}

test("the page's own routing (tryDuoFromChat as written): who enters, what is an ordinary message, and what is unchanged", async () => {
  for (const m of ["goi paws", "gọi Paws ra nhé", "Ｐａｗｓを呼んで", "パウズを呼んで", "call Paws please", "gọi Paws vào đây", "mời Paws"]) {
    const r = await route(m, false);
    assert.equal(r.handled, true, m);
    assert.ok(r.ev.includes(`ENTRY ${m}`), `${m} enters (${r.ev.join(" | ")})`);
  }
  for (const m of ["Paws ơi", "đừng gọi Paws", "don't call Paws", "bring Paws", "Pawsを呼ばないで"]) {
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
  for (const m of ["Paws về đi", "send Paws home", "Pawsしまって"]) {
    const r = await route(m, true);
    assert.ok(r.handled && r.ev.includes("TUCK paws"), `${m}: sending Paws home (C4's copy section 1a)`);
  }
  const peak = await route("gọi Peak ra", false);
  assert.ok(peak.handled && peak.ev.includes("duo_command peak out"), "Peak's command is unchanged");
  const tuck = await route("Paws về đi", true);
  assert.ok(tuck.handled && tuck.ev.includes("TUCK paws"), "sending Paws in is unchanged");
});

// ---------------------------------------------------------------- ADR-0179: the send-in is the whole message, and a leading @paws is never a command

/** What the page did with a message (Paws not in the group, then in): TUCK sends Paws in, ENTRY enters through the typed call, MENTION is said and invites
 *  through the leading `@paws` (tryTalkFromChat, by `summons`), SAID is said, PEAK is Peak's command. */
async function outcome(text: string, pawsIn: boolean): Promise<string> {
  const r = await route(text, pawsIn);
  if (r.ev.includes("TUCK paws")) return "TUCK";
  if (r.ev.some((e) => e.startsWith("ENTRY"))) return "ENTRY";
  if (r.ev.some((e) => e.startsWith("duo_command peak"))) return "PEAK";
  assert.equal(r.handled, false, `${text}: handled with no effect (${r.ev.join(" | ")})`);
  return summons(text, { peak: true, paws: pawsIn }).includes("paws") ? "MENTION" : "SAID"; // ADR-0200: never MENTION now
}
/** [message, at f659444 with Paws not in, and in; now with Paws not in, and in]; the 50 wordings of the review, then 8 more */
const SEND_IN_TABLE: [string, string, string, string, string][] = [
  ["Paws vào đi", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws vào", "TUCK", "TUCK", "SAID", "SAID"],
  ["paws vao di", "SAID", "SAID", "SAID", "SAID"],
  ["cất Paws đi", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws đi ngủ đi", "SAID", "SAID", "TUCK", "TUCK"],
  ["Paws nghỉ đi", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws về nhà đi", "SAID", "SAID", "TUCK", "TUCK"],
  ["Paws về đi", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws go in", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws go back in", "TUCK", "TUCK", "SAID", "SAID"],
  ["send Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["bring Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["put Paws away", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["tuck Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws go away", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["take Paws away", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws戻って", "TUCK", "TUCK", "SAID", "SAID"],
  ["Pawsしまって", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws引っ込んで", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["Paws入って", "TUCK", "TUCK", "SAID", "SAID"],
  ["Pawsお休み", "TUCK", "TUCK", "TUCK", "TUCK"],
  ["đừng cho Paws vào", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws đừng vào", "TUCK", "TUCK", "SAID", "SAID"],
  ["không cất Paws", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws vào đi được không?", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws có muốn vào không", "TUCK", "TUCK", "SAID", "SAID"],
  ["sao Paws vào rồi", "TUCK", "TUCK", "SAID", "SAID"],
  ["don't send Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["don't tuck Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["should Paws go in?", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws won't go back in", "TUCK", "TUCK", "SAID", "SAID"],
  ["I'll put Paws away later", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws戻らないで", "TUCK", "TUCK", "SAID", "SAID"],
  ["Pawsしまわないで", "SAID", "SAID", "SAID", "SAID"],
  ["Paws戻る?", "TUCK", "TUCK", "SAID", "SAID"],
  ["gọi Paws vào đây", "ENTRY", "SAID", "ENTRY", "SAID"],
  ["đừng gọi Paws vào đây", "TUCK", "TUCK", "SAID", "SAID"],
  ["không gọi Paws vào đây", "TUCK", "TUCK", "SAID", "SAID"],
  ["tôi sẽ gọi Paws vào đây sau", "TUCK", "TUCK", "SAID", "SAID"],
  ["gọi Paws vào đây?", "TUCK", "TUCK", "SAID", "SAID"],
  ["bring Paws in here", "TUCK", "TUCK", "SAID", "SAID"],
  ["call Paws in", "SAID", "SAID", "ENTRY", "SAID"],
  ["don't call Paws in", "SAID", "SAID", "SAID", "SAID"],
  ["@paws vào đây", "TUCK", "TUCK", "SAID", "SAID"],
  ["@paws vào đi", "TUCK", "TUCK", "SAID", "SAID"],
  ["@paws go in", "TUCK", "TUCK", "SAID", "SAID"],
  ["@paws vào nhà chơi nha", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws ơi vào đây chơi", "TUCK", "TUCK", "SAID", "SAID"],
  ["Peak vào đi", "PEAK", "PEAK", "PEAK", "PEAK"],
  ["đừng cất Peak", "PEAK", "PEAK", "PEAK", "PEAK"],
  ["Peak go in", "PEAK", "PEAK", "PEAK", "PEAK"],
  ["Paws vào đây", "TUCK", "TUCK", "SAID", "SAID"],
  ["Pawsを戻して", "TUCK", "TUCK", "SAID", "SAID"],
  ["Ｐａｗｓ　ｖａｏ　ｄｉ", "SAID", "SAID", "SAID", "SAID"],
  ["パウズ戻ってね", "SAID", "SAID", "SAID", "SAID"],
  ["Paws vào đi, Peak ở lại", "SAID", "SAID", "SAID", "SAID"],
  ["please send Paws in", "TUCK", "TUCK", "SAID", "SAID"],
  ["Paws vào đi?", "TUCK", "TUCK", "SAID", "SAID"],
  // C4's copy section 1a (Vinh, 2026-12-23): the four home-going wordings, and what must not match
  ["Paws go home", "SAID", "SAID", "TUCK", "TUCK"],
  ["send Paws home please", "SAID", "SAID", "TUCK", "TUCK"],
  ["see Paws out", "SAID", "SAID", "TUCK", "TUCK"],
  ["Paws帰ってね", "SAID", "SAID", "TUCK", "TUCK"],
  ["Paws go home?", "SAID", "SAID", "SAID", "SAID"],
  ["Paws went home", "SAID", "SAID", "SAID", "SAID"],
  ["don't send Paws home", "SAID", "SAID", "SAID", "SAID"],
  ["Pawsを帰して", "SAID", "SAID", "SAID", "SAID"],
];

test("ADR-0179 and C4's copy section 1a: the page's own routing of 66 wordings, before (f659444) and now, with Paws not in the group and in", async () => {
  for (const [m, , , absent, present] of SEND_IN_TABLE) {
    assert.equal(await outcome(m, false), absent, `${m}, Paws not in the group`);
    assert.equal(await outcome(m, true), present, `${m}, Paws in the group`);
  }
  // Codex's cases: a negative, a mention of a call, a question, a leading @paws: no entry and no tuck, or an entry for the invitation
  for (const m of ["đừng gọi Paws vào đây", "không gọi Paws vào đây", "tôi sẽ gọi Paws vào đây sau", "gọi Paws vào đây?"]) {
    for (const pawsIn of [false, true]) assert.equal(await outcome(m, pawsIn), "SAID", `${m} (${pawsIn})`);
  }
  assert.equal(await outcome("@paws vào đây", false), "SAID", "ADR-0200 decision 1: a leading @paws no longer invites; it is said");
  assert.equal(await outcome("@paws vào đây", true), "SAID", "with Paws in: an ordinary message to Paws");
  assert.deepEqual(addressees("@paws vào đây", group), ["paws"]);
});

test("ADR-0179 point 3: one meaning in the queue, the filters and the page; an invitation enters and nothing else does", async () => {
  for (const [m] of SEND_IN_TABLE) {
    for (const pawsIn of [false, true]) {
      const out = { peak: true, paws: pawsIn };
      const o = await outcome(m, pawsIn);
      assert.equal(isInvitation(m, out), o === "ENTRY" || o === "MENTION", `${m} (${pawsIn}): the queue holds it as an invitation exactly when the page enters (${o})`);
      assert.equal(isDuoCommand(m, true), o === "TUCK" || o === "PEAK" || (o === "ENTRY") || (pawsIn && typedCall(m)), `${m} (${pawsIn}): the filters read a command exactly when the page acts on one (${o})`);
    }
  }
});

/** The send filter as written in a page, run with the real functions: with both pets in, only what passes goes on */
function sendFilter(file: string): (text: string) => boolean {
  const src = readFileSync(new URL(file, import.meta.url), "utf8");
  const m = /if \(!(out|anyOut)[^\n]*?(!isDuoCommand\(text, pawsMode === "chat"\) && !parseCallMe\(text\) && summons\(text, (out|presence)\)\.length === 0)\) return;/.exec(src);
  assert.ok(m, `${file}: the send filter found`);
  const cond = new Function("isDuoCommand", "parseCallMe", "summons", "text", "pawsMode", "out", "presence", `return ${m[2]};`);
  const none = { peak: false, paws: false };
  return (text) => !cond(isDuoCommand, () => null, summons, text, "chat", none, none);
}

test("ADR-0179: both send filters (the page and the chat box), with both pets in: a send-in, a call and a leading @paws go on; a negative, a question or a sentence does not act", () => {
  for (const file of ["../routes/+page.svelte", "../routes/chatbox/+page.svelte"]) {
    const passes = sendFilter(file);
    for (const m of ["Paws về đi", "send Paws home", "Pawsしまって", "gọi Paws", "Peak vào đi", "đừng cất Peak"]) assert.equal(passes(m), true, `${file}: ${m}`);
    for (const m of ["@paws vào đây", "@paws go in"]) assert.equal(passes(m), false, `${file}: ${m}: ADR-0200 decision 1, a leading @paws calls nobody, so with no pet out nothing goes`);
    for (const m of ["đừng gọi Paws vào đây", "không gọi Paws vào đây", "tôi sẽ gọi Paws vào đây sau", "gọi Paws vào đây?", "đừng cho Paws vào", "don't send Paws in",
      "should Paws go in?", "Paws戻らないで", "Paws vào đây", "Paws vào đi, Peak ở lại", "Paws vào đi", "send Paws in", "Paws戻って"]) assert.equal(passes(m), false, `${file}: ${m} is not acted on`);
  }
});

test("ADR-0179 point 1: each send-in wording with each particle and in the typed call's written forms; anything more is said", () => {
  // C4's copy section 1a (Vinh, 2026-12-23): the final table
  const vi = ["cất Paws", "Paws nghỉ", "Paws về", "Paws về nhà", "Paws đi ngủ", "cat paws", "paws nghi", "paws ve", "paws ve nha", "paws di ngu"];
  const en = ["Paws go away", "Paws go home", "send Paws home", "see Paws out", "tuck Paws", ...["send", "put", "take", "tuck"].map((v) => `${v} Paws away`)];
  const ja = ["Pawsしまって", "Paws引っ込んで", "Pawsお休み", "Paws帰って", "Paws 帰って", "Paws しまって"];
  for (const [ws, ps, sep] of [[vi, SEND_IN_PARTICLES.vi, " "], [en, SEND_IN_PARTICLES.en, " "], [ja, SEND_IN_PARTICLES.ja, ""]] as const) {
    for (const w of ws) {
      assert.equal(sendsPawsIn(w), true, w);
      assert.equal(sendsPawsIn(w.toUpperCase()), true, `${w} in capitals`);
      for (const p of ps) assert.equal(sendsPawsIn(`${w}${sep}${p}`), true, `${w} + ${p}`);
      assert.equal(sendsPawsIn(`${w}${sep}${ps[0]}.`), true, `${w} with a closing mark`);
      assert.equal(sendsPawsIn(`${w}?`), false, `${w}? is a question`);
      assert.equal(sendsPawsIn(`@${w}`), false, `@${w}: a leading mention is never a command`);
      assert.equal(duoCommandFor(w, true)?.act, "in", w);
    }
  }
  for (const m of ["Ｐａｗｓ　ｖề　đｉ", "パウズ帰ってね", "ＰＡＷＳ ＧＯ ＨＯＭＥ", "Paws về đi nhé", "Paws go home now", "send Paws home please", "Paws帰ってよ"]) assert.equal(sendsPawsIn(m), true, m);
  for (const m of ["Paws vào đây", "Paws vào đi chơi", "Paws vào đi, Peak ở lại", "đừng cho Paws vào", "please send Paws in", "send Paws back in", "Pawsを戻して",
    "Pawsをしまって", "Paws戻ってください", "Paws vào Peak",
    // the wordings that go (they read as coming in), and the copy's must-not-match list for the home-going ones
    "Paws vào", "paws vao di", "Paws go in", "Paws go back in", "send Paws in", "bring Paws in", "put Paws in", "take Paws in", "tuck Paws in", "bring Paws away",
    "Paws入って", "Paws戻って", "パウズ戻ってね", "is Paws going home?", "Paws go home?", "Paws帰った？", "Paws帰るの？", "don't send Paws home", "no need to see Paws out",
    "Paws帰らないで", "Paws went home", "Pawsが帰ったよ", "Paws is going home", "send Paws home and tell me a joke", "Paws帰って、それから…", "@Paws go home", "Pawsを帰して",
    "please send Paws home"]) {
    assert.equal(sendsPawsIn(m), false, `${m} is said`);
    assert.notEqual(duoCommandFor(m, true)?.target, "paws", `${m}: no command for Paws`);
  }
  // Peak's commands and the older Paws modes are not read through this rule
  assert.deepEqual(duoCommandFor("đừng cất Peak", true), { target: "peak", act: "in" }, "Peak's fall-through is kept (ADR-0179 point 4, a finding)");
  assert.deepEqual(duoCommandFor("đừng cho Paws vào", false), { target: "paws", act: "in" }, "the older Paws modes are unchanged");
});

// ---------------------------------------------------------------- ADR-0179 point 3 in every form ADR-0177 accepts: a leading @Paws mention is never a command

/** The page's tryDuoFromChat compiled once per presence, its effects recorded (the same stubs as `route`) */
function fastRouter(pawsIn: boolean) {
  let ev: string[] = [];
  const code = `let duoOn = true, pawsMode = "chat", pawsOutNow = ${pawsIn};` + pageRouting() + "; return tryDuoFromChat;";
  const fn = new Function("initDuo", "parseCallMe", "answerInput", "lt", "parseDuoCommand", "duoCommandFor", "typedCall", "refreshPawsOut", "enterChatVisit", "entries", "closePanel", "enter",
    "tuckPaws", "endEntry", "membership", "invoke", "talk", "dropPetLines", "soloWork", "invitePaws", "sendPawsHome", code)(
    async () => {}, () => null, () => {}, () => {}, parseDuoCommand, duoCommandFor, typedCall, async () => {},
    async () => { ev.push("ENTRY"); return { outcome: "committed", g: 1 }; }, { takeHeld: () => true }, () => {}, () => {},
    async () => { ev.push("TUCK"); return true; }, () => {}, {}, async (_n: string, x: { target: string; act: string }) => { ev.push(`${x.target}:${x.act}`); return true; },
    { tucked() {} }, () => {}, { cancel() {} },
    async () => { ev.push("ENTRY"); return "entered"; }, async () => { ev.push("TUCK"); return "left"; });
  return async (text: string) => { ev = []; const handled = await fn(text); return { handled, ev }; };
}
const FULL = (c: string) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0);
/** Paws's name after `@` in every form ADR-0177 accepts: each capitalisation of the plain letters and of the full-width letters, each mix of plain and
 *  full-width letters, and パウズ */
function pawsNames(): string[] {
  const names = new Set<string>(["パウズ"]);
  for (let caps = 0; caps < 16; caps++) {
    for (let width = 0; width < 16; width++) {
      names.add([..."paws"].map((c, i) => { const l = caps & (1 << i) ? c.toUpperCase() : c; return width & (1 << i) ? FULL(l) : l; }).join(""));
    }
  }
  return [...names];
}
const MENTION_BODIES = ["", "send Peak in", "call Peak out", "đừng cất Peak", "Peak vào đi", "gọi Peak ra", "Peakを呼んで", "Paws vào đi", "send Paws in", "gọi Paws", "call Paws",
  "Paws戻って", "what do you think?"];

test("ADR-0179 point 3: a message that starts with @Paws in any accepted form is a mention, never a command, in the page, both filters and the queue", async () => {
  const names = pawsNames();
  assert.equal(names.length, 257);
  const filters = ["../routes/+page.svelte", "../routes/chatbox/+page.svelte"].map(sendFilter);
  const routers = { absent: fastRouter(false), present: fastRouter(true) };
  let n = 0;
  for (const lead of ["", "  ", "　"]) for (const at of ["@", "＠"]) for (const name of names) for (const after of ["", ",", ":", "!"]) for (const body of MENTION_BODIES) {
    const m = `${lead}${at}${name}${after}${body ? " " + body : ""}`;
    assert.equal(duoCommandFor(m, true), null, `${m}: not a command`);
    for (const f of filters) assert.equal(f(m), false, `${m}: ADR-0200, the mention calls nobody: with no pet out the filter lets nothing go`);
    const a = await routers.absent(m);
    assert.ok(!a.handled && a.ev.length === 0, `${m}, Paws not in the group: the page acts on nothing (${a.ev.join(" ")})`);
    assert.deepEqual(summons(m, solo), [], `${m}: ADR-0200 decision 1, the mention calls nobody out`);
    assert.deepEqual(leadingMentions(m), ["paws"], `${m}: read as a mention of Paws`);
    assert.equal(isInvitation(m, solo), false, `${m}: not an invitation (ADR-0200)`);
    const p = await routers.present(m);
    assert.ok(!p.handled && p.ev.length === 0, `${m}, Paws in the group: the page acts on nothing (${p.ev.join(" ")})`);
    assert.equal(isInvitation(m, group), false, `${m}: no invitation with Paws in the group`);
    assert.ok(addressees(m, group).includes("paws"), `${m}: an ordinary message to Paws (and to Peak when the next words name Peak, as addressees reads it)`);
    n++;
  }
  assert.equal(n, 3 * 2 * 257 * 4 * MENTION_BODIES.length);
  // not a leading mention of Paws: read as before (a standalone Peak command stays a command, ADR-0179 point 4)
  for (const m of ["@pawsy send Peak in", "@paws_fan send Peak in", "@ paws send Peak in", "hi @paws send Peak in", "＠Ｐｅａｋ send Peak in"]) {
    assert.deepEqual(duoCommandFor(m, true), parseDuoCommand(m), `${m}: not a leading mention of Paws, read by the older reader as before`);
  }
  for (const m of ["send Peak in", "đừng cất Peak", "@Peak send Peak in", "@everyone send Peak in"]) {
    assert.equal(duoCommandFor(m, true)?.target, "peak", m);
    const r = await routers.absent(m);
    assert.ok(r.handled && r.ev.some((e) => e.startsWith("peak:")), `${m}: Peak's command, unchanged`);
  }
  // the older Paws modes read the raw text as before
  assert.deepEqual(duoCommandFor("@パウズ send Peak in", false), { target: "peak", act: "in" });
});

test("ADR-0181 point 1: a run of two leading mentions that includes Paws, in every form and either order, is a mention, never a command, in the page, both filters and the queue", async () => {
  const names = pawsNames();
  const filters = ["../routes/+page.svelte", "../routes/chatbox/+page.svelte"].map(sendFilter);
  const routers = { absent: fastRouter(false), present: fastRouter(true) };
  const peaks = ["@peak", "@Peak", "@PEAK"];
  const seps = ["", " ", ", ", " & ", " và ", " and ", " với "];
  let n = 0;
  for (const at of ["@", "＠"]) for (const name of names) for (const peak of [...peaks, null]) for (const first of [true, false]) for (const sep of seps) for (const body of MENTION_BODIES) {
    const paws = `${at}${name}`;
    const second = peak ?? `${at === "@" ? "＠" : "@"}${name}`; // with no Peak, Paws named twice in two forms
    if (peak === null && !first) continue;
    const run = first ? `${paws}${sep}${second}` : `${second}${sep}${paws}`;
    const m = `${run}${body ? " " + body : ""}`;
    assert.equal(duoCommandFor(m, true), null, `${m}: not a command`);
    for (const f of filters) assert.equal(f(m), !!peak, `${m}: with no pet out the filter lets it go only when the run names Peak too (ADR-0200: @paws calls nobody)`);
    for (const pawsIn of [false, true]) {
      const r = await (pawsIn ? routers.present : routers.absent)(m);
      assert.ok(!r.handled && r.ev.length === 0, `${m} (Paws in: ${pawsIn}): the page acts on nothing (${r.ev.join(" ")})`);
      const out = { peak: true, paws: pawsIn };
      assert.equal(isInvitation(m, out), false, `${m} (Paws in: ${pawsIn}): never an invitation (ADR-0200 decision 1)`);
    }
    assert.ok(leadingMentions(m).includes("paws"), `${m}: the run names Paws`);
    n++;
  }
  assert.equal(n, 2 * names.length * (peaks.length * 2 + 1) * seps.length * MENTION_BODIES.length);
});

test("ADR-0182: @everyone, @all and @both end the run; Paws's name after @ in every accepted form gives the same result as @Paws, leading after them, in the middle or trailing", async () => {
  const names = pawsNames();
  const filters = ["../routes/+page.svelte", "../routes/chatbox/+page.svelte"].map(sendFilter);
  const routers = { absent: fastRouter(false), present: fastRouter(true) };
  const bodies = ["send Peak in", "call Peak out", "đừng cất Peak", "Peak vào đi", "gọi Peak ra", "Peakを呼んで", "Paws vào đi", "gọi Paws", "hi"];
  // {P} is where Paws's mention goes; the plain spelling @Paws is the reference every other spelling must match
  const shapes = [
    ...["@everyone", "@all", "@both", "@Everyone", "@ALL"].flatMap((g) => [`${g} {P} {B}`, `${g}, {P} {B}`, `${g} @Peak {P} {B}`, `${g} {P} @Peak {B}`]),
    "{B} {P}", "{B}, {P}", "{B} {P}!", "{P}: {B}", "Peak ơi {P} {B}", "{B} và {P}", "{B} cùng {P} nhé",
  ];
  const read = async (m: string) => {
    const a = await routers.absent(m), p = await routers.present(m);
    return JSON.stringify({
      cmd: duoCommandFor(m, true), filters: filters.map((f) => f(m)), absent: [a.handled, a.ev], present: [p.handled, p.ev],
      invAbsent: isInvitation(m, solo), invPresent: isInvitation(m, group), summons: summons(m, { peak: false, paws: false }), names: leadingMentions(m),
    });
  };
  let n = 0;
  for (const shape of shapes) for (const body of bodies) {
    const ref = await read(shape.replace("{P}", "@Paws").replace("{B}", body));
    for (const at of ["@", "＠"]) for (const name of names) {
      const m = shape.replace("{P}", `${at}${name}`).replace("{B}", body);
      assert.equal(await read(m), ref, `${m}: the same result as with @Paws`);
      n++;
    }
  }
  assert.equal(n, shapes.length * bodies.length * 2 * names.length);
  // @everyone, @all and @both end the run: no invitation, no command, and the message goes to the pets that are out (ADR-0157 unchanged)
  for (const g of ["@everyone", "@all", "@both"]) {
    for (const p of ["@Paws", "@パウズ", "＠Ｐａｗｓ"]) {
      const m = `${g} ${p} send Peak in`;
      assert.equal(duoCommandFor(m, true), null, m);
      assert.equal(isInvitation(m, solo), false, `${m}: not an invitation`);
      assert.deepEqual(leadingMentions(m), [], `${m}: ${g} ends the run`);
      assert.deepEqual(addressees(`${g} ${p} hi`, group), ["peak", "paws"], `${g} ${p} hi: to both pets out`);
    }
    assert.deepEqual(duoCommandFor(`${g} send Peak in`, true), { target: "peak", act: "in" }, `${g} send Peak in: Peak's command, unchanged (ADR-0181 point 2)`);
  }
});

// ---------------------------------------------------------------- the hint: its words, where and when it shows

test("ADR-0177 point 3 and ADR-0185: the help line's words, exactly, in every language; the field's own words are the plain line, with no invitation hint", () => {
  assert.equal(BOX_UI.en.say, "Say something…");
  assert.equal(BOX_UI.vi.say, "Nói gì đó đi…");
  assert.equal(BOX_UI.ja.say, "なにか話しかけてね…");
  for (const l of ["en", "vi", "ja"] as const) assert.ok(!("sayInvite" in BOX_UI[l]), `${l}: no invitation hint in the field (ADR-0185)`);
  // ADR-0200 and C4's copy section 8: no `@` to invite; `@` to address someone inside the box
  assert.equal(UI.en.shortcutInvite, "To invite Paws into the chat, type “call Paws” or choose “Invite Paws in” from the tray menu. In the chat box, @Paws speaks to Paws alone.");
  assert.equal(UI.vi.shortcutInvite, "Để mời Paws vào trò chuyện, gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay. Trong khung trò chuyện, @Paws là để nói riêng với Paws.");
  assert.equal(UI.ja.shortcutInvite, "Pawsをチャットに呼ぶには「Pawsを呼んで」と入力するか、トレイメニューの「Pawsを呼ぶ」を選んでね。チャットボックスでは、@PawsでPawsだけに話しかけられるよ。");
  for (const l of ["en", "vi", "ja"] as const) {
    assert.ok(UI[l].shortcutInvite.includes(UI[l].trayInvitePaws), `${l}: the help line names the tray item by its own words`);
    assert.ok(UI[l].pawsIntroHint.includes(UI[l].trayInvitePaws), `${l}: the introduction's hint names the tray item by its own words`);
    assert.ok(typedCall(UI[l].pawsIntroHint.match(/[“「]([^”」]+)[”」]/)![1]), `${l}: the phrase the hint teaches is a typed call`);
  }
});

test("ADR-0185 and ADR-0177 point 2: the box's empty field shows the plain line whether Paws is in the group or not; the Shortcuts card, shown with the experiment only, has the line", () => {
  const box = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8");
  assert.ok(box.includes('const placeholder = $derived(!view.canChat ? t.noBrain : !anyOut ? t.bothResting : t.say);'));
  assert.ok(!box.includes("sayInvite"), "no trace of the invitation hint in the box");
  assert.ok(box.includes('!isDuoCommand(text, pawsMode === "chat")'), "the box's filter reads the commands as ADR-0177 does");
  const settings = readFileSync(new URL("../routes/settings/+page.svelte", import.meta.url), "utf8");
  const card = settings.slice(settings.indexOf('{#if page === "general" && duoOn && keys}'));
  assert.ok(card.indexOf("{ui.shortcutsIntro}") > 0 && card.indexOf("{ui.shortcutInvite}") > card.indexOf("{ui.shortcutsIntro}"), "the line follows the card's introduction, inside the experiment-only card");
  const page = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8");
  assert.ok(page.includes('!isDuoCommand(text, pawsMode === "chat")'), "the page's filter too");
});

// ---------------------------------------------------------------- T6: `@paws` calls nobody from the first moment, before the program has said how Paws appears

/** The page's own tryTalkFromChat as written, up to the point where the message would go to the model. */
async function talkRoute(text: string, s: { pawsMode: string; peakIn: boolean; accept?: boolean }) {
  const src = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const a = src.indexOf("  async function tryTalkFromChat("), b = src.indexOf("\n    const to = addressees(text, out);", a);
  assert.ok(a > 0 && b > a, "tryTalkFromChat found");
  const ev: string[] = [];
  const out = { peak: !s.peakIn, paws: true };
  const env: Record<string, unknown> = {
    duoOn: true, canChat: true, duoFake: false, noBrain: false, quiet: false, busy: false, pawsMode: s.pawsMode, ui: { callBusy: ["BUSY LINE"] },
    summons, addressees, parseRelay: () => null, addTurn: (room: unknown) => ({ room }), talk: { room: {}, notePerson: () => {} },
    outNow: () => ({ ...out }), refreshPawsOut: async () => {}, lt: () => {}, pause: async () => {}, syncLog: () => {}, supersede: () => {},
    enter: (p: string) => ev.push(`enter ${p}`), closePanel: () => ev.push("closePanel"), enterChatVisit: async () => { ev.push("ENTRY"); return { outcome: "failed", g: 1 }; },
    entries: { takeHeld: () => false }, wordsLog: () => {}, sayAs: async (pet: string, line: string) => { ev.push(`${pet}: ${line}`); },
    invoke: async (cmd: string, args?: { target?: string }) => {
      if (cmd !== "duo_command") return false;
      ev.push(`call ${args?.target}`);
      if (s.accept !== false && args?.target === "peak") out.peak = true;
      return s.accept !== false;
    },
  };
  const fn = new Function("env", `with (env) { ${stripTypeScriptTypes(src.slice(a, b) + "\n    return 'on to the talk';\n  }")}; return tryTalkFromChat; }`)(env);
  return { r: await fn(text), ev };
}

test("T6, ADR-0200 decision 1: `@paws` calls nobody and enters nothing, also before the program has answered how Paws appears", async () => {
  for (const pawsMode of ["walk", "chat"]) for (const m of ["@paws hi", "＠Ｐａｗｓ hi", "@Paws @peak hi"]) {
    const { ev } = await talkRoute(m, { pawsMode, peakIn: false });
    assert.deepEqual(ev, [], `${m} (${pawsMode})`);
  }
  for (const f of ["../routes/+page.svelte", "../routes/chatbox/+page.svelte"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    const calls = [...src.matchAll(/summons\(([^;]*?)\)(?=\)|\.| )/g)].map((x) => x[1]);
    assert.ok(calls.length >= 2, f);
    for (const c of calls) assert.ok(!c.includes("pawsMode"), `${f}: summons(${c}) does not wait for the mode`);
  }
});

test("T6: `@peak` while Peak is in still calls it out, and a refused call is still answered with the busy line", async () => {
  for (const pawsMode of ["walk", "chat"]) {
    assert.deepEqual(await talkRoute("@peak hi", { pawsMode, peakIn: true }), { r: "on to the talk", ev: ["call peak"] });
    assert.deepEqual(await talkRoute("@peak hi", { pawsMode, peakIn: true, accept: false }), { r: true, ev: ["call peak", "paws: BUSY LINE"] });
  }
});
