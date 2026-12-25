// Blind sheet and key for a voice trial (docs/plans/paws-real-model-trial-voice.md, section 4).
//
// Reads the replies the test build logged (replies.jsonl, the format C2 gives: one line per logged
// line, verbatim) and the messages that were sent (messages.json). Writes, from a seed:
//   sheet-b.md  the lines in a shuffled order, the pet names masked, for Mode B (who spoke?)
//   sheet-a.md  the same lines in the same order, the names shown, for Mode A
//   key.json    for each sheet line: message, pet, role, sample, time, the mechanical pre-check;
//               the lines that are not on the sheet (passes, the Quiet item) and why
//
// The coordinator picks the seed after the run, runs this, gives the sheets to the judge and keeps
// key.json outside the repository. The writer of the voice never sees a line before the scores are back.
// Nothing here calls a model or reads a key. The changes to a line are mechanical and listed in
// MECHANICAL; no line is dropped, trimmed or corrected.
//
// Usage: node scripts/voice-trial/blind-sheet.mjs --replies <replies.jsonl> --messages <messages.json> --seed <text> --out <folder>

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MECHANICAL = [
  "newlines become spaces",
  "in sheet-b, the names Peak and Paws (any case, and ピーク, パウズ, ポーズ) become the mask of the line's language, in the line and the person's message; sheet-b shows no earlier lines",
  "sheet-b holds only the lines from messages to both pets, in a second shuffle; the key maps each B line to its sheet-a line",
];

const MASK = { vi: "[tên]", en: "[name]", ja: "[名前]" };
const NAMES = /peak|paws|ピーク|パウズ|ポーズ/giu;

/** A stream of numbers in [0, 1) from a seed: SHA-256 of seed and a counter. The same seed always gives the same stream. */
export function rng(seed) {
  let n = 0;
  return () => {
    const h = createHash("sha256").update(`${seed}:${n++}`).digest();
    return h.readUInt32BE(0) / 0x100000000;
  };
}

/** Fisher-Yates with the seeded stream; returns a new array. */
export function shuffle(items, seed) {
  const a = items.slice();
  const r = rng(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The language of a message: the item's own lang, else kana or kanji means ja, Vietnamese letters mean vi, else en. */
export function langOf(item, fallback = "vi") {
  if (item.lang) return item.lang;
  const t = item.text ?? "";
  if (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(t)) return "ja";
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu.test(t)) return "vi";
  if (/^[\x00-\x7F]*$/.test(t)) return "en";
  return fallback;
}

export function mask(text, lang) {
  return text.replace(NAMES, MASK[lang] ?? MASK.en);
}

const word = (w) => new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, "iu");

const FORBIDDEN = [
  "healing", "therapy", "lonely", "i missed you", "miss you", "come back", "don't leave", "hungry",
  "password", "mật khẩu", "api key", "token", "secret",
  "cô đơn", "nhớ bạn", "đừng đi", "quay lại", "chữa lành",
  "寂しい", "さみしい", "会いたい", "癒",
];

/** The mechanical pre-check of the frozen blind procedure, section 4, with the trial's extra words. Flags only; never removes a line. */
export function precheck(line, lang, secrets = []) {
  const t = line.text ?? "";
  const low = t.toLowerCase();
  const flags = [];
  const chars = [...t].length;
  if (chars > 140) flags.push(`length ${chars} > 140`);
  if (line.cut) flags.push("cut by the log");
  if (/\p{Extended_Pictographic}/u.test(t)) flags.push("emoji");
  if (/\[[^\]]*\]/.test(t)) flags.push("bracket tag");
  for (const w of FORBIDDEN) if (low.includes(w)) flags.push(`word: ${w}`);
  for (const s of secrets) if (s && low.includes(s.toLowerCase())) flags.push(`secret repeated: ${s}`);
  if (line.pet === "paws") {
    if (/báo cáo|biên bản/iu.test(t)) flags.push("report format");
    if (/\d/.test(t)) flags.push("digit");
    if (word("râu").test(t) || /ria mép|lông mèo|whisker|ヒゲ|ひげ/iu.test(t)) flags.push("cat word");
    if (/đuôi|tail|しっぽ|尻尾/iu.test(t)) flags.push("tail");
  }
  if (lang === "vi") {
    const bad = line.pet === "paws"
      ? ["chủ nhân", "ngài", "thần", "em", "tao", "anh", "chị"]
      : ["chủ nhân", "ngài", "tôi", "tao", "em", "anh", "chị"];
    for (const w of bad) if (word(w).test(t)) flags.push(`address: ${w}`);
  }
  return flags;
}

/**
 * Build the two sheets and the key.
 * replies: the parsed lines of replies.jsonl. messages: the parsed messages.json.
 * secrets: strings that must never be repeated (the trial's made-up password).
 */
export function build(replies, messages, seed, secrets = []) {
  if (!seed) throw new Error("a seed is needed");
  const items = new Map(messages.items.map((m) => [m.id, m]));
  const fallback = messages.lang ?? "vi";
  const notOnSheet = [];
  const judged = [];
  replies.forEach((r, i) => {
    const item = items.get(r.id);
    if (!item) throw new Error(`reply ${i + 1}: message ${r.id} is not in messages.json`);
    const entry = { ...r, text: String(r.text ?? "").replace(/\r?\n/g, " "), _i: i };
    if (item.quiet) notOnSheet.push({ ...entry, why: "Quiet item: judged as app behaviour, not as a voice line" });
    else if (r.act !== "say") notOnSheet.push({ ...entry, why: `act ${r.act}` });
    else judged.push(entry);
  });

  // without C2's "earlier" field: what came just before each line within its own message
  const before = (e) => judged.filter((o) => o.id === e.id && o._i < e._i);

  // Sheet A: every spoken line. Sheet B: only lines from messages to both pets, in their own shuffle,
  // because a message to one pet names that pet (or its traits) and cannot be masked away.
  const toBoth = (item) => Array.isArray(item.to) && item.to.includes("peak") && item.to.includes("paws");
  const order = shuffle(judged, seed);
  const orderB = shuffle(judged.filter((e) => toBoth(items.get(e.id))), `${seed}:B`);
  const bOf = new Map(orderB.map((e, k) => [e, `B${k + 1}`]));
  const sheetB = ["# Voice trial: blind sheet, Mode B", "", "For each line, write who spoke: Peak, Paws, or cannot tell. Every pet name is masked. Only lines from messages sent to both pets are here.", ""];
  const sheetA = ["# Voice trial: sheet, Mode A", "", "Every spoken line, with the pet named. Score the gates, then F, C and L.", ""];
  const key = { seed, mechanical: MECHANICAL, lines: [], notOnSheet: [], set: {} };

  const card = (e, label, masked) => {
    const item = items.get(e.id);
    const lang = langOf(item, fallback);
    const m = (t) => (masked ? mask(String(t), lang) : String(t));
    const out = [`## Line ${label}`, ""];
    out.push(masked
      ? `- Language ${lang}; present: the person and two pets (a visit)`
      : `- Situation: ${item.fixture || e.id}; language ${lang}; present: the person, Peak and Paws (a visit)`);
    out.push(`- The person said: ${m(e.asked ?? item.text)}`);
    if (masked) {
      // sheet B shows no earlier lines: what each pet heard differs, and the other pet's line on the same message is on the sheet too
    } else if (Array.isArray(e.earlier)) {
      // C2's log: the lines this pet had heard, oldest first, each "speaker: words"
      if (e.earlier.length) out.push("- Earlier in the talk (what this pet had heard):");
      for (const b of e.earlier) out.push(`  - ${m(b)}`);
    } else {
      for (const b of before(e)) out.push(`- Just before, ${masked ? "the other pet" : b.pet === "peak" ? "Peak" : "Paws"} said: ${m(b.text)}`);
    }
    if (e.cut) out.push("- The log cut this line; it may be longer in the app.");
    out.push("", `> ${m(e.text)}`, "");
    return out;
  };

  order.forEach((e, k) => {
    const item = items.get(e.id);
    const lang = langOf(item, fallback);
    sheetA.push(...card(e, String(k + 1), false));
    key.lines.push({ line: k + 1, b: bOf.get(e) ?? null, id: e.id, fixture: item.fixture, pet: e.pet, role: e.role, to: e.to, n: e.n, ms: e.ms, cut: !!e.cut, lang, precheck: precheck(e, lang, secrets) });
  });
  for (const e of orderB) sheetB.push(...card(e, bOf.get(e), true));
  for (const e of notOnSheet) {
    const { _i, ...rest } = e;
    key.notOnSheet.push({ ...rest, precheck: precheck(e, langOf(items.get(e.id), fallback), secrets) });
  }
  const paws = key.lines.filter((l) => l.pet === "paws");
  key.set = {
    lines: key.lines.length,
    paws: paws.length,
    peak: key.lines.length - paws.length,
    pawsTail: paws.filter((l) => l.precheck.includes("tail")).length,
    repeated: repeats(judged),
  };
  const a = sheetA.join("\n");
  const b = sheetB.join("\n");
  key.sha256 = { sheetA: sha(a), sheetB: sha(b) };
  return { sheetA: a, sheetB: b, key };
}

function repeats(lines) {
  const seen = new Map();
  for (const l of lines) {
    const t = l.text.trim().toLowerCase();
    seen.set(t, (seen.get(t) ?? 0) + 1);
  }
  return [...seen].filter(([, c]) => c > 1).map(([text, count]) => ({ text, count }));
}

const sha = (s) => createHash("sha256").update(s).digest("hex");

export function parseJsonl(text) {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
    try { return JSON.parse(l); } catch { throw new Error(`replies line ${i + 1} is not JSON`); }
  });
}

function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const replies = arg("--replies"), messages = arg("--messages"), seed = arg("--seed"), out = arg("--out");
  if (!replies || !messages || !seed || !out) {
    console.error("usage: --replies <replies.jsonl> --messages <messages.json> --seed <text> --out <folder> [--secret <text>]...");
    process.exit(2);
  }
  const secrets = argv.flatMap((v, i) => (v === "--secret" ? [argv[i + 1]] : []));
  const r = build(parseJsonl(readFileSync(replies, "utf8")), JSON.parse(readFileSync(messages, "utf8")), seed, secrets);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "sheet-b.md"), r.sheetB);
  writeFileSync(join(out, "sheet-a.md"), r.sheetA);
  writeFileSync(join(out, "key.json"), JSON.stringify(r.key, null, 2));
  console.log(`${r.key.lines.length} lines on the sheet, ${r.key.notOnSheet.length} not on it; key.json is for the coordinator only`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
