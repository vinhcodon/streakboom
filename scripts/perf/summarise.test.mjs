// node --test "scripts/perf/*.test.mjs"   (CI runs it). Made-up samples only; see summarise.mjs for the method.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardSpans, groupIntervals, latency, markCards, markRemarks, markTalk, parseCsv, summariseInterval, summarisePhases, toCsv, trend } from "./summarise.mjs";

const MB = 1048576;
/** Builds raw rows: procs is { "pid@start": [cpu_s at each sample] } (null where the process is absent). */
function rows({ launch = "1", phase = "p", interval = "1", t0 = 0, periodMs = 1000, procs, job = null, inJob = {} }) {
  const out = [];
  const n = Math.max(...Object.values(procs).map((a) => a.length));
  for (let i = 0; i < n; i++) {
    for (const [key, cpus] of Object.entries(procs)) {
      if (cpus[i] === null || cpus[i] === undefined) continue;
      const [pid, start] = key.split("@");
      out.push({ launch, phase, interval, sample: String(i), t_ms: String(t0 + i * periodMs), pid, start, name: "x", cpu_s: String(cpus[i]),
        private_b: String(10 * MB), ws_b: String(20 * MB), job_cpu_s: job ? String(job[i]) : "", in_job: inJob[key] ?? (job ? "1" : "") });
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

test("latency: from the app's receipt of the command to the first and last enqueued line, with the call count", () => {
  const events = [
    { launch: "1", kind: "written", cmd: "type:@Paws hi", t_ms: "1000" },
    { launch: "1", kind: "received", cmd: "type:@Paws hi", t_ms: "1250" },
    { launch: "1", kind: "written", cmd: "type:hello both", t_ms: "5000" },
    { launch: "1", kind: "received", cmd: "type:hello both", t_ms: "5100" },
    { launch: "1", kind: "received", cmd: "hotbox", t_ms: "9000" },
  ];
  const log = ["1300 call paws group", "1700 line paws say to=person hi", "5150 call peak group", "5160 call paws group",
    "5600 line peak say to=person a", "6900 line paws say to=person b", "9500 line peak say to=person late", "garbage"];
  assert.deepEqual(latency(events, log), [
    { launch: "1", cmd: "type:@Paws hi", channel_ms: 250, first_ms: 450, last_ms: 450, lines: 1, calls: 1, ambiguous: 0 },
    { launch: "1", cmd: "type:hello both", channel_ms: 100, first_ms: 500, last_ms: 1800, lines: 2, calls: 2, ambiguous: 0 },
  ]);
});

test("latency pairs each write with its own receipt in order, stops at the launch's end, and flags a reply cut by the next command (Codex on #9)", () => {
  const events = [
    { launch: "A", kind: "written", cmd: "type:hi", t_ms: "1000" }, { launch: "A", kind: "received", cmd: "type:hi", t_ms: "1010" },
    { launch: "A", kind: "written", cmd: "type:hi", t_ms: "2000" }, { launch: "A", kind: "received", cmd: "type:hi", t_ms: "2010" },
    { launch: "A", kind: "written", cmd: "type:last", t_ms: "4000" }, { launch: "A", kind: "received", cmd: "type:last", t_ms: "4010" },
    { launch: "A", kind: "stopped", cmd: "", t_ms: "6000" },
    { launch: "B", kind: "launched", cmd: "", t_ms: "7000" },
  ];
  const log = ["1500 line peak say to=person one", "1990 call paws group", "2500 line peak say to=person two", "4500 line peak say to=person three",
    "7500 line peak say to=person of launch B", "7600 call peak group"];
  const l = latency(events, log);
  assert.deepEqual(l.map((x) => x.channel_ms), [10, 10, 10], "the second 'type:hi' is paired with its own write, not the first (was 10 and 1010)");
  assert.deepEqual(l.map((x) => [x.lines, x.calls]), [[1, 1], [1, 0], [1, 0]], "launch B's line and call are not given to the last command of A");
  assert.deepEqual(l.map((x) => x.ambiguous), [1, 0, 0], "a call 20 ms before the next receipt: either command's");
});

test("latency: a program that answers before the runner notes the receipt keeps its own line (the full-speed dry run, 2026-12-24)", () => {
  // as seen: the receipt is noted by polling, so the line of each message is logged a few ms BEFORE its receipt row
  const events = [
    { launch: "1", kind: "written", cmd: "type:a", t_ms: "1000" }, { launch: "1", kind: "received", cmd: "type:a", t_ms: "1030" },
    { launch: "1", kind: "written", cmd: "type:b", t_ms: "6000" }, { launch: "1", kind: "received", cmd: "type:b", t_ms: "6065" },
    { launch: "1", kind: "written", cmd: "type:c", t_ms: "12000" }, { launch: "1", kind: "received", cmd: "type:c", t_ms: "12035" },
    { launch: "1", kind: "written", cmd: "pawsleave", t_ms: "20000" }, { launch: "1", kind: "received", cmd: "pawsleave", t_ms: "20030" },
  ];
  const log = ["1020 call peak solo", "1021 line peak say to=person a", "6040 call peak solo", "6041 line peak say to=person b",
    "12020 call peak solo", "12021 line peak say to=person c", "20010 paws left the chat"];
  const l = latency(events, log);
  assert.deepEqual(l.map((x) => [x.cmd, x.lines, x.calls, x.first_ms, x.ambiguous]),
    [["type:a", 1, 1, -9, 0], ["type:b", 1, 1, -24, 0], ["type:c", 1, 1, -14, 0]], "was: a got b's line at +5011 ms, c got none");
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
  assert.deepEqual(t[0], { launch: "1", phase: "5b", intervals: 3, first: "1.1", last: "10.1", private_mb_first: 100, private_mb_last: 130, private_mb_change: 30, ws_mb_first: 180, ws_mb_last: 200, ws_mb_change: 20 });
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
