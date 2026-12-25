// node --test "scripts/perf/*.test.mjs"   (CI runs it). Made-up samples only; see summarise.mjs for the method.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, windowOf, cardSpans, groupIntervals, latency, launchTotals, markCards, markDestroy, markNoLog, markRemarks, markReplies, markTalk, parseCsv, sessionPower, summariseInterval, summarisePhases, toCsv, trend } from "./summarise.mjs";

const MB = 1048576;
/** Builds raw rows: procs is { "pid@start": [cpu_s at each sample] } (null where the process is absent). */
function rows({ launch = "1", phase = "p", interval = "1", t0 = 0, periodMs = 1000, procs, job = null, inJob = {}, power = null, kinds = null, priv = {} }) {
  const out = [];
  const n = Math.max(...Object.values(procs).map((a) => a.length));
  for (let i = 0; i < n; i++) {
    for (const [key, cpus] of Object.entries(procs)) {
      if (cpus[i] === null || cpus[i] === undefined) continue;
      const [pid, start] = key.split("@");
      out.push({ launch, phase, interval, sample: String(i), t_ms: String(t0 + i * periodMs), pid, start, name: "x", cpu_s: String(cpus[i]),
        private_b: String((priv[key] ?? 10) * MB), ws_b: String(20 * MB), job_cpu_s: job ? String(job[i]) : "", in_job: inJob[key] ?? (job ? "1" : ""),
        ...(power ? { power: power[i][0], plan: power[i][1] } : {}), ...(kinds ? { kind: kinds[key] ?? "" } : {}) });
    }
  }
  return out;
}
const one = (r, o) => summariseInterval(groupIntervals(r)[0], o);

test("CSV round trip with quotes, commas and line breaks", () => {
  const data = [{ a: "1", b: 'say "hi", then\nleave' }, { a: "2", b: "" }];
  assert.deepEqual(parseCsv(toCsv(data)), data);
  assert.deepEqual(parseCsv("a,b\r\n1,2\r\n"), [{ a: "1", b: "2" }]);
});

test("no churn: all three figures agree and memory is summed per sample", () => {
  const r = rows({ procs: { "10@a": [0, 0.1, 0.2, 0.3, 0.4], "11@b": [5, 5.1, 5.2, 5.3, 5.4] }, job: [1, 1.2, 1.4, 1.6, 1.8] });
  const s = one(r);
  assert.equal(s.wall_s, 4);
  assert.equal(s.churn, false);
  assert.equal(s.cpu_stable_pct, 20);          // 0.8 s over 4 s
  assert.equal(s.cpu_lastseen_pct, 20);
  assert.equal(s.cpu_job_pct, 20);
  assert.equal(s.private_mb_mean, 20);
  assert.equal(s.ws_mb_mean, 40);
  assert.equal(s.valid, true);
});

test("a process that exits: the old endpoint method undercounts, stable is withheld, lastSeen keeps its CPU and states the loss estimate", () => {
  // 12 burns 1 s of CPU then exits after sample 2; 10 burns 0.4 s
  const r = rows({ procs: { "10@a": [0, 0.1, 0.2, 0.3, 0.4], "12@c": [3, 3.5, 4, null, null] }, job: [0, 0.6, 1.2, 1.3, 1.4] });
  const s = one(r, { cores: 4, periodS: 1 });
  const endpointOnly = 0.4 / 4 * 100 + 0;    // what summing the alive processes at both ends gives (12 is gone at the end): 10%
  assert.equal(s.churn, true);
  assert.equal(s.exited, 1);
  assert.equal(s.cpu_stable_pct, "");
  assert.equal(s.cpu_lastseen_pct, 35);      // (0.4 + 1.0) / 4 s
  assert.ok(s.cpu_lastseen_pct > endpointOnly);
  assert.equal(s.lastseen_loss_est_pct, 100); // 1 exit x its actual 1 s gap x 4 cores over 4 s
  assert.equal(s.cpu_job_pct, 35);
  assert.match(s.note, /churn/);
});

test("a process that starts inside the interval is counted from zero", () => {
  const s = one(rows({ procs: { "10@a": [0, 0, 0, 0], "13@d": [null, 0.2, 0.3, 0.6] } }));
  assert.equal(s.started, 1);
  assert.equal(s.cpu_lastseen_pct, 20);      // 0.6 s over 3 s
  assert.equal(s.cpu_stable_pct, "");
});

test("a reused pid with a new start time is a different process, not a negative delta", () => {
  const s = one(rows({ procs: { "20@old": [7, 7.5, null, null], "20@new": [null, null, 0.1, 0.2] } }));
  assert.equal(s.valid, true);
  assert.equal(s.exited, 1);
  assert.equal(s.started, 1);
  assert.equal(s.cpu_lastseen_pct, 23.3);    // (0.5 + 0.2) / 3 s
});

test("a counter that goes backwards rejects the interval", () => {
  const s = one(rows({ procs: { "10@a": [5, 4, 3] } }));
  assert.equal(s.valid, false);
  assert.match(s.note, /negative/);
});

test("fewer than two samples is not an interval", () => {
  assert.equal(one(rows({ procs: { "10@a": [1] } })).valid, false);
});

test("a process outside the job makes the job figure partial: it is kept out of the complete column and out of the machine's other load (Codex on #9)", () => {
  // Codex's fixture: 1 CPU-second inside the job, 1 outside, 3 machine-wide, over 1 s
  const r = rows({ procs: { "10@a": [0, 1], "11@b": [0, 1] }, job: [0, 1], inJob: { "10@a": "1", "11@b": "0" } }).map((x) => ({ ...x, sys_busy_s: String(10 + Number(x.sample) * 3) }));
  const s = one(r);
  assert.equal(s.procs_outside_job, 1);
  assert.equal(s.job_coverage, "partial");
  assert.equal(s.cpu_job_pct, "", "no complete job figure");
  assert.equal(s.cpu_job_incomplete_pct, 100);
  assert.equal(s.cpu_lastseen_pct, 200);
  assert.equal(s.machine_other_pct, "");
  assert.equal(s.machine_other_incomplete_pct, 100, "3 s busy minus 1 in the job minus 1 outside, not 200");
  assert.equal(s.machine_other_basis, "job+outside");
});

test("unknown membership (-1 or empty) is neither complete nor partial", () => {
  for (const v of ["-1", ""]) {
    const s = one(rows({ procs: { "10@a": [0, 1], "11@b": [0, 0.5] }, job: [0, 1.5], inJob: { "10@a": "1", "11@b": v } }));
    assert.equal(s.job_coverage, "unknown", JSON.stringify(v));
    assert.equal(s.procs_unknown_job, 1);
    assert.equal(s.cpu_job_pct, "");
    assert.equal(s.cpu_job_incomplete_pct, 150);
  }
  const mixed = one(rows({ procs: { "10@a": [0, 1], "11@b": [0, 1], "12@c": [0, 1] }, job: [0, 1], inJob: { "11@b": "0", "12@c": "-1" } }));
  assert.equal(mixed.job_coverage, "partial", "outside wins over unknown");
  assert.equal(one(rows({ procs: { "10@a": [0, 1] } })).job_coverage, "none");
});

test("phases carry the coverage of the valid intervals, and partial or unknown figures never reach the complete median", () => {
  const iv = (cov, job, inc, valid = true) => ({ phase: "p", launch: "1", valid, job_coverage: cov, cpu_job_pct: job, cpu_job_incomplete_pct: inc, wall_s: 15 });
  const [row] = summarisePhases([iv("complete", 2, ""), iv("complete", 4, ""), iv("partial", "", 90), iv("unknown", "", 50), iv("complete", 99, "", false)]);
  assert.deepEqual([row.valid, row.job_complete, row.job_partial, row.job_unknown, row.job_none], [4, 2, 1, 1, 0]);
  assert.deepEqual([row.cpu_job_pct_n, row.cpu_job_pct_median], [2, 3]);
  assert.deepEqual([row.cpu_job_incomplete_pct_n, row.cpu_job_incomplete_pct_median], [2, 70]);
});

test("the exit-loss estimate uses the actual gap after the last sample, not the nominal period", () => {
  const r = rows({ periodMs: 1000, procs: { "10@a": [0, 0.1, 0.2], "12@c": [0, 0.5, null] }, job: [0, 0.6, 0.7] });
  r.filter((x) => x.sample === "2").forEach((x) => { x.t_ms = String(Number(x.t_ms) + 2000); }); // the last sample came 3 s after the second
  assert.equal(one(r, { cores: 2 }).lastseen_loss_est_pct, 150); // 1 exit x 3 s x 2 cores over 4 s
});

test("the measured wall time is used, not the nominal one", () => {
  const s = one(rows({ periodMs: 1405, procs: { "10@a": [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5] } }));
  assert.equal(s.wall_s, 21.08);            // the "15 s" roll intervals of #3 were 21.1 s
});

test("phases: spread over launches and intervals, churn intervals counted, stable figure only from intervals without churn", () => {
  const ivs = [
    one(rows({ launch: "1", interval: "1", procs: { "10@a": [0, 0.1, 0.2] } })),
    one(rows({ launch: "1", interval: "2", procs: { "10@a": [0, 0.3, 0.6] } })),
    one(rows({ launch: "2", interval: "1", procs: { "10@a": [0, 0.2, 0.4], "12@c": [0, 0.5, null] } })),
    one(rows({ launch: "2", interval: "2", procs: { "10@a": [5, 4, 3] } })),   // rejected
  ];
  const [p] = summarisePhases(ivs);
  assert.equal(p.launches, 2);
  assert.equal(p.intervals, 4);
  assert.equal(p.valid, 3);
  assert.equal(p.churn_intervals, 1);
  assert.equal(p.cpu_stable_pct_n, 2);
  assert.equal(p.cpu_stable_pct_median, 20);  // 10 and 30
  assert.equal(p.cpu_lastseen_pct_n, 3);
  assert.equal(p.cpu_lastseen_pct_median, 30); // 10, 30, 45
  assert.equal(p.cpu_lastseen_pct_max, 45);
});

test("latency.csv keeps the write-to-receipt time per message only, paired in order", () => {
  const events = [
    { launch: "A", kind: "written", cmd: "type:hi", t_ms: "1000" }, { launch: "A", kind: "received", cmd: "type:hi", t_ms: "1010" },
    { launch: "A", kind: "written", cmd: "type:hi", t_ms: "2000" }, { launch: "A", kind: "received", cmd: "type:hi", t_ms: "2030" },
    { launch: "A", kind: "written", cmd: "pawsleave", t_ms: "3000" }, { launch: "A", kind: "received", cmd: "pawsleave", t_ms: "3020" },
    { launch: "A", kind: "received", cmd: "type:unwritten", t_ms: "4000" },
  ];
  assert.deepEqual(latency(events), [
    { launch: "A", cmd: "type:hi", channel_ms: 10 }, { launch: "A", cmd: "type:hi", channel_ms: 30 }, { launch: "A", cmd: "type:unwritten", channel_ms: "" },
  ], "the second 'type:hi' is paired with its own write; non-message commands are left out");
});

test("no per-message reply latency comes out of a late line (Codex's case on #9, 2026-12-24)", () => {
  // A received at 110 ms, its call at 120, B received at 5110, A's late line at 5210: a window method showed A with one call and no line, B with a
  // 100 ms reply, neither flagged. Only the channel per message and the totals are given now.
  const events = [
    { launch: "1", kind: "launched", cmd: "", t_ms: "0" },
    { launch: "1", kind: "written", cmd: "type:A", t_ms: "100" }, { launch: "1", kind: "received", cmd: "type:A", t_ms: "110" },
    { launch: "1", kind: "written", cmd: "type:B", t_ms: "5100" }, { launch: "1", kind: "received", cmd: "type:B", t_ms: "5110" },
    { launch: "1", kind: "stopped", cmd: "", t_ms: "9000" },
  ];
  const log = ["120 call peak group", "5210 line peak say to=person late reply of A"];
  const l = latency(events);
  for (const row of l) assert.deepEqual(Object.keys(row), ["launch", "cmd", "channel_ms"]);
  assert.ok(!l.some((row) => Object.values(row).includes(100)), "no 100 ms reply anywhere");
  const ivs = markReplies([{ launch: "1", phase: "p", interval: "1", t0_ms: 0, t1_ms: 9000, intended_msgs: 2, issued_msgs: 2 }], log);
  assert.deepEqual([ivs[0].lines_total, ivs[0].calls_total], [1, 1]);
  assert.deepEqual(launchTotals(ivs, events, log), [{ launch: "1", msgs_intended: 2, msgs_issued: 2, lines_total: 1, calls_total: 1 }]);
});

test("lines and calls are totals per interval and phase, beside planned and issued messages; per launch they cover the whole launch", () => {
  const log = ["900 line peak say to=person before", "1000 call peak group", "1100 line peak say to=person a", "1500 line paws say to=person b",
    "2050 call paws group", "2100 line paws say to=person c", "2600 line peak say to=person between intervals", "9500 line peak say to=person after the stop", "garbage"];
  const ivs = markReplies([
    { launch: "L", phase: "talk", interval: "1", t0_ms: 1000, t1_ms: 2000, valid: true, intended_msgs: 2, issued_msgs: 2 },
    { launch: "L", phase: "talk", interval: "2", t0_ms: 2000, t1_ms: 2500, valid: false, intended_msgs: 1, issued_msgs: 1 },
  ], log);
  assert.deepEqual(ivs.map((x) => [x.lines_total, x.calls_total]), [[2, 1], [1, 1]]);
  const ph = summarisePhases(ivs)[0];
  assert.deepEqual([ph.talk_intended, ph.talk_issued, ph.lines_total, ph.calls_total], [3, 3, 3, 2]);
  const ev = [{ launch: "L", kind: "launched", cmd: "", t_ms: "500" }, { launch: "L", kind: "stopped", cmd: "", t_ms: "9000" }];
  assert.deepEqual(launchTotals(ivs, ev, log), [{ launch: "L", msgs_intended: 3, msgs_issued: 3, lines_total: 5, calls_total: 2 }]);
});

test("each interval says how many scripted lines were planned and how many were written; the phase sums them", () => {
  const ivs = [{ launch: "b2.1", phase: "b2/3_visit_talk", interval: "1", valid: true }, { launch: "b2.1", phase: "b2/3_visit_talk", interval: "2", valid: true }, { launch: "b2.1", phase: "b2/1_solo_idle", interval: "1", valid: true }];
  const ev = [{ launch: "b2.1", kind: "talk", cmd: "b2/3_visit_talk|1|3|3" }, { launch: "b2.1", kind: "talk", cmd: "b2/3_visit_talk|2|3|2" }];
  const m = markTalk(ivs, ev);
  assert.deepEqual(m.map((x) => [x.intended_msgs, x.issued_msgs]), [[3, 3], [3, 2], ["", ""]]);
  const ph = summarisePhases(m);
  assert.deepEqual([ph[0].talk_intended, ph[0].talk_issued, ph[1].talk_intended], [6, 5, ""]);
});

test("the machine's other load is the machine's busy time minus the app's", () => {
  const r = rows({ procs: { "10@a": [0, 0.5, 1] }, job: [0, 0.5, 1] }).map((x) => ({ ...x, sys_busy_s: String(100 + Number(x.sample) * 1.5) }));
  const s = one(r);
  assert.equal(s.cpu_job_pct, 50);
  assert.equal(s.machine_other_pct, 100);   // 3 s busy over 2 s, 1 s of it the app's
  assert.equal(one(rows({ procs: { "10@a": [0, 1] } })).machine_other_pct, "");
});

test("trend: first and last interval of a repeated phase per launch, ordered as cycle numbers, invalid intervals left out", () => {
  const iv = (launch, phase, interval, priv, ws, valid = true) => ({ launch, phase, interval, private_mb_mean: priv, ws_mb_mean: ws, valid });
  const t = trend([iv("1", "5b", "10.1", 130, 200), iv("1", "5b", "2.1", 110, 190), iv("1", "5b", "1.1", 100, 180), iv("1", "5b", "3.1", 999, 999, false),
    iv("2", "5b", "1.1", 90, 170), iv("1", "solo", "1", 50, 60)]);
  assert.equal(t.length, 1, "a phase with one valid interval in a launch has no trend");
  assert.deepEqual(t[0], { launch: "1", phase: "5b", intervals: 3, first: "1.1", last: "10.1", power: "", private_mb_first: 100, private_mb_last: 130, private_mb_change: 30, ws_mb_first: 180, ws_mb_last: 200, ws_mb_change: 20 });
});

test("a card is read from the program's own log; a card left open ends at the next launch's start", () => {
  const log = ["1000 box session begins", "1100 panel open consent", "1500 panel closed", "2000 panel open update", "2600 panel open chat", "2700 panel closed", "3000 panel open ask", "noise"];
  assert.deepEqual(cardSpans(log, [2800, 10000]), [
    { name: "consent", from: 1100, to: 1500 },
    { name: "update", from: 2000, to: 2600 },
    { name: "chat", from: 2600, to: 2700 },
    { name: "ask", from: 3000, to: 10000 },
  ]);
  assert.deepEqual(cardSpans(["5 panel open tour"]), [{ name: "tour", from: 5, to: Infinity }], "never closed, no later launch: open to the end");
});

test("an interval with a card open at any moment is rejected and names the card; others are untouched", () => {
  const spans = [{ name: "consent", from: 1100, to: 1500 }, { name: "tour", from: 9000, to: Infinity }];
  const ivs = [
    { phase: "a", t0_ms: 0, t1_ms: 1000, valid: true, note: "" },
    { phase: "a", t0_ms: 1400, t1_ms: 2400, valid: true, note: "churn: the stable figure is not given" },
    { phase: "a", t0_ms: 1500, t1_ms: 2500, valid: true, note: "" },
    { phase: "a", t0_ms: 8000, t1_ms: 9000, valid: true, note: "" },
    { phase: "a", valid: false, note: "fewer than two samples" },
  ];
  const m = markCards(ivs, spans);
  assert.deepEqual(m.map((x) => [x.valid, x.card]), [[true, ""], [false, "consent"], [false, "consent"], [false, "tour"], [false, ""]]);
  assert.equal(m[1].note, "a card was open (consent); interval rejected; churn: the stable figure is not given");
  const ph = summarisePhases(m);
  assert.equal(ph[0].card_intervals, 3);
  assert.equal(ph[0].valid, 1);
});

test("an interval with an unprompted remark is marked, not rejected, and the phases can be read without it", () => {
  const ivs = [
    { phase: "a", t0_ms: 0, t1_ms: 1000, valid: true, cpu_job_pct: 1 },
    { phase: "a", t0_ms: 1000, t1_ms: 2000, valid: true, cpu_job_pct: 9 },
    { phase: "a", valid: false },
  ];
  const m = markRemarks(ivs, ["1500 proactive idle", "1600 line peak say to=person hi", "5000 proactive morning"]);
  assert.deepEqual(m.map((x) => [x.valid, x.remark]), [[true, ""], [true, "idle"], [false, ""]]);
  assert.equal(summarisePhases(m)[0].remark_intervals, 1);
  assert.equal(summarisePhases(m)[0].cpu_job_pct_median, 5);
  assert.equal(summarisePhases(m.filter((x) => !x.remark))[0].cpu_job_pct_median, 1);
});

test("power: an interval records its source and plan; a change inside it makes it invalid (C1 on #9, T5 segment 1 went from battery to AC)", () => {
  const p = { "10@1": [0, 1, 2, 3] };
  const ac = summariseInterval(groupIntervals(rows({ procs: p, power: [["AC", "g1"], ["AC", "g1"], ["AC", "g1"], ["AC", "g1"]] }))[0]);
  assert.deepEqual([ac.power, ac.power_plan, ac.valid], ["AC", "g1", true]);
  const changed = summariseInterval(groupIntervals(rows({ procs: p, power: [["battery", "g1"], ["battery", "g1"], ["AC", "g1"], ["AC", "g1"]] }))[0]);
  assert.deepEqual([changed.power, changed.valid], ["mixed", false]);
  assert.match(changed.note, /power source or plan changed/);
  const plan = summariseInterval(groupIntervals(rows({ procs: p, power: [["AC", "g1"], ["AC", "g2"], ["AC", "g2"], ["AC", "g2"]] }))[0]);
  assert.deepEqual([plan.power, plan.power_plan, plan.valid], ["AC", "mixed", false]);
  const old = summariseInterval(groupIntervals(rows({ procs: p }))[0]);
  assert.deepEqual([old.power, old.power_plan, old.valid], ["unverified", "unverified", true], "samples without the columns (before this change) stay readable and valid, their power unverified (Codex on #9)");
});

test("power: a source or plan that could not be read leaves the interval out of the controlled comparison, its raw figures kept (Codex on #9, 00146c3)", () => {
  const p = { "10@1": [0, 1, 2, 3] };
  const iv = (power) => summariseInterval(groupIntervals(rows({ procs: p, power }))[0]);
  const srcAll = iv([["unknown", "g1"], ["unknown", "g1"], ["unknown", "g1"], ["unknown", "g1"]]);
  assert.deepEqual([srcAll.power, srcAll.valid], ["unknown", false], "every source sample unknown");
  assert.match(srcAll.note, /power source was unknown in 4 of 4 samples: not usable for a controlled comparison/);
  assert.equal(typeof srcAll.cpu_lastseen_pct, "number", "the figures are still computed");
  const planAll = iv([["AC", "unknown"], ["AC", "unknown"], ["AC", "unknown"], ["AC", "unknown"]]);
  assert.deepEqual([planAll.power, planAll.power_plan, planAll.valid], ["AC", "unknown", false], "every plan sample unknown on AC");
  assert.match(planAll.note, /power plan was unknown in 4 of 4 samples/);
  const some = iv([["AC", "g1"], ["unknown", "g1"], ["AC", "g1"], ["AC", "g1"]]);
  assert.equal(some.valid, false, "some samples unknown");
  assert.match(some.note, /power source was unknown in 1 of 4 samples/, "the unknown reason is given before the mixed one");
});

test("power: the session is continuous AC only on complete evidence; each missing input alone makes it unverified, evidence against it stays not continuous (Codex on #9, 00146c3 and 814bc2b)", () => {
  const smp = (launch, src = "AC", plan = "g1") => ({ launch, power: src, plan });
  const ev = (launch, v) => ({ launch, kind: "power", cmd: v });
  const S = [smp("A"), smp("A"), smp("B"), smp("B")], E = [ev("A", "AC|g1"), ev("B", "AC|g1")], L = { status: "read", events: 0 };
  const ok = sessionPower(S, E, L, []);
  assert.deepEqual([ok.verdict, ok.reasons], ["continuous AC", ""], "complete evidence: 0 events, an empty file");
  const v = (...a) => sessionPower(...a).verdict;
  // one missing input at a time -> unverified
  assert.equal(v(S, [ev("A", "AC|g1")], L, []), "unverified", "launch B has samples and no check of its own (his probe)");
  assert.match(sessionPower(S, [ev("A", "AC|g1")], L, []).reasons, /launch B has no power check/);
  assert.equal(v(S, [ev("A", "AC|g1"), ev("B", "AC")], L, []), "unverified", "a malformed check");
  assert.equal(v(S, [ev("A", "AC|g1"), ev("B", "unknown|g1")], L, []), "unverified", "an unreadable check");
  assert.equal(v(S, E, null, []), "unverified", "no power-log.json");
  assert.equal(v(S, E, { status: "read" }, []), "unverified", "power-log.json without its count");
  assert.equal(v(S, E, { status: "bogus" }, []), "unverified", "a malformed status");
  assert.equal(v(S, E, { status: "malformed", reason: "power-log.json could not be parsed" }, []), "unverified", "an unparsable file");
  assert.equal(v(S, E, L, null), "unverified", "power-events.csv missing (absent is not \"no events\")");
  assert.equal(v(S, E, { status: "read", events: 1 }, []), "unverified", "the log counted one event and the file has none (his probe)");
  assert.match(sessionPower(S, E, { status: "read", events: 1 }, []).reasons, /power-events.csv has 0 rows, power-log.json counted 1/);
  assert.equal(v(S, E, { status: "unreadable", reason: "access denied" }, []), "unverified");
  assert.equal(v(S, E, { status: "dry" }, []), "unverified");
  assert.equal(v([...S, { launch: "B", power: "", plan: "g1" }], E, L, []), "unverified", "an empty power cell");
  assert.equal(v([...S, { launch: "B" }], E, L, []), "unverified", "a row without the columns");
  assert.equal(v([], E, L, []), "unverified", "no samples");
  // evidence against -> not continuous AC, also with other parts missing
  const evt = [{ t_ms: "5", provider: "Microsoft-Windows-Kernel-Power", id: "105", detail: "AcOnline=false" }];
  assert.equal(v(S, E, { status: "read", events: 1 }, evt), "not continuous AC", "one event, counted");
  assert.match(sessionPower(S, E, { status: "read", events: 1 }, evt).reasons, /1 power event\(s\) in the System log: 5 Microsoft-Windows-Kernel-Power 105 AcOnline=false/);
  assert.equal(v(S, [ev("A", "AC|g1")], { status: "read", events: 0 }, evt), "not continuous AC", "an event row while the count and a check are wrong");
  assert.equal(v(S, [ev("A", "battery|g1"), ev("B", "AC|g1")], null, null), "not continuous AC", "a launch on battery, the log missing");
  assert.equal(v([smp("A"), smp("B", "battery")], E, null, null), "not continuous AC");
  assert.equal(v([smp("A", "AC", "g1"), smp("B", "AC", "g2")], E, L, []), "not continuous AC", "the plan changed");
});

test("power: phases.csv never pools intervals of different power; each state, and the changed intervals, get their own row", () => {
  const p = { "10@1": [0, 1, 2] };
  const mk = (launch, interval, src, t0) => summariseInterval(groupIntervals(rows({ launch, phase: "talk", interval, t0, procs: p, power: [[src, "g"], [src, "g"], [src, "g"]] }))[0]);
  const mixed = summariseInterval(groupIntervals(rows({ launch: "b2.3", phase: "talk", interval: "1", t0: 9000, procs: p, power: [["battery", "g"], ["AC", "g"], ["AC", "g"]] }))[0]);
  const ivs = [mk("b2.1", "1", "battery", 0), mk("b2.2", "1", "battery", 3000), mixed, mk("b2.3", "2", "AC", 12000), mk("b2.3", "3", "AC", 15000)];
  const ph = summarisePhases(ivs);
  assert.deepEqual(ph.map((r) => [r.phase, r.power, r.power_plan, r.launches, r.intervals, r.valid]),
    [["talk", "battery", "g", 2, 2, 2], ["talk", "mixed", "g", 1, 1, 0], ["talk", "AC", "g", 1, 2, 2]]);
  const t = trend([mk("b2.3", "1.1", "battery", 0), mk("b2.3", "5.1", "AC", 9000)].map((x) => ({ ...x, phase: "6a" })));
  assert.equal(t[0].power, "mixed", "a trend whose first and last intervals differ in power says so");
});

test("ADR-0203: 5b is called after the destroy only when the build's destroy line fell in the 5a to 5b gap, per launch; phases.csv keeps the two apart", () => {
  const iv = (launch, phase, interval, t0, t1) => ({ launch, phase, interval, t0_ms: t0, t1_ms: t1, valid: true, private_mb_mean: 100 });
  const ivs = [
    // launch 1: gap 36000 to 57000, destroyed at 45000 -> yes; rebuilt at 70000
    iv("b2.1", "b2/5a_closed_kept", "1", 5000, 20000), iv("b2.1", "b2/5a_closed_kept", "2", 21000, 36000),
    iv("b2.1", "b2/5b_after_destroy", "1", 57000, 72000), iv("b2.1", "b2/5b_after_destroy", "2", 73000, 88000),
    // launch 2: destroyed inside 5a -> no; launch 3: no line -> no; launch 4: destroyed inside 5b -> no
    iv("b2.2", "b2/5a_closed_kept", "1", 105000, 120000), iv("b2.2", "b2/5a_closed_kept", "2", 121000, 136000), iv("b2.2", "b2/5b_after_destroy", "1", 157000, 172000),
    iv("b2.3", "b2/5a_closed_kept", "1", 205000, 220000), iv("b2.3", "b2/5b_after_destroy", "1", 257000, 272000),
    iv("b2.4", "b2/5a_closed_kept", "1", 305000, 320000), iv("b2.4", "b2/5b_after_destroy", "1", 357000, 372000),
    iv("b1.1", "b1/0_baseline_idle", "1", 0, 15000),
  ];
  const log = ["0 box hidden (window 1)", "45000 box destroyed after 45 s hidden (window 1)", "95000 box built (window 2)", "100000 box hidden (window 2)", "125000 box destroyed after 45 s hidden (window 2)",
    "300000 box hidden (window 3)", "360000 box destroyed after 45 s hidden (window 3)", "x"];
  const m = markDestroy(ivs, log);
  assert.deepEqual(m.rows.map((r) => [r.launch, r.destroyed_ms, r.in_gap, r.built_ms]), [["b2.1", 45000, 1, ""], ["b2.2", 125000, 0, ""], ["b2.3", "", 0, ""], ["b2.4", 360000, 0, ""]],
    "without bounds a launch ends at its last sample: the build at 95000 is past b2.1's");
  assert.match(m.rows[1].note, /before the gap/); assert.match(m.rows[2].note, /no destroy line/); assert.match(m.rows[3].note, /after the gap/);
  assert.deepEqual(m.intervals.filter((x) => x.phase.endsWith("5b_after_destroy")).map((x) => [x.launch, x.after_destroy]), [["b2.1", "yes"], ["b2.1", "yes"], ["b2.2", "no"], ["b2.3", "no"], ["b2.4", "no"]]);
  assert.equal(m.intervals.find((x) => x.phase.startsWith("b1")).after_destroy, undefined, "other phases are left as they are");
  assert.deepEqual(m.intervals.filter((x) => x.phase.endsWith("5a_closed_kept")).map((x) => [x.launch, x.interval, x.kept_box, x.valid]),
    [["b2.1", "1", "yes", true], ["b2.1", "2", "yes", true], ["b2.2", "1", "unverified", false], ["b2.2", "2", "no", false], ["b2.3", "1", "unverified", false], ["b2.4", "1", "unverified", false]],
    "b2.1 clean; b2.2: an early destroy (25 s) proves nothing for its first 5a and falls inside its second; b2.3: no destroy; b2.4: a late one (60 s)");
  const ph = summarisePhases(m.intervals).filter((r) => r.phase.endsWith("5b_after_destroy"));
  assert.deepEqual(ph.map((r) => [r.after_destroy, r.launches, r.intervals]), [["yes", 1, 2], ["no", 3, 3]]);
});

test("memory per kind of process: the kinds plus unknown add up to the tree's total; an unread or missing kind is unknown, never another (C1 on #9)", () => {
  const procs = { "1@1": [0, 1, 2], "2@2": [0, 1, 2], "3@3": [0, 1, 2], "4@4": [0, 1, null], "5@5": [0, 1, 2], "6@6": [0, 1, 2] };
  const kinds = { "1@1": "main", "2@2": "browser", "3@3": "renderer", "4@4": "renderer", "5@5": "unknown", "6@6": "" };
  const priv = { "1@1": 20, "2@2": 30, "3@3": 100, "4@4": 40, "5@5": 7, "6@6": 3 };
  const iv = summariseInterval(groupIntervals(rows({ procs, kinds, priv }))[0]);
  const parts = KINDS.map((k) => iv[`private_mb_${k}`]);
  assert.ok(Math.abs(parts.reduce((a, b) => a + b, 0) - iv.private_mb_mean) < 0.05 * KINDS.length, `${parts.join("+")} = ${iv.private_mb_mean}`);
  assert.deepEqual([iv.private_mb_main, iv.private_mb_browser, iv.private_mb_unknown, iv.private_mb_gpu], [20, 30, 10, 0], "the empty kind and 'unknown' both count as unknown");
  assert.equal(iv.private_mb_renderer, round1((140 + 140 + 100) / 3), "renderer: the mean over samples of the renderers' sum (one ended before the last sample)");
  assert.deepEqual([iv.renderers, iv.renderer_max_mb], [2, 100]);
  const old = summariseInterval(groupIntervals(rows({ procs: { "1@1": [0, 1] } }))[0]);
  assert.deepEqual([old.private_mb_main, old.renderers, old.renderer_max_mb], ["", "", ""], "samples written before the column give empty figures");
  const ph = summarisePhases([iv, { ...iv, interval: "2" }])[0];
  assert.deepEqual([ph.private_mb_renderer_n, ph.private_mb_renderer_median, ph.renderer_max_mb_median], [2, iv.private_mb_renderer, 100]);
});
function round1(v) { return Math.round(v * 10) / 10; }

test("destroy.csv names the processes that ended in the gap and the box's renderer only when exactly one renderer ended (no guess by size)", () => {
  const iv = (launch, phase, interval, t0, t1) => ({ launch, phase, interval, t0_ms: t0, t1_ms: t1, valid: true });
  const ivs = [iv("L", "b2/5a_closed_kept", "1", 5000, 36000), iv("L", "b2/5b_after_destroy", "1", 57000, 88000)];
  const r = (pid, kind, t, mb) => ({ launch: "L", t_ms: String(t), pid: String(pid), start: String(pid * 7), kind, private_b: String(mb * 1048576) });
  const log = ["0 box hidden (window 1)", "45000 box destroyed after 45 s hidden (window 1)"];
  const one = [r(1, "main", 36000, 20), r(2, "renderer", 36000, 90), r(3, "renderer", 36000, 32.6), r(4, "gpu", 36000, 15),
    r(1, "main", 57000, 20), r(2, "renderer", 57000, 80), r(4, "gpu", 57000, 15)];
  const a = markDestroy(ivs, log, one).rows[0];
  assert.deepEqual([a.box_renderer, a.box_renderer_pid, a.box_renderer_mb, a.ended_in_gap], ["candidate: the one renderer that ended in the gap (not linked to the window)", "3", 32.6, "3:renderer:32.6"]);
  const two = [...one.filter((x) => !(x.pid === "2" && x.t_ms === "57000")), r(5, "utility", 36000, 4)];
  const b = markDestroy(ivs, log, two).rows[0];
  assert.deepEqual([b.box_renderer, b.box_renderer_pid, b.box_renderer_mb], ["none named: more than one renderer ended", "", ""]);
  assert.equal(b.ended_in_gap, "2:renderer:90;3:renderer:32.6;5:utility:4", "all are named, the larger is not chosen");
  const none = markDestroy(ivs, log, one.filter((x) => x.pid !== "3")).rows[0];
  assert.equal(none.box_renderer, "no renderer ended in the gap");
  assert.equal(markDestroy(ivs, log).rows[0].box_renderer, undefined, "without samples the columns are left out");
  for (const other of [[], ["30000 box destroyed after 45 s hidden"], ["90000 box destroyed after 45 s hidden"]]) {
    const c = markDestroy(ivs, other, one).rows[0];
    assert.deepEqual([c.in_gap, c.box_renderer, c.box_renderer_pid, c.box_renderer_mb, c.ended_in_gap],
      [0, "none named: no box destroy in the gap", "", "", "3:renderer:32.6"], `one renderer ended but no box destroy in the gap (${other[0] ?? "no line"}): not the box's`);
  }
});

test("destroy.csv ties the destroy to its window: hidden-to-destroy time, an early destroy and a rebuild that is not newer are flagged; an old log gives empty figures (C1 on #9)", () => {
  const iv = (phase, t0, t1) => ({ launch: "L", phase, interval: "1", t0_ms: t0, t1_ms: t1, valid: true });
  const ivs = [iv("b2/5a_closed_kept", 5000, 36000), iv("b2/5b_after_destroy", 57000, 88000)];
  const row = (log) => markDestroy(ivs, log).rows[0];
  const good = row(["1000 box hidden (window 2)", "1500 box hidden (window 3)", "2000 box hidden (window 2)", "47100 box destroyed after 45 s hidden (window 2)", "60000 box built (window 4)"]);
  assert.deepEqual([good.destroyed_window, good.built_window, good.window_step, good.hidden_ms, good.hidden_to_destroy_ms, good.note],
    [2, 4, 2, 2000, 45100, ""], "the last hidden line of the same window; a number used up by a failed build is no flag");
  const early = row(["10000 box hidden (window 2)", "30000 box destroyed after 45 s hidden (window 2)", "60000 box built (window 3)"]);
  assert.match(early.note, /early destroy: 20000 ms after the box was hidden/);
  assert.match(early.note, /inside 5a/, "the gap note stays first");
  const same = row(["1000 box hidden (window 2)", "47000 box destroyed after 45 s hidden (window 2)", "60000 box built (window 2)"]);
  assert.match(same.note, /the rebuild's window 2 is not greater than the destroyed 2/);
  const nohide = row(["47000 box destroyed after 45 s hidden (window 2)"]);
  assert.match(nohide.note, /no "box hidden" line of window 2/);
  assert.equal(nohide.built_window, "");
  const old = row(["1000 box hidden", "47000 box destroyed after 45 s hidden", "60000 box built"]);
  assert.deepEqual([old.destroyed_window, old.built_window, old.hidden_ms, old.hidden_to_destroy_ms], ["", "", "", ""], "no window numbers: empty figures");
  assert.match(old.note, /the destroy line has no window number/, "and nothing is claimed from it (C3's pass on #9)");
  assert.equal(markDestroy(ivs, ["1000 box hidden", "47000 box destroyed after 45 s hidden", "60000 box built"]).intervals[1].after_destroy, "unverified");
  const scaled = (log) => markDestroy(ivs, log, [], 0.1).rows[0];
  assert.doesNotMatch(scaled(["1000 box hidden (window 2)", "5627 box destroyed after 45 s hidden (window 2)", "9000 box built (window 3)"]).note, /early destroy/, "a dry run at 0.1 destroys after 4.5 s: no flag");
  assert.match(scaled(["1000 box hidden (window 2)", "4000 box destroyed after 45 s hidden (window 2)", "9000 box built (window 3)"]).note, /early destroy: 3000 ms/, "under 45 s times the scale is still early");
  assert.equal(windowOf("box built (window 12)"), 12);
  assert.equal(windowOf("box built"), null);
});

test("destroy flags act on the comparison: early, late, a wrong window step and a destroy inside 5a are out; the rebuild is looked for in its own launch only (Codex on #9, 814bc2b)", () => {
  const iv = (launch, phase, t0, t1) => ({ launch, phase, interval: "1", t0_ms: t0, t1_ms: t1, valid: true, private_mb_mean: 100 });
  const pair = (launch, o) => [iv(launch, "b2/5a_closed_kept", o + 5000, o + 36000), iv(launch, "b2/5b_after_destroy", o + 57000, o + 88000)];
  const ivs = [...pair("good", 0), ...pair("early", 100000), ...pair("late", 200000), ...pair("in5a", 300000), ...pair("next", 400000), iv("next2", "b1/0_baseline_idle", 500000, 520000)];
  const log = [
    "0 box hidden (window 1)", "45200 box destroyed after 45 s hidden (window 1)", "95000 box built (window 2)",                 // the valid pair, rebuilt after 5b
    "105000 box hidden (window 5)", "144000 box destroyed after 45 s hidden (window 5)", "160000 box built (window 4)",          // his: 39 s, a lower window number
    "200000 box hidden (window 6)", "251000 box destroyed after 45 s hidden (window 6)", "270000 box built (window 7)",          // 51 s: held, late
    "300000 box hidden (window 8)", "330000 box destroyed after 45 s hidden (window 8)", "380000 box built (window 9)",          // inside 5a
    "403000 box hidden (window 10)", "448000 box destroyed after 45 s hidden (window 10)", "505000 box built (window 1)",        // the "rebuild" is the next launch's
  ];
  const bounds = { good: { from: 0, to: 99000 }, early: { from: 100000, to: 199000 }, late: { from: 200000, to: 299000 }, in5a: { from: 300000, to: 399000 }, next: { from: 400000, to: 499000 }, next2: { from: 500000, to: 599000 } };
  const m = markDestroy(ivs, log, [], 1, bounds);
  const r = Object.fromEntries(m.rows.map((x) => [x.launch, x]));
  const b5 = Object.fromEntries(m.intervals.filter((x) => x.phase.endsWith("5b_after_destroy")).map((x) => [x.launch, x]));
  const a5 = Object.fromEntries(m.intervals.filter((x) => x.phase.endsWith("5a_closed_kept")).map((x) => [x.launch, x]));
  assert.deepEqual([b5.good.after_destroy, b5.good.valid, a5.good.kept_box, a5.good.valid, r.good.note], ["yes", true, "yes", true, ""], "the valid pair");
  assert.deepEqual([b5.early.after_destroy, b5.early.valid], ["unverified", false]);
  assert.match(r.early.note, /early destroy: 39000 ms/); assert.match(r.early.note, /the rebuild's window 4 is not greater than the destroyed 5/);
  assert.match(b5.early.note, /out of the after-destroy comparison/);
  assert.deepEqual([b5.late.after_destroy, b5.late.valid], ["unverified", false]); assert.match(r.late.note, /late destroy: 51000 ms/);
  assert.deepEqual([a5.in5a.kept_box, a5.in5a.valid, b5.in5a.after_destroy], ["no", false, "no"]); assert.match(a5.in5a.note, /not a kept box/);
  assert.deepEqual([r.next.built_ms, r.next.built_window, b5.next.after_destroy], ["", "", "yes"], "a window of the next launch is no rebuild; a destroy without a rebuild in its launch is still clean");
  const ph = summarisePhases(m.intervals).filter((x) => x.phase.endsWith("5b_after_destroy"));
  assert.deepEqual(ph.map((x) => [x.after_destroy, x.intervals, x.valid]), [["yes", 2, 2], ["unverified", 2, 0], ["no", 1, 1]], "only clean pairs are on the after-destroy side");
  const pa = summarisePhases(m.intervals).filter((x) => x.phase.endsWith("5a_closed_kept"));
  assert.deepEqual(pa.map((x) => [x.intervals, x.valid]), [[5, 2]], "only the two 5a with a clean destroy after them are kept boxes; the destroy inside one, and the two flagged destroys, take theirs out");
  assert.deepEqual(["early", "late", "in5a"].map((k) => a5[k].kept_box), ["unverified", "unverified", "no"]);
  // a dry run at 0.1: 4.6 s is neither early nor late
  assert.equal(markDestroy(pair("d", 0), ["0 box hidden (window 1)", "4603 box destroyed after 45 s hidden (window 1)"].map((l, i) => i ? l.replace("4603", "40000") : l), [], 0.1).rows[0].note.includes("late"), true, "36 s at 0.1 is late");
  const dry = markDestroy([iv("d", "b2/5a_closed_kept", 500, 3600), iv("d", "b2/5b_after_destroy", 5700, 8800)], ["0 box hidden (window 1)", "4603 box destroyed after 45 s hidden (window 1)"], [], 0.1);
  assert.deepEqual([dry.rows[0].in_gap, dry.rows[0].note, dry.intervals[1].after_destroy], [1, "", "yes"]);
});

test("destroy.csv: missing sample rows at an end of the gap give no renderer claim (C3's pass on #9)", () => {
  const iv = (phase, t0, t1) => ({ launch: "L", phase, interval: "1", t0_ms: t0, t1_ms: t1, valid: true });
  const ivs = [iv("b2/5a_closed_kept", 5000, 36000), iv("b2/5b_after_destroy", 57000, 88000)];
  const rows = [{ launch: "L", t_ms: "36000", pid: "3", start: "21", kind: "renderer", private_b: "1048576" }, { launch: "M", t_ms: "57000", pid: "9", start: "1", kind: "main", private_b: "1" }];
  const x = markDestroy(ivs, ["0 box hidden (window 1)", "45000 box destroyed after 45 s hidden (window 1)"], rows).rows[0];
  assert.deepEqual([x.box_renderer, x.box_renderer_pid, x.ended_in_gap], ["unknown: no sample rows at an end of the gap", "", ""], "the after-side rows are another launch's");
});

test("an interval is not valid on a cut-off input: a missing or repeated sample time, a process row without CPU or memory, an empty power cell (C3's pass on #9)", () => {
  const p = { "10@1": [0, 1, 2] };
  const base = groupIntervals(rows({ procs: p, power: [["AC", "g"], ["AC", "g"], ["AC", "g"]] }))[0];
  assert.equal(summariseInterval(base).valid, true, "the control");
  const t = structuredClone(base); t.samples[1].t = NaN;
  assert.match(summariseInterval(t).note, /sample time is missing or not increasing/);
  const rep = structuredClone(base); rep.samples[2].t = rep.samples[1].t;
  assert.equal(summariseInterval(rep).valid, false);
  const cut = structuredClone(base); [...cut.samples[2].procs.values()][0].cpu = NaN;
  const c = summariseInterval(cut); assert.equal(c.valid, false); assert.match(c.note, /1 process row\(s\) cut off/);
  const mem = structuredClone(base); [...mem.samples[0].procs.values()][0].priv = NaN;
  assert.equal(summariseInterval(mem).valid, false);
  const pw = structuredClone(base); pw.samples[1].power = "";
  const e = summariseInterval(pw); assert.equal(e.valid, false); assert.match(e.note, /power source was unknown in 1 of 3 samples/);
});

test("no claim from an absent input: without the program's log every interval is rejected; no span gives no line count; no talk events give no message count (C3's pass on #9)", () => {
  const ivs = [{ launch: "L", phase: "b1/0_baseline_idle", interval: "1", t0_ms: 0, t1_ms: 10, valid: true, note: "" }];
  const n = markNoLog(ivs)[0];
  assert.deepEqual([n.valid, n.card, n.remark], [false, "unknown", "unknown"]);
  assert.match(n.note, /the program's log is missing/);
  assert.deepEqual(markReplies([{ launch: "L", t0_ms: NaN, t1_ms: NaN }], ["5 line x"]).map((x) => [x.lines_total, x.calls_total]), [["", ""]]);
  const t = launchTotals([{ launch: "L", intended_msgs: "", issued_msgs: "" }], [{ launch: "L", kind: "launched", t_ms: "0" }, { launch: "L", kind: "stopped", t_ms: "10" }], []);
  assert.deepEqual([t[0].msgs_intended, t[0].msgs_issued, t[0].lines_total], ["", "", 0]);
});

test("toCsv writes every column any row has: a short first row drops nothing (C3's pass on #9)", () => {
  const csv = toCsv([{ a: 1, note: "fewer than two samples" }, { a: 2, b: 3, after_destroy: "yes" }]);
  assert.equal(csv.split("\n")[0], "a,note,b,after_destroy");
  assert.deepEqual(parseCsv(csv).map((r) => [r.a, r.b, r.after_destroy]), [["1", "", ""], ["2", "3", "yes"]]);
});

test("a rebuild in the same launch ends the no-box side: a 5b interval at or after it is out, earlier ones stay (Codex on #9, fb429a6)", () => {
  const iv = (launch, phase, interval, t0, t1) => ({ launch, phase, interval, t0_ms: t0, t1_ms: t1, valid: true });
  const run = (built) => markDestroy([iv("L", "b2/5a_closed_kept", "1", 5000, 36000), iv("L", "b2/5b_after_destroy", "1", 57000, 72000), iv("L", "b2/5b_after_destroy", "2", 73000, 88000)],
    ["1000 box hidden (window 4)", "46000 box destroyed after 45 s hidden (window 4)", `${built} box built (window 5)`], [], 1, { L: { from: 0, to: 99000 } });
  const b5 = (m) => m.intervals.filter((x) => x.phase.endsWith("5b_after_destroy")).map((x) => [x.after_destroy, x.valid]);
  const his = run(50000);
  assert.deepEqual(b5(his), [["rebuilt", false], ["rebuilt", false]], "his: destroyed at 46 s, built at 50 s, 5b from 57 s");
  assert.match(his.intervals[1].note, /built again at 50000, before this interval ended: out of the no-box comparison/);
  assert.equal(his.rows[0].note, "", "the destroy itself is clean");
  assert.deepEqual(b5(run(75000)), [["yes", true], ["rebuilt", false]], "a rebuild in the middle of 5b");
  assert.deepEqual(b5(run(95000)), [["yes", true], ["yes", true]], "the control: a rebuild after 5b");
  const ph = summarisePhases(run(75000).intervals).filter((x) => x.phase.endsWith("5b_after_destroy"));
  assert.deepEqual(ph.map((x) => [x.after_destroy, x.valid]), [["yes", 1], ["rebuilt", 0]]);
});

test("each launch reads only its own log: window numbers start again, so another launch's hide is not taken (Codex on #9, fb429a6)", () => {
  const iv = (launch, phase, t0, t1) => ({ launch, phase, interval: "1", t0_ms: t0, t1_ms: t1, valid: true });
  const ivs = [iv("A", "b1/0_baseline_idle", 0, 9000), iv("B", "b2/5a_closed_kept", 105000, 136000), iv("B", "b2/5b_after_destroy", 157000, 188000)];
  const log = ["1000 box hidden (window 1)", "145000 box destroyed after 45 s hidden (window 1)"]; // launch B never logged its own hide of window 1
  const m = markDestroy(ivs, log, [], 1, { A: { from: 0, to: 99000 }, B: { from: 100000, to: 199000 } });
  assert.match(m.rows[0].note, /no "box hidden" line of window 1 before the destroy/);
  assert.equal(m.rows[0].hidden_ms, "", "launch A's line at 1000 is not B's");
  assert.equal(m.intervals[2].after_destroy, "unverified");
});

test("a kept box is one shown to be there and hidden the whole interval: built, shown, lost or never hidden is out (C1 on #9)", () => {
  const iv = (interval, t0, t1) => ({ launch: "L", phase: "b2/5a_closed_kept", interval, t0_ms: t0, t1_ms: t1, valid: true });
  const b = { launch: "L", phase: "b2/5b_after_destroy", interval: "1", t0_ms: 57000, t1_ms: 88000, valid: true };
  const run = (log, ivs = [iv("1", 5000, 20000), iv("2", 21000, 36000)]) => markDestroy([...ivs, b], log, [], 1, { L: { from: 0, to: 99000 } }).intervals.filter((x) => x.phase.endsWith("5a_closed_kept")).map((x) => [x.kept_box, x.valid, x.note ?? ""]);
  const ok = ["500 box built (window 1)", "1000 box hidden (window 1)", "46000 box destroyed after 45 s hidden (window 1)"];
  assert.deepEqual(run(ok).map((x) => x[0]), ["yes", "yes"], "the control");
  const shown = run(["500 box built (window 1)", "1000 box hidden (window 1)", "25000 box hidden (window 1)", "70100 box destroyed after 45 s hidden (window 1)"]);
  assert.deepEqual(shown.map((x) => x[0]), ["no", "no"], "shown and hidden again at 25 s: inside the second, after the first began (and the destroy is past the gap)");
  assert.match(shown[1][2], /"box hidden \(window 1\)" at 25000, inside this interval/);
  assert.match(shown[0][2], /hidden again at 25000, after this interval began/);
  const lost = run([...ok, "10000 box lost"]);
  assert.deepEqual(lost.map((x) => x[0]), ["no", "yes"], "a loss inside the first");
  const rebuilt = run([...ok, "30000 box built (window 2)"]);
  assert.deepEqual(rebuilt.map((x) => x[0]), ["yes", "no"], "a build inside the second");
  const never = run(["46000 box destroyed after 45 s hidden (window 1)"]);
  assert.deepEqual(never.map((x) => x[0]), ["unverified", "unverified"], "never built or hidden in this launch: the destroy has no hide, so it proves nothing");
  assert.deepEqual(run([]).map((x) => x[0]), ["unverified", "unverified"], "no destroy at all");
});
