// The arithmetic of the resource measurement (issue #9, ADR-0191): from raw per-process samples to per-interval and per-phase figures.
// Pure functions, tested by summarise.test.mjs on made-up samples (CI runs them), so the method can be checked without a live run.
// The harness (scripts/windows/perf-run.ps1) writes the raw files; `node scripts/perf/summarise.mjs <dir>` writes the summaries.
//
// Why per process: the first measurement (#3) summed the lifetime CPU of the processes alive at two moments and subtracted; a process
// that exits in between takes its CPU with it, and the result can undercount or go negative (Codex, #3, 2026-11-23). Here every process
// is followed by its own key (pid and start time, so a reused pid is a new process), and three CPU figures are given side by side:
//   stable   - only processes alive at both ends of the interval; an interval in which any process starts or exits is marked churn and is
//              not used for this figure (the honest, conservative figure);
//   lastSeen - every process seen in the interval, from its value at the start (or zero if it started inside) to its last sample; a process
//              that exits loses at most one sample period of CPU, and that bound is reported (exits x period x logical cores);
//   job      - the Windows job's own counter, which includes processes that exited (exact, if every process of the app stays in the job;
//              the harness records whether they did).
// Memory: private committed bytes (PrivateMemorySize64) and working set (WorkingSet64), summed over the tree per sample, never mixed.
// CPU is a percentage of ONE logical core over the measured wall time of the interval.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Minimal CSV: a header line, comma-separated, double quotes around a field that needs them, "" for a quote. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  const s = text.replace(/\r\n/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => !(r.length === 1 && r[0] === ""));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""])));
}

export function toCsv(rows) {
  if (!rows.length) return "";
  // every column any row has, in the order first seen (C3's pass on #9): a first row with fewer fields (a rejected interval, a phase without a destroy) must
  // not drop a column from the whole file
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v) => { const t = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [head.join(","), ...rows.map((r) => head.map((h) => cell(r[h])).join(","))].join("\n") + "\n";
}

const num = (v) => (v === "" || v === undefined || v === null ? NaN : Number(v));

/**
 * Raw sample rows (one per process per sample) -> samples grouped by interval.
 * Columns: launch, phase, interval, sample, t_ms, pid, start, name, cpu_s, private_b, ws_b, job_cpu_s (same on every row of a sample, or empty),
 * in_job (1 in the job, 0 outside it, -1 or empty unknown).
 */
export function groupIntervals(rows) {
  const byInterval = new Map();
  for (const r of rows) {
    const key = `${r.launch}|${r.phase}|${r.interval}`;
    if (!byInterval.has(key)) byInterval.set(key, { launch: r.launch, phase: r.phase, interval: r.interval, samples: new Map() });
    const iv = byInterval.get(key);
    if (!iv.samples.has(r.sample)) iv.samples.set(r.sample, { t: num(r.t_ms), jobCpu: num(r.job_cpu_s), sysBusy: num(r.sys_busy_s), power: r.power ?? "", plan: r.plan ?? "", procs: new Map() });
    const smp = iv.samples.get(r.sample);
    smp.procs.set(`${r.pid}@${r.start}`, { pid: r.pid, name: r.name, cpu: num(r.cpu_s), priv: num(r.private_b), ws: num(r.ws_b), inJob: r.in_job, kind: r.kind });
  }
  return [...byInterval.values()].map((iv) => ({ ...iv, samples: [...iv.samples.values()].sort((a, b) => a.t - b.t) }));
}

/** One interval -> its figures. `cores` is the number of logical cores (for the exit-loss estimate); `periodS` is kept for older callers (the actual gaps are used). */
export function summariseInterval(iv, { cores = 1, periodS = 1 } = {}) {
  const s = iv.samples;
  const out = { launch: iv.launch, phase: iv.phase, interval: iv.interval, samples: s.length };
  // the power with every sample (C1 on #9): one source and one plan for the whole interval, or "mixed", which makes the interval invalid
  const one = (vals) => { const u = [...new Set(vals)]; return u.length === 1 ? u[0] : "mixed"; };
  out.power = one(s.map((x) => x.power ?? "")); out.power_plan = one(s.map((x) => x.plan ?? ""));
  // Codex on #9 (00146c3): an older samples.csv has no power columns: readable, its power is "unverified", nothing else changes
  if (out.power === "" && out.power_plan === "") { out.power = "unverified"; out.power_plan = "unverified"; }
  // a source or plan that could not be read in any sample leaves the interval out of the controlled comparison; its raw rows stay
  // a sample whose power cell is empty in a file that has the columns (a row cut off) counts as unknown too (C3's pass on #9)
  const newFormat = out.power !== "unverified";
  const srcUnknown = s.filter((x) => x.power === "unknown" || (newFormat && x.power === "")).length, planUnknown = s.filter((x) => x.plan === "unknown" || (newFormat && x.plan === "")).length;
  if (s.length < 2) return { ...out, valid: false, note: "fewer than two samples" };
  const first = s[0], last = s[s.length - 1];
  // C3's pass on #9: a figure is never called valid on a cut-off input: every sample needs its time (increasing), every process row its CPU and memory
  const badTime = s.some((x, i) => !Number.isFinite(x.t) || (i > 0 && !(x.t > s[i - 1].t)));
  const cutRows = s.reduce((n, x) => n + [...x.procs.values()].filter((p) => !Number.isFinite(p.cpu) || !Number.isFinite(p.priv) || !Number.isFinite(p.ws)).length, 0);
  if (badTime) return { ...out, valid: false, note: "a sample time is missing or not increasing: interval rejected" };
  const wallS = (last.t - first.t) / 1000;
  out.wall_s = round(wallS, 2);
  out.t0_ms = first.t; out.t1_ms = last.t;
  // which processes were seen, and where
  const seen = new Map(); // key -> { firstIdx, lastIdx }
  s.forEach((smp, i) => { for (const k of smp.procs.keys()) { const e = seen.get(k); if (e) e.lastIdx = i; else seen.set(k, { firstIdx: i, lastIdx: i }); } });
  const started = [...seen].filter(([, e]) => e.firstIdx > 0).map(([k]) => k);
  const exited = [...seen].filter(([, e]) => e.lastIdx < s.length - 1).map(([k]) => k);
  out.procs_min = Math.min(...s.map((x) => x.procs.size));
  out.procs_max = Math.max(...s.map((x) => x.procs.size));
  out.started = started.length;
  out.exited = exited.length;
  out.churn = started.length + exited.length > 0;
  // stable: alive at both ends
  let stable = 0;
  for (const [k, e] of seen) if (e.firstIdx === 0 && e.lastIdx === s.length - 1) stable += last.procs.get(k).cpu - first.procs.get(k).cpu;
  out.cpu_stable_pct = out.churn ? "" : round(pct(stable, wallS), 1);
  // lastSeen: everyone, from start (or zero if started inside) to the last sample seen
  let lastSeen = 0;
  for (const [k, e] of seen) {
    const a = e.firstIdx === 0 ? s[0].procs.get(k).cpu : 0;
    const b = s[e.lastIdx].procs.get(k).cpu;
    lastSeen += b - a;
  }
  out.cpu_lastseen_pct = round(pct(lastSeen, wallS), 1);
  // An estimate, not a bound (Codex on #9): each observed exit may have burned at most every core for the actual gap after its last sample. It assumes
  // the exits were observed; a process that started and ended between two samples was never seen and is not in it.
  let lostS = 0;
  for (const [, e] of seen) if (e.lastIdx < s.length - 1) lostS += ((s[e.lastIdx + 1].t - s[e.lastIdx].t) / 1000) * cores;
  out.lastseen_loss_est_pct = round(pct(lostS, wallS), 1);
  // job coverage: every process seen in every sample inside the job, or not (Codex on #9). Only a complete job gives the job figure and the
  // machine's other load on its basis; partial (a process outside) and unknown (membership -1 or empty) are kept apart, never in the same column.
  const outside = [...seen.keys()].filter((k) => s.some((x) => x.procs.get(k)?.inJob === "0"));
  const unknown = [...seen.keys()].filter((k) => !outside.includes(k) && s.some((x) => x.procs.has(k) && x.procs.get(k).inJob !== "1"));
  out.procs_outside_job = outside.length;
  out.procs_unknown_job = unknown.length;
  const hasJob = Number.isFinite(first.jobCpu) && Number.isFinite(last.jobCpu);
  out.job_coverage = !hasJob ? "none" : outside.length ? "partial" : unknown.length ? "unknown" : "complete";
  const jobS = hasJob ? last.jobCpu - first.jobCpu : NaN;
  out.cpu_job_pct = out.job_coverage === "complete" ? round(pct(jobS, wallS), 1) : "";
  out.cpu_job_incomplete_pct = out.job_coverage === "partial" || out.job_coverage === "unknown" ? round(pct(jobS, wallS), 1) : "";
  // the machine's other load: all cores' busy time minus the app's, in % of one core. Complete: minus the job. Otherwise an estimate, apart: minus the
  // job and the processes seen outside it (partial or unknown), or minus lastSeen when there is no job counter.
  const cpuOf = (k) => { const e = seen.get(k); return s[e.lastIdx].procs.get(k).cpu - (e.firstIdx === 0 ? s[0].procs.get(k).cpu : 0); };
  const busyS = Number.isFinite(first.sysBusy) && Number.isFinite(last.sysBusy) ? last.sysBusy - first.sysBusy : NaN;
  out.machine_other_pct = ""; out.machine_other_incomplete_pct = ""; out.machine_other_basis = "";
  if (Number.isFinite(busyS)) {
    if (out.job_coverage === "complete") { out.machine_other_pct = round(Math.max(0, pct(busyS - jobS, wallS)), 1); out.machine_other_basis = "job"; }
    else if (hasJob) { out.machine_other_incomplete_pct = round(Math.max(0, pct(busyS - jobS - sum(outside.map(cpuOf)), wallS)), 1); out.machine_other_basis = "job+outside"; }
    else { out.machine_other_incomplete_pct = round(Math.max(0, pct(busyS - lastSeen, wallS)), 1); out.machine_other_basis = "lastseen"; }
  }
  // memory: summed over the tree per sample
  const privMb = s.map((x) => sum([...x.procs.values()].map((p) => p.priv)) / 1048576);
  const wsMb = s.map((x) => sum([...x.procs.values()].map((p) => p.ws)) / 1048576);
  out.private_mb_mean = round(mean(privMb), 1); out.private_mb_min = round(Math.min(...privMb), 1); out.private_mb_max = round(Math.max(...privMb), 1);
  out.ws_mb_mean = round(mean(wsMb), 1); out.ws_mb_min = round(Math.min(...wsMb), 1); out.ws_mb_max = round(Math.max(...wsMb), 1);
  Object.assign(out, kindMemory(s));
  const negative = stable < -1e-9 || lastSeen < -1e-9;
  const powerChanged = out.power === "mixed" || out.power_plan === "mixed";
  const cutNote = cutRows ? `${cutRows} process row(s) cut off (CPU or memory missing): interval rejected, the raw rows are kept` : "";
  const unknownNote = [srcUnknown ? `the power source was unknown in ${srcUnknown} of ${s.length} samples` : "", planUnknown ? `the power plan was unknown in ${planUnknown} of ${s.length} samples` : ""].filter(Boolean).join("; ");
  out.valid = !negative && !powerChanged && !unknownNote && !cutNote;
  out.note = cutNote ? cutNote : negative ? "negative CPU delta: a counter went backwards; interval rejected" : unknownNote ? `${unknownNote}: not usable for a controlled comparison, the raw rows are kept` : powerChanged ? "the power source or plan changed inside the interval; interval rejected" : out.churn ? "churn: the stable figure is not given" : "";
  return out;
}

/**
 * Where the memory sits (C1 on #9): the private MB of each kind of process (main, browser, renderer, gpu, utility, crashpad, other, unknown; from the
 * sampler's `kind`), each the mean over the interval's samples of that kind's sum, so the kinds add up to private_mb_mean. A process with no kind in a
 * sample that has the column is unknown, never another kind. Plus the renderers seen (renderers) and the largest renderer's own mean (renderer_max_mb).
 * Samples written before the column existed give empty figures.
 */
export const KINDS = ["main", "browser", "renderer", "gpu", "utility", "crashpad", "other", "unknown"];
function kindMemory(s) {
  const out = {};
  const hasKind = s.some((x) => [...x.procs.values()].some((p) => p.kind !== undefined));
  if (!hasKind) { for (const k of KINDS) out[`private_mb_${k}`] = ""; out.renderers = ""; out.renderer_max_mb = ""; return out; }
  const kindOf = (p) => (KINDS.includes(p.kind) ? p.kind : "unknown");
  for (const k of KINDS) out[`private_mb_${k}`] = round(mean(s.map((x) => sum([...x.procs.values()].filter((p) => kindOf(p) === k).map((p) => p.priv)) / 1048576)), 1);
  const per = new Map();
  for (const x of s) for (const [key, p] of x.procs) if (kindOf(p) === "renderer") { if (!per.has(key)) per.set(key, []); per.get(key).push(p.priv / 1048576); }
  out.renderers = per.size;
  out.renderer_max_mb = per.size ? round(Math.max(...[...per.values()].map(mean)), 1) : "";
  return out;
}

/**
 * Interval figures -> one row per phase and power state: the spread over intervals and over launches, valid intervals only. Intervals of a different
 * power source or plan are never pooled (C1 on #9): each gets its own row, and the intervals with a change inside ("mixed") a row of their own.
 */
export function summarisePhases(intervals) {
  const phases = new Map();
  for (const iv of intervals) { const k = `${iv.phase}|${iv.power ?? ""}|${iv.power_plan ?? ""}|${iv.after_destroy ?? ""}`; if (!phases.has(k)) phases.set(k, []); phases.get(k).push(iv); }
  return [...phases].map(([, all]) => {
    const phase = all[0].phase;
    const ok = all.filter((x) => x.valid);
    const stat = (key) => {
      const v = ok.map((x) => x[key]).filter((x) => x !== "" && Number.isFinite(x));
      return v.length ? { n: v.length, median: round(median(v), 1), min: round(Math.min(...v), 1), max: round(Math.max(...v), 1) } : { n: 0, median: "", min: "", max: "" };
    };
    const row = { phase, power: all[0].power ?? "", power_plan: all[0].power_plan ?? "", after_destroy: all[0].after_destroy ?? "", launches: new Set(all.map((x) => x.launch)).size, intervals: all.length, valid: ok.length, churn_intervals: ok.filter((x) => x.churn).length, card_intervals: all.filter((x) => x.card).length, remark_intervals: ok.filter((x) => x.remark).length };
    // the scripted messages: planned and actually written, over all intervals of the phase (a shortfall means the interval ended with lines queued)
    const talked = all.filter((x) => x.intended_msgs !== "" && x.intended_msgs !== undefined);
    row.talk_intended = talked.length ? sum(talked.map((x) => x.intended_msgs)) : "";
    row.talk_issued = talked.length ? sum(talked.map((x) => x.issued_msgs)) : "";
    // beside them, the "line " and "call " rows logged in the phase's intervals: totals, not replies to a given message (Codex on #9)
    const counted = all.filter((x) => x.lines_total !== undefined && x.lines_total !== "");
    row.lines_total = counted.length ? sum(counted.map((x) => x.lines_total)) : "";
    row.calls_total = counted.length ? sum(counted.map((x) => x.calls_total)) : "";
    // coverage of the valid intervals: the denominators of the job figures (each figure's own _n says how many intervals it rests on)
    for (const c of ["complete", "partial", "unknown", "none"]) row[`job_${c}`] = ok.filter((x) => x.job_coverage === c).length;
    for (const key of ["cpu_stable_pct", "cpu_lastseen_pct", "cpu_job_pct", "cpu_job_incomplete_pct", "private_mb_mean", "ws_mb_mean", "machine_other_pct", "machine_other_incomplete_pct", ...KINDS.map((k) => `private_mb_${k}`), "renderer_max_mb"]) {
      const st = stat(key);
      row[`${key}_n`] = st.n; row[`${key}_median`] = st.median; row[`${key}_min`] = st.min; row[`${key}_max`] = st.max;
    }
    const walls = all.map((x) => x.wall_s).filter(Number.isFinite);
    row.wall_s_min = walls.length ? Math.min(...walls) : ""; row.wall_s_max = walls.length ? Math.max(...walls) : "";
    return row;
  });
}

/**
 * Memory over a repeated phase (the repeated visits of T5): per launch and phase, the private and working-set means of the first and the last
 * interval in order (labels "cycle.interval" or "interval", compared as numbers), and the change. A rise that does not level off is a finding;
 * one segment of at most 85 minutes cannot show a trend of hours (ADR-0192), and the report says so.
 */
export function trend(intervals) {
  const key = (l) => String(l).split(".").map(Number);
  const cmp = (a, b) => { const x = key(a.interval), y = key(b.interval); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d; } return 0; };
  const groups = new Map();
  for (const iv of intervals) { if (!iv.valid) continue; const k = `${iv.launch}|${iv.phase}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(iv); }
  return [...groups.values()].filter((g) => g.length >= 2).map((g) => {
    const s = [...g].sort(cmp), a = s[0], b = s[s.length - 1];
    return { launch: a.launch, phase: a.phase, intervals: s.length, first: a.interval, last: b.interval,
      power: new Set(s.map((x) => `${x.power ?? ""}|${x.power_plan ?? ""}`)).size === 1 ? (a.power ?? "") : "mixed", // a change between first and last is said, not hidden
      private_mb_first: a.private_mb_mean, private_mb_last: b.private_mb_mean, private_mb_change: round(b.private_mb_mean - a.private_mb_mean, 1),
      ws_mb_first: a.ws_mb_mean, ws_mb_last: b.ws_mb_mean, ws_mb_change: round(b.ws_mb_mean - a.ws_mb_mean, 1) };
  });
}

/**
 * The command channel per message: write to receipt (the runner's proxy: the program consumed the file), per command that sends a message
 * ("type:"), its write being the earliest unpaired write of the same text before its receipt (FIFO), so two identical commands never share one.
 * Per-message reply latency is NOT given (Codex on #9, 2026-12-24): a reply has no id tying it to its message, so with messages a few seconds
 * apart any window (receipt to receipt, write to write, or a heuristic cut) can give a late line of one message to the next as a short reply.
 * Lines and calls are counted only as totals per interval, phase and launch (markReplies, launchTotals). Raw events and the log are kept.
 */
export function latency(events) {
  const byLaunch = new Map();
  for (const e of events) { if (!byLaunch.has(e.launch)) byLaunch.set(e.launch, []); byLaunch.get(e.launch).push({ ...e, t: num(e.t_ms) }); }
  const out = [];
  for (const [launch, evs] of byLaunch) {
    evs.sort((a, b) => a.t - b.t);
    const pending = [];
    for (const e of evs) {
      if (e.kind === "written") pending.push(e);
      else if (e.kind === "received") {
        const i = pending.findIndex((w) => w.cmd === e.cmd);
        const w = i >= 0 ? pending.splice(i, 1)[0] : null;
        if (e.cmd.startsWith("type:")) out.push({ launch, cmd: e.cmd, channel_ms: w ? e.t - w.t : "" });
      }
    }
  }
  return out;
}

function parseLog(logLines) { return logLines.map((l) => { const m = /^(\d+) (.*)$/.exec(String(l).trim()); return m ? { t: Number(m[1]), text: m[2] } : null; }).filter(Boolean); }

/** Each interval's totals of "line " and "call " rows in [t0_ms, t1_ms): lines_total and calls_total. Totals, not replies to a given message. */
export function markReplies(intervals, logLines) {
  const log = parseLog(logLines);
  return intervals.map((iv) => {
    const t0 = num(iv.t0_ms), t1 = num(iv.t1_ms);
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return { ...iv, lines_total: "", calls_total: "" }; // no span, no count (not 0)
    const inIv = log.filter((l) => l.t >= t0 && l.t < t1);
    return { ...iv, lines_total: inIv.filter((l) => l.text.startsWith("line ")).length, calls_total: inIv.filter((l) => l.text.startsWith("call ")).length };
  });
}

/**
 * Per launch: the scripted messages planned and written (summed over its intervals), and the totals of "line " and "call " rows from its
 * "launched" to its "stopped" event, all of the launch, not only its sampled intervals. Totals, not replies to a given message.
 */
export function launchTotals(intervals, events, logLines) {
  const log = parseLog(logLines);
  const launches = [...new Set(events.filter((e) => e.kind === "launched" || e.kind === "stopped").map((e) => e.launch))];
  return launches.map((launch) => {
    const from = num(events.find((e) => e.launch === launch && e.kind === "launched")?.t_ms);
    const to = num(events.find((e) => e.launch === launch && e.kind === "stopped")?.t_ms);
    const inL = Number.isFinite(from) && Number.isFinite(to) ? log.filter((l) => l.t >= from && l.t < to) : [];
    const ivs = intervals.filter((x) => x.launch === launch && x.intended_msgs !== "" && x.intended_msgs !== undefined);
    return { launch, msgs_intended: ivs.length ? sum(ivs.map((x) => x.intended_msgs)) : "", msgs_issued: ivs.length ? sum(ivs.map((x) => x.issued_msgs)) : "", // no talk events: no count
      lines_total: Number.isFinite(to) ? inL.filter((l) => l.text.startsWith("line ")).length : "", calls_total: Number.isFinite(to) ? inL.filter((l) => l.text.startsWith("call ")).length : "" };
  });
}

/**
 * ADR-0203 in T5 (C1 on #9): the closed box's window is destroyed 45 s after it was hidden, and 5a_closed_kept / 5b_after_destroy sit on either side of that
 * moment. Per launch with both phases: the gap from the end of the last 5a interval to the start of the first 5b interval, the time of the build's
 * "box destroyed after 45 s hidden" (the first from 10 s before 5a to the end of 5b), whether it fell in the gap, and the first "box built" after it.
 * The 5b intervals get after_destroy "yes" only when it did, else "no" (never called after-destroy without the line in the gap); phases.csv keeps the
 * two apart. Other intervals are left as they are.
 */
export const DESTROY_LINE = "box destroyed after 45 s hidden";
export const IDLE_DESTROY_MS = 45000;
/** The window number a line ends with ("... (window N)"), or null for a log written before the builds numbered their windows. */
export function windowOf(text) { const m = /\(window (\d+)\)\s*$/.exec(text); return m ? Number(m[1]) : null; }
/**
 * C1 on #9: the destroy tied to its window. The last "box hidden (window N)" of the destroyed window before the destroy gives hidden_ms and
 * hidden_to_destroy_ms. Under 45 s (times the run's time scale for a dry run) is an early destroy; past 45 s plus the first retry after an unanswered ask
 * (LATE_SLACK_MS, at least 500 ms at a small time scale) a late one: the box was held, so 5a and 5b are not the two sides of a plain idle destroy (Codex on
 * #9, 814bc2b). The rebuild is the first "box built" after the destroy within the same launch, and its number must be greater than the destroyed one (a
 * failed build may use one up, so only greater, with the difference). A destroy line without a window number, or without its "box hidden" line, cannot be
 * checked: that is a flag too, so nothing is claimed from it.
 */
export const LATE_SLACK_MS = 2000;
function windowFigures(log, d, built, timeScale = 1) {
  const empty = { destroyed_window: "", built_window: "", window_step: "", hidden_ms: "", hidden_to_destroy_ms: "" };
  if (!d) return { ...empty, flags: [] };
  const dw = windowOf(d.text);
  if (dw === null) return { ...empty, flags: ["the destroy line has no window number: early, late and the rebuild cannot be checked"] };
  const hidden = log.filter((l) => l.text.startsWith("box hidden") && windowOf(l.text) === dw && l.t <= d.t).at(-1);
  const bw = built ? windowOf(built.text) : null;
  const flags = [];
  const gap = hidden ? d.t - hidden.t : null;
  const late = IDLE_DESTROY_MS * timeScale + Math.max(LATE_SLACK_MS * timeScale, 500);
  if (gap !== null && gap < IDLE_DESTROY_MS * timeScale) flags.push(`early destroy: ${gap} ms after the box was hidden`);
  if (gap !== null && gap > late) flags.push(`late destroy: ${gap} ms after the box was hidden (more than ${late} ms)`);
  if (!hidden) flags.push(`no "box hidden" line of window ${dw} before the destroy`);
  if (built && bw === null) flags.push("the rebuild's line has no window number");
  if (bw !== null && bw <= dw) flags.push(`the rebuild's window ${bw} is not greater than the destroyed ${dw}`);
  return { destroyed_window: dw, built_window: bw ?? "", window_step: bw !== null ? bw - dw : "", hidden_ms: hidden ? hidden.t : "", hidden_to_destroy_ms: gap ?? "", flags };
}
/**
 * `bounds`: launch -> { from, to } (ms of its "launched" and "stopped" events), so that neither the destroy nor the rebuild is looked for in another launch;
 * without them (the CLI always gives them), the launch's last sampled time ends it. Every lookup reads only the launch's own part of the log, since window
 * numbers start again in every launch (Codex on #9, fb429a6). The comparison (Codex on #9, 814bc2b and fb429a6), raw rows and notes kept:
 * - 5b: after_destroy "yes" only with a clean destroy in the gap and an interval that ends before the launch's next "box built" (an interval at or after a
 *   rebuild is "rebuilt" and rejected); "unverified" (rejected) when the destroy in the gap is flagged; "no" when it is missing or outside the gap.
 * - 5a: kept_box "yes" only when the box is shown to be there and hidden for the whole interval: the destroyed window's last "box hidden" came at or before
 *   the interval's start, its destroy is clean and after the interval's end, and no "box built", "box lost" or "box hidden" line falls inside. The build logs
 *   no line when a hidden box is shown again, so a show is seen only through a later hide (inside, or the last one after the start) or a destroy that is
 *   late or missing. "no" on evidence against it, "unverified" without a clean destroy to prove it; both are rejected.
 */
export function markDestroy(intervals, logLines, sampleRows = [], timeScale = 1, bounds = {}) {
  const log = parseLog(logLines);
  const rows = [];
  const after = new Map(); // launch -> { mark, why }
  for (const launch of [...new Set(intervals.map((x) => x.launch))]) {
    const mine = intervals.filter((x) => x.launch === launch && Number.isFinite(num(x.t0_ms)) && Number.isFinite(num(x.t1_ms)));
    const of = (name) => mine.filter((x) => String(x.phase).endsWith("/" + name));
    const a = of("5a_closed_kept"), b = of("5b_after_destroy");
    if (!a.length || !b.length) continue;
    const lFrom = Number.isFinite(num(bounds[launch]?.from)) ? num(bounds[launch].from) : -Infinity;
    const lTo = Number.isFinite(num(bounds[launch]?.to)) ? num(bounds[launch].to) : Math.max(...mine.map((x) => num(x.t1_ms)));
    const from = Math.max(...a.map((x) => num(x.t1_ms))), to = Math.min(...b.map((x) => num(x.t0_ms)));
    const lo = Math.max(lFrom, Math.min(...a.map((x) => num(x.t0_ms))) - 10000), hi = Math.max(...b.map((x) => num(x.t1_ms)));
    const logL = log.filter((l) => l.t >= lFrom && l.t <= lTo); // this launch's lines only
    const d = logL.find((l) => l.text.startsWith(DESTROY_LINE) && l.t >= lo && l.t <= hi);
    const built = d ? logL.find((l) => l.text.startsWith("box built") && l.t > d.t) : undefined;
    const inGap = Boolean(d) && d.t >= from && d.t < to;
    const { flags, ...wf } = windowFigures(logL, d, built, timeScale);
    const clean = inGap && !flags.length;
    after.set(launch, { mark: !inGap ? "no" : clean ? "yes" : "unverified", why: flags.join("; "), built: built ? built.t : null,
      // the 5a side: the hide the destroy counted from, whether the destroy is clean wherever it fell, and the box lines that tell of a show or a loss
      hidden: d && wf.hidden_ms !== "" ? wf.hidden_ms : null, dClean: Boolean(d) && !flags.length, d: d ? d.t : null,
      boxLines: logL.filter((l) => /^box (built|lost|hidden)/.test(l.text)) });
    // the processes that ended in the gap: seen at the last 5a sample, absent from the first 5b sample (C1 on #9). The sampler reads kinds and lifetimes, not
    // which window a renderer drew, so one renderer that ended there is a candidate for the box's, never identified (Codex on #9, 814bc2b); more than one:
    // all are named and none is chosen (never by size). The whole tree's figures before and after stay the result.
    const at = (t) => sampleRows.filter((r) => r.launch === launch && num(r.t_ms) === t);
    const beforeRows = at(from), afterRows = at(to);
    const afterKeys = new Set(afterRows.map((r) => `${r.pid}@${r.start}`));
    const ended = beforeRows.filter((r) => !afterKeys.has(`${r.pid}@${r.start}`));
    const endedR = ended.filter((r) => r.kind === "renderer");
    const mb = (r) => round(num(r.private_b) / 1048576, 1);
    const list = (a) => a.map((r) => `${r.pid}:${r.kind || "unknown"}:${mb(r)}`).join(";");
    // only with a clean destroy in the gap: else a renderer that ended there (the bubble's own idle destroy) would be named as the box's
    const none = { box_renderer_pid: "", box_renderer_mb: "" };
    const box = !sampleRows.length ? {}
      : !beforeRows.length || !afterRows.length ? { ...none, box_renderer: "unknown: no sample rows at an end of the gap" }
      : !clean ? { ...none, box_renderer: inGap ? "none named: the destroy in the gap is flagged" : "none named: no box destroy in the gap" }
      : endedR.length === 1 ? { box_renderer_pid: endedR[0].pid, box_renderer_mb: mb(endedR[0]), box_renderer: "candidate: the one renderer that ended in the gap (not linked to the window)" }
      : { ...none, box_renderer: endedR.length ? "none named: more than one renderer ended" : "no renderer ended in the gap" };
    const base = !d ? "no destroy line: 5b is not after a destroy" : inGap ? (clean ? "" : "the destroy in the gap is flagged: 5b is out of the after-destroy comparison") : d.t < from ? "the destroy came before the gap (inside 5a): 5b is not called after-destroy, and the 5a intervals after it are rejected" : "the destroy came after the gap (inside 5b): 5b is not called after-destroy";
    rows.push({ launch, gap_from_ms: from, gap_to_ms: to, destroyed_ms: d ? d.t : "", in_gap: inGap ? 1 : 0, built_ms: built ? built.t : "", ...wf,
      ...(sampleRows.length ? { ended_in_gap: beforeRows.length && afterRows.length ? list(ended) : "", ...box } : {}),
      note: [base, ...flags].filter(Boolean).join("; ") });
  }
  const addNote = (iv, n) => ({ ...iv, valid: false, note: iv.note ? `${iv.note}; ${n}` : n });
  return { intervals: intervals.map((iv) => {
    const ph = String(iv.phase);
    const t0 = num(iv.t0_ms), t1 = num(iv.t1_ms);
    if (ph.endsWith("/5b_after_destroy") && after.has(iv.launch)) {
      const { mark, why, built } = after.get(iv.launch);
      if (mark === "unverified") return addNote({ ...iv, after_destroy: mark }, `the destroy in the gap is flagged (${why}): out of the after-destroy comparison`);
      if (mark === "yes" && built !== null && built <= t1) return addNote({ ...iv, after_destroy: "rebuilt" }, `the box was built again at ${built}, before this interval ended: out of the no-box comparison`);
      return { ...iv, after_destroy: mark };
    }
    if (ph.endsWith("/5a_closed_kept") && after.has(iv.launch)) {
      const { hidden, dClean, d, boxLines } = after.get(iv.launch);
      const inside = boxLines.filter((l) => l.t > t0 && l.t <= t1); // a hide at the very start is the box already hidden
      const no = d !== null && d <= t1 ? `the box was destroyed at ${d}, before this interval ended`
        : inside.length ? `"${inside[0].text}" at ${inside[0].t}, inside this interval`
        : hidden !== null && hidden > t0 ? `the box was hidden again at ${hidden}, after this interval began`
        : "";
      const unv = no ? "" : d === null ? "no box destroy in this launch shows the box stayed there, hidden" : !dClean ? "the destroy is flagged, so it does not show the box stayed hidden" : hidden === null ? "no hide of the destroyed window before it" : "";
      if (no) return addNote({ ...iv, kept_box: "no" }, `${no}: not a kept box`);
      if (unv) return addNote({ ...iv, kept_box: "unverified" }, `${unv}: out of the kept-box comparison`);
      return { ...iv, kept_box: "yes" };
    }
    return iv;
  }), rows };
}

/**
 * The scripted messages of each interval: the runner writes one "talk" event per interval with "<phase>|<interval>|<intended>|<issued>", since
 * Sample-Interval can end with lines still queued (Codex on #9). Intervals get intended_msgs and issued_msgs ("" when the interval had none planned).
 */
export function markTalk(intervals, events) {
  const talk = new Map();
  for (const e of events) {
    if (e.kind !== "talk") continue;
    const [phase, interval, intended, issued] = String(e.cmd).split("|");
    talk.set(`${e.launch}|${phase}|${interval}`, { intended: Number(intended), issued: Number(issued) });
  }
  return intervals.map((iv) => {
    const t = talk.get(`${iv.launch}|${iv.phase}|${iv.interval}`);
    return { ...iv, intended_msgs: t ? t.intended : "", issued_msgs: t ? t.issued : "" };
  });
}

/**
 * The cards the program showed, from its own log: "<ms> panel open <name>" opens one, "<ms> panel closed" closes it.
 * A card still open when the next launch starts (`launchStarts`, ms) ends there, since the program was stopped.
 */
export function cardSpans(logLines, launchStarts = []) {
  const log = logLines.map((l) => { const m = /^(\d+) panel (open (\S+)|closed)\s*$/.exec(l.trim()); return m ? { t: Number(m[1]), open: m[3] ?? null } : null; }).filter(Boolean).sort((a, b) => a.t - b.t);
  const starts = [...launchStarts].sort((a, b) => a - b);
  const spans = [];
  let cur = null;
  const end = (t) => { const cut = starts.find((s) => s > cur.from && s <= t); spans.push({ ...cur, to: cut ?? t }); cur = null; };
  for (const l of log) {
    if (cur) end(l.t);
    if (l.open) cur = { name: l.open, from: l.t };
  }
  if (cur) end(Infinity);
  return spans;
}

/** An interval during which a card was open is not idle: it is marked invalid (T5, C1 2026-12-24), with the card's name. */
export function markCards(intervals, spans) {
  return intervals.map((iv) => {
    if (!Number.isFinite(iv.t0_ms) || !Number.isFinite(iv.t1_ms)) return { ...iv, card: "" };
    const hit = spans.filter((c) => c.from <= iv.t1_ms && c.to >= iv.t0_ms);
    if (!hit.length) return { ...iv, card: "" };
    const names = [...new Set(hit.map((c) => c.name))].join("+");
    return { ...iv, valid: false, card: names, note: `a card was open (${names}); interval rejected` + (iv.note ? `; ${iv.note}` : "") };
  });
}

/**
 * The pet's own unprompted remarks ("<ms> proactive <trigger>"): only a T5 launch is long enough to get one (10-15 min after the start), so the
 * arms differ there (C1, 2026-12-24). An interval that contains one is marked (`remark`), not rejected; phases are reported with and without them.
 */
export function markRemarks(intervals, logLines) {
  const at = logLines.map((l) => { const m = /^(\d+) proactive (\S+)/.exec(l.trim()); return m ? { t: Number(m[1]), what: m[2] } : null; }).filter(Boolean);
  return intervals.map((iv) => {
    const hit = Number.isFinite(iv.t0_ms) && Number.isFinite(iv.t1_ms) ? at.filter((r) => r.t >= iv.t0_ms && r.t <= iv.t1_ms) : [];
    return { ...iv, remark: [...new Set(hit.map((r) => r.what))].join("+") };
  });
}

function pct(cpuS, wallS) { return wallS > 0 ? (cpuS / wallS) * 100 : NaN; }
function sum(a) { return a.reduce((x, y) => x + (Number.isFinite(y) ? y : 0), 0); }
function mean(a) { return a.length ? sum(a) / a.length : NaN; }
function median(a) { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function round(v, d) { if (!Number.isFinite(v)) return ""; const f = 10 ** d; return Math.round(v * f) / f; }

/**
 * Codex on #9 (00146c3, 814bc2b): the power of the session as a whole. "continuous AC" only on complete evidence: every launch that has samples has its own
 * readable check at its start (an events.csv row "power", "<source>|<plan>"), every sample says AC with one plan, power-log.json says the System log was
 * read, and power-events.csv exists with exactly as many rows as the log counted, none of them (0 rows and a header is the valid case). Evidence against it
 * (a source other than AC in a sample or a check, two plans, or any event row) gives "not continuous AC", also when other parts are missing; anything
 * missing, unreadable or malformed gives "unverified". `powerLog`: the parsed power-log.json, or null when absent; `powerEvents`: the rows of
 * power-events.csv, or null when the file is absent.
 */
export function sessionPower(sampleRows, events, powerLog, powerEvents = null) {
  const not = [], unv = [];
  const withCols = sampleRows.filter((r) => r.power !== undefined);
  if (!sampleRows.length) unv.push("no samples");
  else if (withCols.length < sampleRows.length) unv.push(withCols.length ? `${sampleRows.length - withCols.length} sample rows have no power columns` : "the samples have no power columns (an older run)");
  const srcs = [...new Set(withCols.map((r) => r.power))], plans = new Set(withCols.map((r) => r.plan).filter((p) => p && p !== "unknown"));
  const bad = (v) => v === "unknown" || v === "" || v === undefined;
  if (srcs.some((x) => !bad(x) && x !== "AC")) not.push(`samples on ${srcs.filter((x) => !bad(x)).join(", ")}`);
  const srcBad = withCols.filter((r) => bad(r.power)).length, planBad = withCols.filter((r) => bad(r.plan)).length;
  if (srcBad) unv.push(`the source was unknown or empty in ${srcBad} samples`);
  if (planBad) unv.push(`the plan was unknown or empty in ${planBad} samples`);
  const checks = events.filter((e) => e.kind === "power").map((e) => { const parts = String(e.cmd ?? "").split("|"); return { launch: e.launch, src: parts[0] ?? "", plan: parts[1] ?? "", ok: parts.length === 2 }; });
  for (const c of checks) {
    if (c.src && !bad(c.src) && c.src !== "AC") not.push(`launch ${c.launch} started on ${c.src}`);
    if (c.plan && !bad(c.plan)) plans.add(c.plan);
  }
  // every launch with samples needs its own readable check (one somewhere is not enough)
  for (const launch of [...new Set(sampleRows.map((r) => r.launch))]) {
    const mine = checks.filter((c) => c.launch === launch);
    if (!mine.length) unv.push(`launch ${launch} has no power check`);
    else if (mine.some((c) => !c.ok || bad(c.src) || bad(c.plan))) unv.push(`launch ${launch}: its power check could not be read`);
  }
  if (plans.size > 1) not.push(`the plan changed: ${[...plans].join(", ")}`);
  // the System log's power events: the file must exist and agree with the log's own count; any row is an event
  const rowsOk = (r) => Number.isFinite(num(r.t_ms)) && r.provider && r.id !== undefined && r.id !== "";
  if (powerEvents && powerEvents.length) not.push(`${powerEvents.length} power event(s) in the System log: ${powerEvents.map((e) => `${e.t_ms} ${e.provider} ${e.id}${e.detail ? ` ${e.detail}` : ""}`).join("; ")}`);
  if (!powerLog || typeof powerLog !== "object") unv.push(powerLog === null || powerLog === undefined ? "the run wrote no power-log.json" : "power-log.json is malformed");
  else if (powerLog.status === "read") {
    if (!Number.isInteger(powerLog.events) || powerLog.events < 0) unv.push("power-log.json gives no event count");
    if (powerEvents === null || powerEvents === undefined) unv.push("power-events.csv is missing");
    else {
      if (Number.isInteger(powerLog.events) && powerEvents.length !== powerLog.events) unv.push(`power-events.csv has ${powerEvents.length} rows, power-log.json counted ${powerLog.events}`);
      if (powerEvents.some((r) => !rowsOk(r))) unv.push("power-events.csv has a malformed row");
    }
  } else if (powerLog.status === "dry") unv.push("a dry run without a power events file: the System log was not read");
  else if (powerLog.status === "unreadable") unv.push(`the System log could not be read: ${powerLog.reason || "no reason given"}`);
  else unv.push(`power-log.json is malformed: ${powerLog.reason || `status ${JSON.stringify(powerLog.status)}`}`);
  const verdict = not.length ? "not continuous AC" : unv.length ? "unverified" : "continuous AC";
  const status = powerLog && typeof powerLog === "object" ? String(powerLog.status ?? "") : "none";
  return { verdict, sources: srcs.join(" "), plans: [...plans].join(" "), launch_checks: checks.map((c) => `${c.launch}:${c.src}`).join(" "), log: status, log_events: Array.isArray(powerEvents) ? powerEvents.length : "", reasons: [...not, ...unv].join("; ") };
}

/** C3's pass on #9: without the program's log, no interval can be shown free of an open card, and no 5b of a destroy: they are rejected, not passed as good. */
export function markNoLog(intervals) {
  const n = "the program's log is missing: an open card cannot be ruled out; interval rejected";
  return intervals.map((iv) => ({ ...iv, card: "unknown", remark: "unknown", valid: false, note: iv.note ? `${iv.note}; ${n}` : n }));
}

// CLI: node scripts/perf/summarise.mjs <run folder>  (reads samples.csv, events.csv, duo-log.txt, meta.json; writes intervals.csv, phases.csv, trend.csv, latency.csv, launches.csv, destroy.csv)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  const read = (f) => readFileSync(join(dir, f), "utf8").replace(/^\uFEFF/, ""); // PowerShell 5.1 writes UTF-8 with a BOM
  if (!dir) { console.error("usage: node scripts/perf/summarise.mjs <run folder>"); process.exit(2); }
  const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(read("meta.json")) : {};
  const opts = { cores: meta.logicalCores ?? 1, periodS: meta.sampleSec ?? 1 };
  let intervals = groupIntervals(parseCsv(read("samples.csv"))).map((iv) => summariseInterval(iv, opts));
  if (!existsSync(join(dir, "duo-log.txt"))) intervals = markNoLog(intervals);
  if (existsSync(join(dir, "duo-log.txt"))) {
    const starts = existsSync(join(dir, "events.csv")) ? parseCsv(read("events.csv")).filter((e) => e.kind === "launched").map((e) => num(e.t_ms)) : [];
    const log = read("duo-log.txt").split("\n");
    intervals = markRemarks(markCards(intervals, cardSpans(log, starts)), log);
  }
  if (existsSync(join(dir, "events.csv"))) intervals = markTalk(intervals, parseCsv(read("events.csv")));
  if (existsSync(join(dir, "duo-log.txt"))) intervals = markReplies(intervals, read("duo-log.txt").split("\n"));
  let destroyRows = null;
  if (existsSync(join(dir, "duo-log.txt"))) {
    // each launch's own span, from its events, so that no destroy or rebuild of another launch is taken (Codex on #9, 814bc2b)
    const ev = existsSync(join(dir, "events.csv")) ? parseCsv(read("events.csv")) : [];
    const bounds = {};
    for (const e of ev) if (e.kind === "launched" || e.kind === "stopped") { bounds[e.launch] ??= {}; bounds[e.launch][e.kind === "launched" ? "from" : "to"] = num(e.t_ms); }
    const m = markDestroy(intervals, read("duo-log.txt").split("\n"), parseCsv(read("samples.csv")), meta.timeScale ?? 1, bounds); intervals = m.intervals; destroyRows = m.rows;
  }
  writeFileSync(join(dir, "intervals.csv"), toCsv(intervals));
  writeFileSync(join(dir, "phases.csv"), toCsv(summarisePhases(intervals)));
  writeFileSync(join(dir, "phases-no-remark.csv"), toCsv(summarisePhases(intervals.filter((x) => !x.remark)))); // the same, without the intervals with a remark
  writeFileSync(join(dir, "trend.csv"), toCsv(trend(intervals)));
  if (destroyRows && destroyRows.length) writeFileSync(join(dir, "destroy.csv"), toCsv(destroyRows));
  { // Codex on #9: the session's power as a whole, from the samples, the checks at each launch and the System log's power events
    let powerLog = null;
    if (existsSync(join(dir, "power-log.json"))) { try { powerLog = JSON.parse(read("power-log.json")); } catch { powerLog = { status: "malformed", reason: "power-log.json could not be parsed" }; } }
    const powerEvents = existsSync(join(dir, "power-events.csv")) ? parseCsv(read("power-events.csv")) : null; // absent is not "no events"
    const ev = existsSync(join(dir, "events.csv")) ? parseCsv(read("events.csv")) : [];
    writeFileSync(join(dir, "session-power.csv"), toCsv([sessionPower(parseCsv(read("samples.csv")), ev, powerLog, powerEvents)]));
  } // ADR-0203: whether 5b is after the destroy, per launch
  if (existsSync(join(dir, "events.csv")) && existsSync(join(dir, "duo-log.txt"))) {
    writeFileSync(join(dir, "latency.csv"), toCsv(latency(parseCsv(read("events.csv"))))); // write to receipt only
    writeFileSync(join(dir, "launches.csv"), toCsv(launchTotals(intervals, parseCsv(read("events.csv")), read("duo-log.txt").split("\n"))));
  }
  console.log(`${intervals.length} intervals, ${intervals.filter((x) => x.valid).length} valid, ${intervals.filter((x) => x.card).length} with a card open, ${intervals.filter((x) => x.churn).length} with churn -> ${dir}`);
}
