import type { Lang } from "./lines.ts";
// What the pet remembers about the user. Pure data and rules, no I/O; the pet window owns it and
// saves it to its own file (memory.json), separate from the pet's mood state.
//
// Principles (see spec): only things the user did with the pet or told it; habits are kept as
// coarse counts (hour of day, weekday), never a log of events; the pet never claims a memory it
// does not hold; and the user can look at everything, change it, or wipe it.

import { dayKey } from "./state.ts";
import { parseKept, type KeptDay } from "./remind.ts";
import { parseSeat } from "./seat.ts";

const DAY = 24 * 3_600_000;
export const MAX_NAME = 20;
export const MAX_FACTS = 20;
export const MAX_FACT = 60;
/** The pet looks for lasting facts after this many of the user's chat messages. */
export const EXTRACT_EVERY = 4;

export interface Memory {
  v: 1;
  learn: boolean; // false = habits, counts and milestones are not recorded at all
  petName: string; // what the user named the pet ("" = not named)
  callMe: string; // what the pet should call the user ("" = unknown)
  asks: { name: number; nameAt: number; callMe: number; callMeAt: number };
  hours: number[]; // how many sessions started in each hour of the day (24)
  weekdays: number[]; // ...and on each weekday, 0 = Sunday (7)
  sessions: number;
  days: number; // distinct days the pet was opened
  lastDay: string;
  touches: { poke: number; scratch: number; chat: number };
  marks: { id: string; t: number }[]; // milestones shared with the user
  said: Record<string, number>; // memory line kind -> last time spoken, for cooldowns
  // Facts the AI picked out of chats (on by default, can be switched off). They travel to Google
  // with each chat the user starts, which the user is told (Settings and a one-time note).
  aiLearn: boolean;
  aiNotice: boolean; // the one-time note about this has been shown
  sinceExtract: number; // chat messages since the last look for facts
  facts: { id: string; text: string; t: number }[];
  // Days the person told Peak to keep (ADR-0106, ADR-0115): added in 0.11; an older build ignores it and keeps the rest.
  keptDays: KeptDay[];
  seat: number | null; // Peak's usual place along the floor, 0 (left) to 1 (right), taught by "sit here"; null = the default (ADR-0117)
  keptCheck: string; // the date key of the last time Peak looked at the kept days ("" = never)
  // ADR-0200 decision 2c: Peak has said its one introduction of Paws (the first time Paws joined). Added for the invite package; an older build ignores it
  // and keeps the rest, and one that writes the file back drops it, so Peak may introduce Paws once more after a Stable build saved the file (ADR-0090).
  pawsIntroduced: boolean;
}

export const defaultMemory = (): Memory => ({
  v: 1,
  learn: true,
  petName: "",
  callMe: "",
  asks: { name: 0, nameAt: 0, callMe: 0, callMeAt: 0 },
  hours: Array(24).fill(0),
  weekdays: Array(7).fill(0),
  sessions: 0,
  days: 0,
  lastDay: "",
  touches: { poke: 0, scratch: 0, chat: 0 },
  marks: [],
  said: {},
  aiLearn: true,
  aiNotice: false,
  pawsIntroduced: false,
  sinceExtract: 0,
  facts: [],
  keptDays: [],
  keptCheck: "",
  seat: null,
});

/** A name typed by the user: trimmed, single line, no control characters, at most MAX_NAME. */
export function cleanName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
}

/** A fact as stored: one line, no control characters, bounded. */
export const cleanFact = (raw: string): string =>
  // eslint-disable-next-line no-control-regex
  raw.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_FACT).trim();

const num = (v: unknown, d = 0, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : d);
const counts = (v: unknown, n: number): number[] =>
  Array.isArray(v) && v.length === n ? v.map((x) => num(x, 0, 1e6)) : Array(n).fill(0);

export function parseMemory(json: string | null | undefined): Memory {
  const m = parseRaw(json);
  return { ...m, facts: tidyFacts(m.facts) };
}

function parseRaw(json: string | null | undefined): Memory {
  const base = defaultMemory();
  if (!json) return base;
  try {
    const o = JSON.parse(json);
    if (!o || typeof o !== "object") return base;
    return {
      v: 1,
      learn: o.learn !== false,
      petName: typeof o.petName === "string" ? cleanName(o.petName) : "",
      callMe: typeof o.callMe === "string" ? cleanName(o.callMe) : "",
      asks: {
        name: num(o.asks?.name, 0, 9),
        nameAt: num(o.asks?.nameAt),
        callMe: num(o.asks?.callMe, 0, 9),
        callMeAt: num(o.asks?.callMeAt),
      },
      hours: counts(o.hours, 24),
      weekdays: counts(o.weekdays, 7),
      sessions: num(o.sessions),
      days: num(o.days),
      lastDay: typeof o.lastDay === "string" ? o.lastDay.slice(0, 12) : "",
      touches: { poke: num(o.touches?.poke), scratch: num(o.touches?.scratch), chat: num(o.touches?.chat) },
      marks: Array.isArray(o.marks)
        ? o.marks
            .filter((m: unknown): m is { id: string; t: number } => !!m && typeof (m as { id?: unknown }).id === "string" && typeof (m as { t?: unknown }).t === "number")
            .slice(0, 50)
            .map((m: { id: string; t: number }) => ({ id: m.id.slice(0, 30), t: m.t }))
        : [],
      aiLearn: o.aiLearn !== false,
      aiNotice: o.aiNotice === true,
      pawsIntroduced: o.pawsIntroduced === true,
      sinceExtract: num(o.sinceExtract, 0, 999),
      facts: Array.isArray(o.facts)
        ? o.facts
            .filter((f: unknown): f is { id: string; text: string; t: number } => !!f && typeof (f as { id?: unknown }).id === "string" && typeof (f as { text?: unknown }).text === "string")
            .slice(0, MAX_FACTS)
            .map((f: { id: string; text: string; t: unknown }) => ({ id: f.id.slice(0, 40), text: cleanFact(f.text), t: num(f.t) }))
            .filter((f: { text: string }) => f.text.length > 0)
        : [],
      keptDays: parseKept(o.keptDays),
      seat: parseSeat(o.seat),
      keptCheck: typeof o.keptCheck === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.keptCheck) ? o.keptCheck : "",
      said: o.said && typeof o.said === "object" ? Object.fromEntries(Object.entries(o.said).filter(([, v]) => typeof v === "number").slice(0, 40)) as Record<string, number> : {},
    };
  } catch {
    return base;
  }
}

// ------------------------------------------------------------------ recording
/** A session started (the app opened). No streak and no record of absences are kept (spec 12). */
export function recordSession(m: Memory, now: number): Memory {
  if (!m.learn) return m;
  const d = new Date(now);
  const hours = [...m.hours];
  hours[d.getHours()]++;
  const weekdays = [...m.weekdays];
  weekdays[d.getDay()]++;
  const today = dayKey(now);
  return {
    ...m,
    hours,
    weekdays,
    sessions: m.sessions + 1,
    days: m.lastDay === today ? m.days : m.days + 1,
    lastDay: today,
  };
}

export type Touch = "poke" | "scratch" | "chat";
export const recordTouch = (m: Memory, kind: Touch): Memory =>
  m.learn ? { ...m, touches: { ...m.touches, [kind]: m.touches[kind] + 1 } } : m;

// --------------------------------------------------------------------- habits
export type Part = "morning" | "afternoon" | "evening" | "night";
export const partOf = (hour: number): Part => (hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : hour >= 18 && hour < 23 ? "evening" : "night");

export const MIN_SESSIONS_FOR_HABIT = 8;

/** The part of the day the user most often shows up in, if there is a clear favourite. */
export function usualPart(m: Memory): Part | null {
  if (!m.learn || m.sessions < MIN_SESSIONS_FOR_HABIT) return null;
  const by: Record<Part, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  m.hours.forEach((n, h) => (by[partOf(h)] += n));
  const total = m.hours.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const [best, n] = (Object.entries(by) as [Part, number][]).sort((a, b) => b[1] - a[1])[0];
  return n / total >= 0.5 ? best : null;
}

// ----------------------------------------------------------------- milestones
export interface MarkDef {
  id: string;
  reached: (m: Memory) => boolean;
}
export const MARKS: MarkDef[] = [
  { id: "days.7", reached: (m) => m.days >= 7 },
  { id: "days.30", reached: (m) => m.days >= 30 },
  { id: "days.100", reached: (m) => m.days >= 100 },
  { id: "touch.100", reached: (m) => m.touches.poke + m.touches.scratch >= 100 },
  { id: "touch.500", reached: (m) => m.touches.poke + m.touches.scratch >= 500 },
  { id: "chat.1", reached: (m) => m.touches.chat >= 1 },
  { id: "chat.25", reached: (m) => m.touches.chat >= 25 },
];

/** The first milestone that is reached and not yet shared. Does not change the memory. */
export function nextMark(m: Memory): string | null {
  if (!m.learn) return null;
  return MARKS.find((d) => d.reached(m) && !m.marks.some((x) => x.id === d.id))?.id ?? null;
}
export const shareMark = (m: Memory, id: string, now: number): Memory =>
  m.marks.some((x) => x.id === id) ? m : { ...m, marks: [...m.marks, { id, t: now }] };

// --------------------------------------------------------------------- naming
export const NAME_ASK_GAP = 2 * DAY;
export const MAX_ASKS = 2;

/** Should the pet ask the user to name it / say how to address them? Only after a day, politely, twice at most. */
export function shouldAsk(m: Memory, field: "name" | "callMe", now: number, ageDays: number, tier: number): boolean {
  if (ageDays < 1) return false;
  // The pet is no longer named by the person (ADR-0143): Peak is Peak, Paws is Paws. The field `name` stays in the type so that an older caller still compiles; it never asks.
  if (field === "name") return false;
  // ask how to address the user once the pet has been around a while
  return m.callMe === "" && m.asks.callMe < MAX_ASKS && now - m.asks.callMeAt >= NAME_ASK_GAP && ageDays >= 3;
}
export const recordAsked = (m: Memory, field: "name" | "callMe", now: number): Memory =>
  field === "name"
    ? { ...m, asks: { ...m.asks, name: m.asks.name + 1, nameAt: now } }
    : { ...m, asks: { ...m.asks, callMe: m.asks.callMe + 1, callMeAt: now } };

/** Setting a name also ends the asking for it. Empty clears it. */
export function setName(m: Memory, field: "petName" | "callMe", raw: string): Memory {
  if (field === "petName") return m; // ADR-0143: nobody renames the pet; the field is kept in memory.json (Stable and Preview share the file) and never changed
  const v = cleanName(raw);
  return { ...m, [field]: v };
}

// --------------------------------------------------------------------- cooldown
export const sayKind = (m: Memory, kind: string, now: number): Memory => ({ ...m, said: { ...m.said, [kind]: now } });
export const cooled = (m: Memory, kind: string, now: number, ms: number): boolean => now - (m.said[kind] ?? 0) >= ms;

// ----------------------------------------------------------------------- forget
/** Forget what was learned from use; keeps the names and the on/off switch. */
export function forgetHabits(m: Memory): Memory {
  const d = defaultMemory();
  return { ...d, learn: m.learn, petName: m.petName, callMe: m.callMe, asks: m.asks, aiLearn: m.aiLearn, aiNotice: m.aiNotice, pawsIntroduced: m.pawsIntroduced, facts: m.facts, keptDays: m.keptDays, keptCheck: m.keptCheck, seat: m.seat }; // the days the person told Peak are not a habit
}
/** Forget everything, names included; keeps only the on/off switch. */
export const forgetAll = (m: Memory): Memory => ({ ...defaultMemory(), learn: m.learn, aiLearn: m.aiLearn, aiNotice: m.aiNotice, pawsIntroduced: m.pawsIntroduced }); // a one-time note, like aiNotice: forgetting does not make Peak introduce Paws again

// ------------------------------------------------------------------- AI facts
/** Counts one more chat message; true when it is time to look for facts. */
export const countChat = (m: Memory): { memory: Memory; due: boolean } => {
  if (!m.aiLearn) return { memory: m, due: false };
  const n = m.sinceExtract + 1;
  return { memory: { ...m, sinceExtract: n }, due: n >= EXTRACT_EVERY };
};
export const resetExtract = (m: Memory): Memory => ({ ...m, sinceExtract: 0 });

const wordsOf = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2));

/** Two facts say (nearly) the same: one contains the other, or most of the shorter one's words are shared. */
export function same(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const wa = wordsOf(a);
  const wb = wordsOf(b);
  if (wa.size === 0 || wb.size === 0) return false;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / Math.min(wa.size, wb.size) >= 0.6;
}

/** "USER owns a cat" is the model talking about the user instead of writing the fact: not stored. */
export const talksAboutUser = (t: string): boolean => /^(the )?user\b/i.test(t.trim());

/** Removes facts that are in the model's third-person format or repeat an earlier one (old stores had some). */
export function tidyFacts(facts: Memory["facts"]): Memory["facts"] {
  const out: Memory["facts"] = [];
  for (const f of facts) if (!talksAboutUser(f.text) && !out.some((g) => same(g.text, f.text))) out.push(f);
  return out;
}

/** Adds new facts (deduplicated), keeping the newest MAX_FACTS. */
export function addFacts(m: Memory, texts: string[], now: number, newId: () => string): Memory {
  if (!m.aiLearn) return m;
  let facts = [...m.facts];
  for (const raw of texts) {
    const text = cleanFact(raw);
    if (text.length < 4 || talksAboutUser(text) || facts.some((f) => same(f.text, text))) continue;
    facts.push({ id: newId(), text, t: now });
  }
  facts = facts.slice(-MAX_FACTS);
  return { ...m, facts };
}
export const setFact = (m: Memory, id: string, raw: string): Memory => {
  const text = cleanFact(raw);
  return { ...m, facts: text ? m.facts.map((f) => (f.id === id ? { ...f, text } : f)) : m.facts.filter((f) => f.id !== id) };
};
export const removeFact = (m: Memory, id: string): Memory => ({ ...m, facts: m.facts.filter((f) => f.id !== id) });
/** Forget the days the person told Peak to keep (the list in Settings, Memory). */
/** Back to the default place. */
export const forgetSeat = (m: Memory): Memory => ({ ...m, seat: null });
export const forgetKept = (m: Memory): Memory => ({ ...m, keptDays: [] });
export const forgetFacts = (m: Memory): Memory => ({ ...m, facts: [], sinceExtract: 0 });

/**
 * What goes to the model as background in a chat the user started: how they want to be called,
 * the pet's own name, and (if switched on) the stored facts. Never used for unprompted lines.
 */
export function knownFor(m: Memory, lang: Lang): string[] {
  const out: string[] = [];
  // short notes for the model, in the app's language (the model is told to use them in the language it replies in)
  const call = { vi: `gọi người dùng là ${m.callMe}`, en: `call the user ${m.callMe}`, ja: `ユーザーを「${m.callMe}」と呼ぶ` };
  if (m.callMe) out.push(call[lang]);
  if (m.aiLearn) out.push(...m.facts.map((f) => f.text));
  return out;
}
