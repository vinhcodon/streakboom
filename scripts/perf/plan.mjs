// The plan of one measurement segment (issue #9, T5 of ADR-0165, ADR-0192): a scenario file -> the flat list of steps the harness runs, and the
// minutes it takes. Pure functions, tested by plan.test.mjs (CI runs them); the harness (scripts/windows/perf-run.ps1) calls the CLI and only walks
// the steps, so the order, the repeats and the time budget are decided here, in one place.
//
// A scenario: { name, about, env, warmupSec, commandGapSec, sampleSec?, seedPet?, startLine?, phases: [phase | group] }
//   seedPet: "returning" writes pet.json into the test data folder before each launch with scripts/windows/returning-user.ps1 (T5: a returning user).
//   startLine: a pattern of the program's own log that must appear during the warm-up, or the run is VOID (T5: the build logs its cards).
//   phase: { name, commands?: [command], settleSec?, intervals, intervalSec, during?: [string] }
//   group: { group, repeat, phases: [phase] }  (a cycle run `repeat` times in a row: the repeated visits; interval labels are "cycle.interval")
//   command: "text" or { cmd, expect, timeoutMs? }. `expect` is a pattern of the program's own log (duo-log.txt) that must appear after the
//            program took the command, or the run is VOID. Commands that change whether Paws is in the room must say what they expect: the
//            tray press, which ends a visit, would hide Peak if the visit had not started, and the rest of the launch would measure the wrong thing.
// ADR-0192: a segment is at most 85 minutes, with its own slot and lease; no 8-hour run. The estimate is padded (PAD) and the harness also stops
// by itself when the lease has too little time left, so a slow machine ends a segment early rather than running past its lease.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const SEGMENT_MAX_MIN = 85;   // ADR-0192
export const RESTORE_MIN = 3;        // after the last interval: stop, restore by hash, summarise, release
export const COST = { startS: 6, stopS: 6, commandS: 1.5, intervalOverheadS: 1, runOverheadS: 60 };
export const PAD = 1.15;

/** Commands that move Paws in or out of the room (they need an `expect`). */
export const VISIT_COMMANDS = [/^type:@paws\b/i, /^type:call paws$/i, /^press:tray$/, /^cmd:paws:(in|out)$/, /^boxclose$/, /^call$/, /^pawsinvite$/, /^pawsleave$/];

const normCmd = (c) => (typeof c === "string" ? { cmd: c, expect: "", timeoutMs: 0 } : { cmd: c.cmd, expect: c.expect ?? "", timeoutMs: c.timeoutMs ?? 10000 });

/** Problems of a scenario, as plain sentences; an empty list means it can be run. */
export function validate(sc) {
  const p = [];
  if (typeof sc?.name !== "string" || !sc.name) p.push("no name");
  if (typeof sc?.env !== "object" || sc.env === null || Array.isArray(sc.env)) p.push("env is not an object");
  else {
    for (const [k, v] of Object.entries(sc.env)) { if (typeof v !== "string") p.push(`env ${k} is not a string`); if (/KEY|TOKEN|SECRET/i.test(k)) p.push(`env ${k}: no key in a scenario`); }
  }
  // ADR-0205: from 0.12.0 the group visit is on unless STREAKBOOM_DUO=0, so a baseline without it would measure the duo; with older builds "0" is the same as unset
  if (sc?.build === "baseline" && sc?.env?.STREAKBOOM_DUO !== "0") p.push("a baseline sets STREAKBOOM_DUO to \"0\" (ADR-0205: the duo is on without it)");
  if (!(sc?.warmupSec >= 10)) p.push("warm-up under 10 s");
  if (!(sc?.commandGapSec > 0)) p.push("no commandGapSec");
  if (sc?.seedPet !== undefined && sc.seedPet !== "returning") p.push("seedPet is 'returning' (the shared helper) or absent");
  if (sc?.startLine !== undefined) { try { if (typeof sc.startLine !== "string" || !sc.startLine) throw 0; new RegExp(sc.startLine); } catch { p.push("startLine is not a pattern"); } }
  if (!Array.isArray(sc?.phases) || !sc.phases.length) { p.push("no phases"); return p; }
  const names = new Set();
  const phase = (ph, where) => {
    if (!ph?.name) { p.push(`${where}: a phase without a name`); return; }
    if (names.has(ph.name)) p.push(`${ph.name}: phase names are unique`); names.add(ph.name);
    if (!Number.isInteger(ph.intervals) || ph.intervals < 1) p.push(`${ph.name}: intervals must be a whole number of at least 1`);
    if (!(ph.intervalSec >= 10)) p.push(`${ph.name}: an interval is at least 10 s (fewer samples give no stable figure)`);
    for (const c of (ph.commands ?? []).map(normCmd)) {
      if (!c.cmd || /[\r\n]/.test(c.cmd)) p.push(`${ph.name}: one command per line`);
      if (VISIT_COMMANDS.some((re) => re.test(c.cmd)) && !c.expect) p.push(`${ph.name}: '${c.cmd}' moves Paws and needs an expect`);
      if (c.expect) { try { new RegExp(c.expect); } catch { p.push(`${ph.name}: expect '${c.expect}' is not a pattern`); } }
    }
    for (const d of ph.during ?? []) {
      if (typeof d !== "string" || /[\r\n]/.test(d)) p.push(`${ph.name}: one scripted line per entry`);
      else if (VISIT_COMMANDS.some((re) => re.test(d))) p.push(`${ph.name}: '${d}' moves Paws; put it in commands with an expect, not in during`);
    }
    if ((ph.during?.length ?? 0) * sc.commandGapSec > ph.intervalSec) p.push(`${ph.name}: the scripted lines do not fit in one interval`);
  };
  sc.phases.forEach((x, i) => {
    if (x?.group !== undefined) {
      if (!Number.isInteger(x.repeat) || x.repeat < 1) p.push(`${x.group}: repeat must be a whole number of at least 1`);
      if (!Array.isArray(x.phases) || !x.phases.length) p.push(`${x.group}: a group without phases`);
      else x.phases.forEach((ph) => phase(ph, x.group));
    } else phase(x, `phase ${i + 1}`);
  });
  return p;
}

/** The flat steps of one launch: { kind: "cmd", cmd, expect, timeoutMs } | { kind: "wait", sec } | { kind: "interval", phase, label, sec, during }. */
export function steps(sc) {
  const out = [];
  const one = (ph, cycle) => {
    for (const c of (ph.commands ?? []).map(normCmd)) out.push({ kind: "cmd", ...c });
    if (ph.settleSec) out.push({ kind: "wait", sec: ph.settleSec });
    for (let iv = 1; iv <= ph.intervals; iv++) out.push({ kind: "interval", phase: ph.name, label: cycle ? `${cycle}.${iv}` : `${iv}`, sec: ph.intervalSec, during: [...(ph.during ?? [])] });
  };
  for (const x of sc.phases) {
    if (x.group !== undefined) for (let c = 1; c <= x.repeat; c++) for (const ph of x.phases) one(ph, c);
    else one(x, 0);
  }
  return out;
}

/** Seconds of one launch (start, warm-up, steps, stop), unpadded. */
export function launchSeconds(sc) {
  let s = COST.startS + sc.warmupSec + COST.stopS;
  for (const st of steps(sc)) s += st.kind === "cmd" ? COST.commandS : st.kind === "wait" ? st.sec : st.sec + COST.intervalOverheadS;
  return s;
}

/**
 * One segment: blocks of launches of one or more scenarios, run in this order (for the A/B baseline: baseline, T5, baseline).
 * Returns { minutes (padded, whole), needLeaseMinutes, fits, perLaunchMin: { scenario: min } }.
 */
export function segment(blocks) {
  let s = COST.runOverheadS;
  const perLaunchMin = {};
  for (const b of blocks) { const l = launchSeconds(b.scenario); perLaunchMin[b.scenario.name] = Math.round((l / 60) * 10) / 10; s += l * b.launches; }
  const minutes = Math.ceil((s * PAD) / 60);
  return { minutes, needLeaseMinutes: minutes + RESTORE_MIN, fits: minutes <= SEGMENT_MAX_MIN, perLaunchMin };
}

// CLI: node scripts/perf/plan.mjs <scenario.json> <launches> [<scenario.json> <launches> ...]
// Prints JSON { problems, segment, blocks: [{ file, name, env, warmupSec, commandGapSec, sampleSec, launches, steps }] }; exit 2 if a scenario has a
// problem or the segment does not fit in 85 minutes.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.length || args.length % 2) { console.error("usage: node scripts/perf/plan.mjs <scenario.json> <launches> [...]"); process.exit(2); }
  const blocks = [], problems = [];
  for (let i = 0; i < args.length; i += 2) {
    const sc = JSON.parse(readFileSync(args[i], "utf8").replace(/^\uFEFF/, ""));
    const launches = Number(args[i + 1]);
    if (!Number.isInteger(launches) || launches < 1) problems.push(`${args[i]}: launches must be a whole number of at least 1`);
    for (const q of validate(sc)) problems.push(`${args[i]}: ${q}`);
    blocks.push({ file: args[i], scenario: sc, launches });
  }
  const seg = problems.length ? null : segment(blocks);
  if (seg && !seg.fits) problems.push(`the segment takes about ${seg.minutes} min; ADR-0192 allows at most ${SEGMENT_MAX_MIN}: split it`);
  const out = { problems, segment: seg, blocks: problems.length ? [] : blocks.map((b) => ({ file: b.file, name: b.scenario.name, env: b.scenario.env, warmupSec: b.scenario.warmupSec, commandGapSec: b.scenario.commandGapSec, sampleSec: b.scenario.sampleSec ?? 1, seedPet: b.scenario.seedPet ?? "", startLine: b.scenario.startLine ?? "", launches: b.launches, steps: steps(b.scenario) })) };
  console.log(JSON.stringify(out));
  process.exit(problems.length ? 2 : 0);
}
