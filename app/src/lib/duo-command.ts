// The chat commands that bring a pet out or send it in ("gọi Paws ra đi", "Paws go in", "Pawsを呼んで"), ADR-0139.
// Pure and local: no model, no key, no chat turn counted. Short on purpose: a long sentence is a conversation and goes to the chat.
// Only a message that names exactly one pet (Paws or Peak) and says out or in is a command; anything else is not.

import { PETS, type PetId } from "./duo.ts";

export type DuoAct = "out" | "in";
export interface DuoCommand { target: PetId; act: DuoAct }

const MAX_CHARS = 40;

// Going in wins over going out: "send Paws in" and "bring Paws in" hold the word "bring"/"send" but mean in.
const IN = [
  /\bvào\b/, /\bđi\s+ngủ\b/, /\bcất\b/, /\bnghỉ\s+đi\b/, /\bvề\s+(nhà|đi)\b/,
  /\bgo\s+(back\s+)?in\b/, /\b(send|bring|put|take|tuck)\b.*\b(in|away)\b/, /\btuck\b/, /\bgo\s+away\b/,
  /戻/, /しまっ/, /引っ込/, /入って/, /お休み/,
];
const OUT = [
  /\bgọi\b/, /\bra\b/, /\bđi\s+ra\b/, /\bthả\b/, /\bmời\b/,
  /\bcall\b/, /\bbring\b/, /\bout\b/, /\bcome\b/, /\blet\b.*\bout\b/, /\bappear\b/,
  /呼/, /出/, /おいで/, /来て/,
];

function find(text: string, id: PetId): boolean { return text.includes(id); }

/** The command in a chat message, or null when the message is just a message. */
export function parseDuoCommand(raw: string): DuoCommand | null {
  const text = raw.toLowerCase().replace(/[.,!?¿。、！？~…]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text || [...text].length > MAX_CHARS) return null;
  const paws = find(text, "paws");
  const peak = find(text, "peak");
  if (paws === peak) return null; // none, or both: not a command for one pet
  const target: PetId = paws ? "paws" : "peak";
  if (IN.some((r) => r.test(text))) return { target, act: "in" };
  if (OUT.some((r) => r.test(text))) return { target, act: "out" };
  return null;
}

const BOTH = [/@(everyone|all|both)\b/, /cả hai/, /hai đứa/, /hai bạn/, /hai đứa bây/, /\bboth\b/, /\byou two\b/, /二人/, /ふたり/, /両方/];

export interface Out { peak: boolean; paws: boolean }

/** Who a message is for (ADR-0145): every pet that is out. A name ("Paws ơi", "Peak, ...", "@Paws ...") picks one, also when both are out; a message that
 *  opens with one name is for that one unless the next words name the other too; a word for both ("hai đứa", "both") keeps both. A name of a pet that is in
 *  sends the message to whoever is out. Nobody out gives an empty list: the caller does not send. */
export function addressees(raw: string, out: Out): PetId[] {
  const here = PETS.filter((p) => out[p]);
  if (here.length === 0) return [];
  if (here.length === 1) return here;
  if (out.paws && typedCall(raw)) return ["paws"]; // ADR-0177 point 7: a typed call with Paws in the group is an ordinary message to Paws
  const text = foldAtPaws(raw).toLowerCase(); // "@パウズ", "＠Ｐａｗｓ" read as "@paws" (ADR-0177 point 6); any other name as it was
  const names = text.includes("paws") && text.includes("peak");
  // a message that opens with one name ("Peak, what do you think of Paws?", "@Paws ...") is for that pet, unless the next words name the other one too
  const lead = /^\s*@?(peak|paws)/.exec(text);
  if (lead && names) {
    const other = lead[1] === "peak" ? "paws" : "peak";
    if (!new RegExp(String.raw`^\s*@?${lead[1]}[\s,&]*(và|and|với|と)?[\s,]*@?${other}`).test(text)) return [lead[1] as PetId];
  }
  if (names || BOTH.some((r) => r.test(text))) return here;
  if (text.includes("paws") !== text.includes("peak")) return [text.includes("paws") ? "paws" : "peak"];
  return here;
}

// ---------------------------------------------------------------- ADR-0177: the Japanese input forms of Paws's name, and the typed call

const PAWS_FORMS = String.raw`(?:[pPｐＰ][aAａＡ][wWｗＷ][sSｓＳ]|パウズ)`;
/** ADR-0177 point 6, after `@`: a full-width `＠`, full-width letters and パウズ are read as `@Paws`. Only Paws's name is folded; any other mention (Peak's)
 *  is read as it was. */
export function foldAtPaws(raw: string): string {
  return raw.normalize("NFC").replace(new RegExp(`[@＠]${PAWS_FORMS}`, "gu"), "@Paws");
}
/** The whole message as a typed call reads it: NFC, full-width forms as plain, パウズ as paws, lower case, commas as spaces, spaces collapsed, closing
 *  punctuation (not a question mark) dropped. */
function callText(raw: string): string {
  return raw.normalize("NFC")
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/　/g, " ")
    .replace(/パウズ/g, "paws").toLowerCase()
    .replace(/[,、]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/[.!~…。]+$/u, "").trim();
}
/** The small particles a typed call may carry (ADR-0177 point 4, ADR-0200 copy section 3), as whole words after the wording; "vào đây" is ADR-0177 point 8. */
export const CALL_PARTICLES = {
  vi: ["ra", "đi", "di", "nhé", "nhe", "nha", "với", "voi", "nào", "nao", "đây", "day", "vào đây", "vao day", "giúp mình", "giup minh", "giúp tôi", "giup toi"],
  en: ["out", "please", "pls", "now", "here", "over", "in"],
  ja: ["ください", "下さい", "ね", "よ"],
} as const;
const alt = (xs: readonly string[]) => xs.join("|");
/** The invitation wordings without `@` (ADR-0200 decision 2b; C4's copy `docs/plans/invite-paws-copy.md` section 3, 2026-12-23), each with its forms
 *  without diacritics. "Paws ơi" is not one (Vinh's choice C, 2026-12-23: a greeting is too easy to type by chance). */
export const INVITE_WORDINGS = {
  vi: ["(?:gọi|goi) paws(?: (?:vào|vao))?", "(?:rủ|ru) paws (?:vào|vao)(?: (?:chơi|choi))?", "(?:mời|moi) paws(?: (?:vào|vao))?", "cho paws (?:vào|vao)"],
  en: ["call paws", "invite paws(?: (?:in|over))?", "get paws"],
  ja: ["paws ?(?:を ?)?(?:呼んで|誘って)"],
} as const;
const VI_CALL = new RegExp(`^(?:peak (?:ơi|oi) )?(?:${alt(INVITE_WORDINGS.vi)})(?: (?:${alt(CALL_PARTICLES.vi)}))*$`, "u");
const EN_CALL = new RegExp(`^(?:peak )?(?:please )?(?:${alt(INVITE_WORDINGS.en)})(?: (?:${alt(CALL_PARTICLES.en)}))*$`, "u");
const JA_CALL = new RegExp(`^(?:${alt(INVITE_WORDINGS.ja)})(?:${alt(CALL_PARTICLES.ja)})*$`, "u");
/** ADR-0177 points 4 to 6 and 8, ADR-0200 decision 2b: the whole message invites Paws ("gọi Paws", "mời Paws vào", "invite Paws over", "Pawsを誘って"), with
 *  an optional "Peak ơi" / "Peak," in front and small particles at most, also without Vietnamese diacritics, in full-width characters or with パウズ. A
 *  message with other words, a negative or a question is not a call; nor is `@paws` (a mention) or "Paws ơi" (a greeting). */
export function typedCall(raw: string): boolean {
  const t = callText(raw);
  return VI_CALL.test(t) || EN_CALL.test(t) || JA_CALL.test(t);
}

/** The small particles a send-in command may carry (ADR-0179 point 1), as whole words after the wording. "đây" is not one: "vào đây" means come here. */
export const SEND_IN_PARTICLES = {
  vi: ["đi", "di", "nhé", "nhe", "nha", "nào", "nao"],
  en: ["please", "now"],
  ja: ["ね", "よ"],
} as const;
/** The send-home wordings (ADR-0179 point 1 as amended by C4's copy section 1a, Vinh 2026-12-23): a wording that reads as coming in, entering or coming
 *  back never sends Paws home, so "Paws vào", every English "in" and 入って, 戻って are ordinary messages now; "Paws go home", "send Paws home", "see Paws
 *  out" and 帰って were added. */
export const SEND_HOME_WORDINGS = {
  vi: ["paws (?:về|ve)(?: (?:nhà|nha))?", "(?:cất|cat) paws", "paws (?:nghỉ|nghi)", "paws (?:đi|di) (?:ngủ|ngu)"],
  en: ["(?:send|put|take|tuck) paws away", "tuck paws", "paws go (?:away|home)", "send paws home", "see paws out"],
  ja: ["paws ?(?:しまって|引っ込んで|お休み|帰って)"],
} as const;
const VI_IN = new RegExp(`^(?:${alt(SEND_HOME_WORDINGS.vi)})(?: (?:${alt(SEND_IN_PARTICLES.vi)}))*$`, "u");
const EN_IN = new RegExp(`^(?:${alt(SEND_HOME_WORDINGS.en)})(?: (?:${alt(SEND_IN_PARTICLES.en)}))*$`, "u");
const JA_IN = new RegExp(`^(?:${alt(SEND_HOME_WORDINGS.ja)})(?:${alt(SEND_IN_PARTICLES.ja)})*$`, "u");
/** ADR-0179 point 1 (amended, C4's copy section 1a): the whole message sends Paws home: Paws's name without `@` and one send-home wording ("Paws về",
 *  "send Paws home", "Paws帰って"), with small particles at most, in the written forms of the typed call (capitals, no diacritics, full-width, パウズ). A
 *  negative, a question, a report ("Paws went home") or a longer sentence is not. */
export function sendsPawsIn(raw: string): boolean {
  const t = callText(raw);
  return VI_IN.test(t) || EN_IN.test(t) || JA_IN.test(t);
}

/** The command a chat message is acted on as, or null when it is said. With Paws as a chat member (`pawsChat`), Paws has exactly two commands, each the whole
 *  message: the typed call (ADR-0177) and the send-in (ADR-0179); any other message about Paws, a leading `@paws` included, is said (a mention invites through
 *  `summons`). Peak's commands, and every command of the older Paws modes, are as `parseDuoCommand` reads them. */
export function duoCommandFor(raw: string, pawsChat: boolean): DuoCommand | null {
  if (!pawsChat) return parseDuoCommand(raw);
  // ADR-0179 point 3 and ADR-0181: a message whose run of leading @ mentions includes Paws (in any form `summons` reads, in any position of the run) is a
  // mention, never a command (Peak's included)
  if (leadingMentions(raw).includes("paws")) return null;
  if (typedCall(raw)) return { target: "paws", act: "out" };
  if (sendsPawsIn(raw)) return { target: "paws", act: "in" };
  // ADR-0182 point 2: Paws's name after @ is read as @Paws in every accepted form before Peak's commands are read, so each spelling gives the same result
  const c = parseDuoCommand(foldAtPaws(raw));
  return c && c.target === "peak" ? c : null;
}
/** Whether a message is acted on as a command rather than said (ADR-0177, ADR-0179): `duoCommandFor` gives one. */
export function isDuoCommand(raw: string, pawsChat: boolean): boolean {
  return duoCommandFor(raw, pawsChat) !== null;
}

/** The pets a message calls out (ADR-0157): the pets named by an `@` mention at the start of the message that are not out ("@Paws what do you think", "@Peak @Paws hi").
 *  A mention is a call, as in common chat applications, and the same as `/call`. A name without the `@`, and a name in the middle of a sentence, call nobody.
 *  Paws's name after `@` is also read in its Japanese input forms (ADR-0177 point 6). */
export function summons(raw: string, out: Out, pawsChat = false): PetId[] {
  // ADR-0200 decision 1: with Paws as a chat member `@paws` no longer calls Paws out (it invites nobody, in Peak's bubble or anywhere); inside the box `@`
  // still addresses a pet (`addressees`). Peak's mention, and the older Paws modes, are unchanged.
  return leadingMentions(raw).filter((p) => !out[p] && !(pawsChat && p === "paws"));
}
/** The `@` mentions at the start of a message, in order, whoever is out: the reading `summons` and `duoCommandFor` share (Paws's name in every form ADR-0177
 *  accepts after `@`, any capitals, leading spaces, a mention ends where a letter, digit or `_` does not follow). */
export function leadingMentions(raw: string): PetId[] {
  const names: PetId[] = [];
  let rest = foldAtPaws(raw);
  for (;;) {
    const m = /^\s*@(peak|paws)(?![\p{L}\p{N}_])[\s,&]*(?:và|and|với)?[\s,]*/iu.exec(rest);
    if (!m) break;
    const p = m[1].toLowerCase() as PetId;
    if (!names.includes(p)) names.push(p);
    rest = rest.slice(m[0].length);
  }
  return names;
}

/** An invitation of Paws into the group (ADR-0165 point 5, ADR-0177, ADR-0200 decision 1): the typed call as the whole message, while Paws is not out
 *  (an `@paws` mention was one until ADR-0200). With Paws out, a bare `@paws` or a typed call is an ordinary message to Paws (ADR-0167 decision 3, ADR-0177 point 7). */
export function isInvitation(raw: string, out: Out): boolean {
  if (out.paws) return false;
  return typedCall(raw); // ADR-0200 decision 1: `@paws` is no longer an invitation; the typed call is (and the tray item, which is not a message)
}

const RELAY = [/\bhỏi\s+(paws|peak)\b/, /\bask\s+(paws|peak)\b/, /(paws|peak)\s*に\s*(聞い|きい|尋ね|たずね)/];

/** "Hỏi Paws xem...", "ask Peak what...", "Pawsに聞いて": the person asks one pet to ask the other (ADR-0141, situation 8). Short messages only; the pet
 *  named is the one that answers, the other pet is the one that turns to it. One hop, decided here, never by the model. */
export function parseRelay(raw: string): { target: PetId; via: PetId } | null {
  const text = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (!text || [...text].length > 100) return null;
  for (const r of RELAY) {
    const m = r.exec(text);
    if (m) {
      const target = m[1] as PetId;
      return { target, via: target === "paws" ? "peak" : "paws" };
    }
  }
  return null;
}

// ---------------------------------------------------------------- ADR-0200 decisions 1 and 2: the invite package (pure parts)

/** ADR-0200 decision 2a: what the tray's Paws item does now. It is the same command a typed call or a typed send-in gives, so the page routes all three
 *  through the one entry path (decision 1): "out" while Paws is not in the room, "in" while Paws is. The label follows the same state (`trayPawsLabel`). */
export function trayPawsCommand(pawsIn: boolean): DuoCommand {
  return { target: "paws", act: pawsIn ? "in" : "out" };
}
/** The tray item's text for the state: the invite wording while Paws is not in, the send-home wording while Paws is (strings from `ui.ts`). */
export function trayPawsLabel(pawsIn: boolean, u: { trayInvitePaws: string; traySendPawsHome: string }): string {
  return pawsIn ? u.traySendPawsHome : u.trayInvitePaws;
}

/** ADR-0200 decision 2c: Peak says its introduction of Paws once, the first time Paws joins, and remembers it (`memory.pawsIntroduced`, add-only). Not in
 *  Quiet (ADR-0164 point 10: inviting works and says nothing): the line waits for a later join rather than being marked as said. Whether it is said after
 *  Quiet ends is C5's UX note (ADR-0200, costs and risks); this keeps it unsaid. */
export function introductionDue(m: { pawsIntroduced: boolean }, joined: boolean, quiet: boolean): boolean {
  return joined && !quiet && !m.pawsIntroduced;
}
