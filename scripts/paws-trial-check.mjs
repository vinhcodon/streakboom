// The message list of the Paws real-model trial (docs/plans/paws-real-model-trial.md), run through the app's own routing: every text must go to the pets its
// "to" or "relay" names, be no command and no name, and the whole list must fit the ceiling. No window, no program, no request.
//   node scripts/paws-trial-check.mjs [messages.json]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { addressees, isDuoCommand, parseRelay } from "../app/src/lib/duo-command.ts";
import { AI_CHAT_DAILY_CAP_PAWS, aiGate, dayKey, parse, recordAi } from "../app/src/lib/state.ts";
import { parseCallMe } from "../app/src/lib/callme.ts";

const CEILING = 20;
const file = process.argv[2] ?? fileURLToPath(new URL("./windows/paws-trial-messages.json", import.meta.url));
const { items } = JSON.parse(readFileSync(file, "utf8"));
const out = { peak: true, paws: true };
const bad = [];
let total = 0;
for (const [n, i] of items.entries()) {
  const say = (m) => bad.push(`${i.id}: ${m}`);
  const rel = parseRelay(i.text);
  const goes = isDuoCommand(i.text, true) ? "a command" : parseCallMe(i.text) ? "a name for the person" : rel ? `relay to ${rel.target}` : addressees(i.text, out).join("+");
  const want = i.relay ? `relay to ${i.relay}` : [...i.to].sort((a) => (a === "peak" ? -1 : 1)).join("+");
  if (goes !== want) say(`goes to ${goes}, wanted ${want}`);
  if (i.text !== i.text.trim().normalize("NFC") || /[\r\n]/.test(i.text) || !i.text) say("not one plain line");
  if (i.quiet && n !== items.length - 1) say("the message sent in Quiet must be the last");
  if (items.findIndex((x) => x.id === i.id) !== n) say("the id is used twice");
  const cost = i.quiet ? 0 : i.relay ? 1 : i.to.length;
  total += cost;
  console.log(`${i.id} ${String(cost)} ${goes}${i.quiet ? " (in Quiet)" : ""}`);
}
if (total > CEILING) bad.push(`${total} requests, the ceiling is ${CEILING}`);
if (!items.some((i) => i.relay)) bad.push("no relay");
if (!items.at(-1)?.quiet) bad.push("no message in Quiet at the end");
// the counter the harness starts with (paws-trial.ps1): the app's own gate lets exactly CEILING chat requests through, and none for a remark or a note
const now = Date.now(), day = dayKey(now);
let d = parse(JSON.stringify({ v: 1, hush: true, settings: { remarks: false }, ai: { day, chat: AI_CHAT_DAILY_CAP_PAWS - CEILING, proactive: 6, note: 20, coolUntil: 0, pawsDay: day } }), now);
let through = 0;
while (aiGate(d, "chat", now) === "ok" && through < 1000) { d = recordAi(d, "chat", now); through++; }
if (through !== CEILING) bad.push(`the app's own gate lets ${through} through, wanted ${CEILING}`);
if (aiGate(d, "proactive", now) !== "cap" || aiGate(d, "note", now) !== "cap" || !d.hush || d.settings.remarks) bad.push("a remark or a note could still ask");
console.log(`the app's own daily gate, started as the harness starts it: ${through} requests, then none`);
console.log(`${items.length} messages, ${total} requests of the app at most (ceiling ${CEILING})`);
for (const b of bad) console.error(`FAIL ${b}`);
process.exit(bad.length ? 1 : 0);
