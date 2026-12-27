// The upgrade check's live half (ADR-0205): after the new build has run on a folder seeded with an old version's files, nothing the old file stored may be gone,
// and nothing may change except the fields that move by themselves in a run. Prints one line per problem; exit 1 when there is one, 0 when there is none.
//   node scripts/upgrade/compare-data.mjs <old.json> <after.json> [pet|memory] [run days, e.g. 2026-12-25,2026-12-26]
import fs from "node:fs";
import { pathToFileURL } from "node:url";

// What a run changes by itself: the time it was seen, the mood's drift, today's counters (the fixtures' day is past, so they start again), the session record.
export const VOLATILE = {
  pet: [/^lastSeen$/, /^mood$/, /^ai\./, /^lastCheckIn$/, /^gainDay$/, /^gainToday$/, /^recent(\.|$)/, /^said(\.|$)/, /^bags(\.|$)/, /^telemetry\.days(\.|$)/],
  memory: [/^hours\./, /^weekdays\./, /^sessions$/, /^days$/, /^lastDay$/, /^touches\./, /^parts(\.|$)/, /^seat(\.|$)/],
};

// Changes the program makes on purpose to an old file, each exact: that field, from that value, to that value (the live run of 2026-12-25, C1 c1-c3-live-79).
//   - pet tour.done false -> true: an existing user never gets the tour unasked (+page.svelte, `if (!isNew && !data.tour.done) data = finishTour(data)`);
//   - memory keptCheck -> the day of the run: Peak looked at the kept days today (+page.svelte, `mem = { ...mem, keptCheck: today }`), from "" or an
//     earlier day, never back.
export const ALLOWED = {
  pet: [{ path: "tour.done", ok: (from, to) => from === false && to === true }], // [check:allow-tour]
  memory: [{ path: "keptCheck", ok: (from, to, days) => days.includes(to) && (from === "" || from < to) }], // [check:allow-kept]
};

// Every node of the tree (containers included), by path.
function nodes(o, at = "", out = new Map()) {
  out.set(at, o);
  if (o !== null && typeof o === "object") for (const [k, v] of Array.isArray(o) ? o.map((v, i) => [String(i), v]) : Object.entries(o)) nodes(v, at ? `${at}.${k}` : k, out);
  return out;
}
const kindOf = (v) => (Array.isArray(v) ? "array" : v !== null && typeof v === "object" ? "object" : "value");

export function leaves(o, at = "") {
  if (o === null || typeof o !== "object") return [[at, o]];
  const kids = Array.isArray(o) ? o.map((v, i) => [String(i), v]) : Object.entries(o);
  if (!kids.length) return [[at, Array.isArray(o) ? "[]" : "{}"]];
  return kids.flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k));
}

/** Problems: a path of the old file that is gone (always), or whose value changed (unless the field is volatile or the change is an allowed one). Arrays
 *  and objects may grow: an index or a key is a path, and an empty one is kept when the same path still holds an array (or an object), whatever it now holds. */
export function compare(oldObj, afterObj, kind = "pet", runDays = []) {
  const after = new Map(leaves(afterObj));
  const afterNodes = nodes(afterObj);
  const oldNodes = nodes(oldObj);
  const vol = VOLATILE[kind] ?? [];
  const allowed = ALLOWED[kind] ?? [];
  const out = [];
  for (const [k, v] of leaves(oldObj)) {
    const top = k.split(".")[0];
    const volatile = vol.some((r) => r.test(k));
    const was = oldNodes.get(k);
    if (kindOf(was) !== "value" && afterNodes.has(k) && kindOf(afterNodes.get(k)) === kindOf(was)) continue; // an empty list or object that is still one // [check:empty-same-kind]
    const allow = allowed.find((a) => a.path === k);
    if (allow && after.has(k) && allow.ok(v, after.get(k), runDays)) continue;
    if (!after.has(k)) {
      // a volatile list or object may be emptied or reshaped by the run; anything else that disappears is lost
      if (!volatile || !leaves(afterObj).some(([a]) => a === top || a.startsWith(top + "."))) out.push(`lost: ${k} (was ${JSON.stringify(v)})`);
    } else if (!volatile && after.get(k) !== v) out.push(`changed: ${k}: ${JSON.stringify(v)} -> ${JSON.stringify(after.get(k))}`);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, kind = "pet", days = ""] = process.argv.slice(2);
  const read = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
  let p;
  try { p = compare(read(a), read(b), kind, days.split(",").filter(Boolean)); } catch (e) { console.log(`unreadable: ${e.message}`); process.exit(1); }
  for (const l of p) console.log(l);
  process.exit(p.length ? 1 : 0);
}
