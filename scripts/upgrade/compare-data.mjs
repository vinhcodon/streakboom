// The upgrade check's live half (ADR-0205): after the new build has run on a folder seeded with an old version's files, nothing the old file stored may be gone,
// and nothing may change except the fields that move by themselves in a run. Prints one line per problem; exit 1 when there is one, 0 when there is none.
//   node scripts/upgrade/compare-data.mjs <old.json> <after.json> [pet|memory]
import fs from "node:fs";
import { pathToFileURL } from "node:url";

// What a run changes by itself: the time it was seen, the mood's drift, today's counters (the fixtures' day is past, so they start again), the session record.
export const VOLATILE = {
  pet: [/^lastSeen$/, /^mood$/, /^ai\./, /^lastCheckIn$/, /^gainDay$/, /^gainToday$/, /^recent(\.|$)/, /^said(\.|$)/, /^bags(\.|$)/, /^telemetry\.days(\.|$)/],
  memory: [/^hours\./, /^weekdays\./, /^sessions$/, /^days$/, /^lastDay$/, /^touches\./, /^parts(\.|$)/, /^seat(\.|$)/],
};

export function leaves(o, at = "") {
  if (o === null || typeof o !== "object") return [[at, o]];
  const kids = Array.isArray(o) ? o.map((v, i) => [String(i), v]) : Object.entries(o);
  if (!kids.length) return [[at, Array.isArray(o) ? "[]" : "{}"]];
  return kids.flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k));
}

/** Problems: a path of the old file that is gone (always), or whose value changed (unless the field is volatile). Arrays may grow: an index is a path. */
export function compare(oldObj, afterObj, kind = "pet") {
  const after = new Map(leaves(afterObj));
  const vol = VOLATILE[kind] ?? [];
  const out = [];
  for (const [k, v] of leaves(oldObj)) {
    const top = k.split(".")[0];
    const volatile = vol.some((r) => r.test(k));
    if (!after.has(k)) {
      // a volatile list or object may be emptied or reshaped by the run; anything else that disappears is lost
      if (!volatile || !leaves(afterObj).some(([a]) => a === top || a.startsWith(top + "."))) out.push(`lost: ${k} (was ${JSON.stringify(v)})`);
    } else if (!volatile && after.get(k) !== v) out.push(`changed: ${k}: ${JSON.stringify(v)} -> ${JSON.stringify(after.get(k))}`);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, kind = "pet"] = process.argv.slice(2);
  const read = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
  let p;
  try { p = compare(read(a), read(b), kind); } catch (e) { console.log(`unreadable: ${e.message}`); process.exit(1); }
  for (const l of p) console.log(l);
  process.exit(p.length ? 1 : 0);
}
