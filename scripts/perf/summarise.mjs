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
  const head = Object.keys(rows[0]);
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
    if (!iv.samples.has(r.sample)) iv.samples.set(r.sample, { t: num(r.t_ms), jobCpu: num(r.job_cpu_s), sysBusy: num(r.sys_busy_s), procs: new Map() });
    const smp = iv.samples.get(r.sample);
    smp.procs.set(`${r.pid}@${r.start}`, { pid: r.pid, name: r.name, cpu: num(r.cpu_s), priv: num(r.private_b), ws: num(r.ws_b), inJob: r.in_job });
  }
  return [...byInterval.values()].map((iv) => ({ ...iv, samples: [...iv.samples.values()].sort((a, b) => a.t - b.t) }));
}

/** One interval -> its figures. `cores` is the number of logical cores (for the exit-loss estimate); `periodS` is kept for older callers (the actual gaps are used). */
export function summariseInterval(iv, { cores = 1, periodS = 1 } = {}) {
  const s = iv.samples;
  const out = { launch: iv.launch, phase: iv.phase, interval: iv.interval, samples: s.length };
  if (s.length < 2) return { ...out, valid: false, note: "fewer than two samples" };
  const first = s[0], last = s[s.length - 1];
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
  const negative = stable < -1e-9 || lastSeen < -1e-9;
  out.valid = !negative;
  out.note = negative ? "negative CPU delta: a counter went backwards; interval rejected" : out.churn ? "churn: the stable figure is not given" : "";
  return out;
}

/** Interval figures -> one row per phase: the spread over intervals and over launches, valid intervals only. */
export function summarisePhases(intervals) {
  const phases = new Map();
  for (const iv of intervals) { if (!phases.has(iv.phase)) phases.set(iv.phase, []); phases.get(iv.phase).push(iv); }
  return [...phases].map(([phase, all]) => {
    const ok = all.filter((x) => x.valid);
    const stat = (key) => {
      const v = ok.map((x) => x[key]).filter((x) => x !== "" && Number.isFinite(x));
      return v.length ? { n: v.length, median: round(median(v), 1), min: round(Math.min(...v), 1), max: round(Math.max(...v), 1) } : { n: 0, median: "", min: "", max: "" };
    };
    const row = { phase, launches: new Set(all.map((x) => x.launch)).size, intervals: all.length, valid: ok.length, churn_intervals: ok.filter((x) => x.churn).length, card_intervals: all.filter((x) => x.card).length, remark_intervals: ok.filter((x) => x.remark).length };
    // the scripted messages: planned and actually written, over all intervals of the phase (a shortfall means the interval ended with lines queued)
    const talked = all.filter((x) => x.intended_msgs !== "" && x.intended_msgs !== undefined);
    row.talk_intended = talked.length ? sum(talked.map((x) => x.intended_msgs)) : "";
    row.talk_issued = talked.length ? sum(talked.map((x) => x.issued_msgs)) : "";
    // coverage of the valid intervals: the denominators of the job figures (each figure's own _n says how many intervals it rests on)
    for (const c of ["complete", "partial", "unknown", "none"]) row[`job_${c}`] = ok.filter((x) => x.job_coverage === c).length;
    for (const key of ["cpu_stable_pct", "cpu_lastseen_pct", "cpu_job_pct", "cpu_job_incomplete_pct", "private_mb_mean", "ws_mb_mean", "machine_other_pct", "machine_other_incomplete_pct"]) {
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
      private_mb_first: a.private_mb_mean, private_mb_last: b.private_mb_mean, private_mb_change: round(b.private_mb_mean - a.private_mb_mean, 1),
      ws_mb_first: a.ws_mb_mean, ws_mb_last: b.ws_mb_mean, ws_mb_change: round(b.ws_mb_mean - a.ws_mb_mean, 1) };
  });
}

/**
 * Latency and calls per scripted message, from the program's own log ("<ms> <text>", duo-log.txt). For each command that sends a message
 * (cmd starts with "type:"), in order within a launch:
 * - its write is the earliest unpaired write of the same text before its receipt (FIFO), so two identical commands never share one write;
 * - its window runs from its own write to the next command's write (or, for a command without a write event, its receipt), and never past the
 *   launch's stop, so a line of another launch is not counted. Not from receipt to receipt: the runner notes a receipt by polling for the file to
 *   be gone, a few ms after the program took it, and a program that answers at once logs its line before that note; a receipt-to-receipt window
 *   then gave each message its successor's line (seen in the full-speed dry run, 2026-12-24). The program can never act on a command before its write;
 * - channel_ms is write to receipt (the runner's proxy: the program consumed the file); first_ms and last_ms are receipt to the first and last "line "
 *   row: dispatch to enqueue, NOT on-screen presentation, and may be slightly negative (by at most channel_ms) when the line came before the poll saw
 *   the file gone; calls are the "call " rows (canned calls are logical dispatches, not network requests);
 * - ambiguous is 1 when a line or a call falls in the last OVERLAP_MS of a window that the next command cut: the reply may still have been running,
 *   so its last line and its count may belong to either command (Codex on #9). Such rows are kept and flagged, not merged.
 */
export const OVERLAP_MS = 1000;
export function latency(events, logLines) {
  const log = logLines.map((l) => { const m = /^(\d+) (.*)$/.exec(l.trim()); return m ? { t: Number(m[1]), text: m[2] } : null; }).filter(Boolean);
  const byLaunch = new Map();
  for (const e of events) { if (!byLaunch.has(e.launch)) byLaunch.set(e.launch, []); byLaunch.get(e.launch).push({ ...e, t: num(e.t_ms) }); }
  const out = [];
  for (const [launch, evs] of byLaunch) {
    evs.sort((a, b) => a.t - b.t);
    const stop = evs.find((e) => e.kind === "stopped")?.t ?? Infinity;
    const received = evs.filter((e) => e.kind === "received");
    const pending = [];
    const writeOf = new Map();
    for (const e of evs) {
      if (e.kind === "written") pending.push(e);
      else if (e.kind === "received") { const i = pending.findIndex((w) => w.cmd === e.cmd); if (i >= 0) { writeOf.set(e, pending[i]); pending.splice(i, 1); } }
    }
    const bounds = evs.filter((e) => e.kind === "written" || (e.kind === "received" && !writeOf.has(e))).map((e) => e.t).sort((a, b) => a - b);
    received.forEach((r) => {
      if (!r.cmd.startsWith("type:")) return;
      const written = writeOf.get(r);
      const from = written ? written.t : r.t;
      const next = bounds.find((t) => t > from) ?? Infinity;
      const until = Math.min(next, stop);
      const inWin = log.filter((l) => l.t >= from && l.t < until);
      const lines = inWin.filter((l) => l.text.startsWith("line "));
      const calls = inWin.filter((l) => l.text.startsWith("call "));
      const cut = next <= stop && Number.isFinite(next);
      out.push({
        launch, cmd: r.cmd,
        channel_ms: written ? r.t - written.t : "",
        first_ms: lines.length ? lines[0].t - r.t : "",
        last_ms: lines.length ? lines[lines.length - 1].t - r.t : "",
        lines: lines.length,
        calls: calls.length,
        ambiguous: cut && [...lines, ...calls].some((l) => l.t >= until - OVERLAP_MS) ? 1 : 0,
      });
    });
  }
  return out;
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

// CLI: node scripts/perf/summarise.mjs <run folder>  (reads samples.csv, events.csv, duo-log.txt, meta.json; writes intervals.csv, phases.csv, trend.csv, latency.csv)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  const read = (f) => readFileSync(join(dir, f), "utf8").replace(/^\uFEFF/, ""); // PowerShell 5.1 writes UTF-8 with a BOM
  if (!dir) { console.error("usage: node scripts/perf/summarise.mjs <run folder>"); process.exit(2); }
  const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(read("meta.json")) : {};
  const opts = { cores: meta.logicalCores ?? 1, periodS: meta.sampleSec ?? 1 };
  let intervals = groupIntervals(parseCsv(read("samples.csv"))).map((iv) => summariseInterval(iv, opts));
  if (existsSync(join(dir, "duo-log.txt"))) {
    const starts = existsSync(join(dir, "events.csv")) ? parseCsv(read("events.csv")).filter((e) => e.kind === "launched").map((e) => num(e.t_ms)) : [];
    const log = read("duo-log.txt").split("\n");
    intervals = markRemarks(markCards(intervals, cardSpans(log, starts)), log);
  }
  if (existsSync(join(dir, "events.csv"))) intervals = markTalk(intervals, parseCsv(read("events.csv")));
  writeFileSync(join(dir, "intervals.csv"), toCsv(intervals));
  writeFileSync(join(dir, "phases.csv"), toCsv(summarisePhases(intervals)));
  writeFileSync(join(dir, "phases-no-remark.csv"), toCsv(summarisePhases(intervals.filter((x) => !x.remark)))); // the same, without the intervals with a remark
  writeFileSync(join(dir, "trend.csv"), toCsv(trend(intervals)));
  if (existsSync(join(dir, "events.csv")) && existsSync(join(dir, "duo-log.txt"))) {
    const lat = latency(parseCsv(read("events.csv")), read("duo-log.txt").split("\n"));
    writeFileSync(join(dir, "latency.csv"), toCsv(lat));
  }
  console.log(`${intervals.length} intervals, ${intervals.filter((x) => x.valid).length} valid, ${intervals.filter((x) => x.card).length} with a card open, ${intervals.filter((x) => x.churn).length} with churn -> ${dir}`);
}
