// The clock of the Live page (ADR-0209): when Peak sleeps, when a gust comes, and that both are the same for everyone, whatever their time zone.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { GUST, NAP, NIGHT_FROM, UP_BEFORE_SUNRISE, gustAt, poseAt, roomTime, sunTimes } from "../../site/live-day.js";

/** A moment given as the room's own wall clock (UTC+7). */
const at = (text) => Date.parse(text + "+07:00");
const awake = { sleeping: false, nap: false }, night = { sleeping: true, nap: false }, napping = { sleeping: true, nap: true };

test("the approved hours: nap 12:45 to 14:15, night from 22:30", () => {
  assert.deepEqual([NAP, NIGHT_FROM, UP_BEFORE_SUNRISE], [[765, 855], 1350, 40]);
  for (const [time, pose] of [["12:44:59", awake], ["12:45:00", napping], ["14:14:59", napping], ["14:15:00", awake], ["22:29:59", awake], ["22:30:00", night]]) {
    assert.deepEqual(poseAt(at("2026-12-26T" + time)), pose, time);
  }
});

test("Peak is up forty minutes before the date's sunrise, in December and in June", () => {
  for (const date of ["2026-12-26", "2026-06-26"]) {
    const midnight = at(date + "T00:00:00"), up = midnight + (sunTimes(midnight + 432e5).rise - UP_BEFORE_SUNRISE) * 60000;
    assert.deepEqual(poseAt(up - 1000), night, date);
    assert.deepEqual(poseAt(up + 1000), awake, date);
  }
});

test("asleep across Hanoi's midnight and across New Year", () => {
  for (const time of ["2026-12-26T23:59:59", "2026-12-27T00:00:00", "2026-12-31T23:59:59", "2027-01-01T00:00:00", "2027-01-01T03:00:00"]) assert.deepEqual(poseAt(at(time)), night, time);
  assert.equal(roomTime(at("2027-01-01T00:00:00")).second, 0);
  const a = sunTimes(at("2026-12-31T23:59:00")), b = sunTimes(at("2027-01-01T00:01:00"));
  assert.ok(Math.abs(a.rise - b.rise) < 2 && Math.abs(a.set - b.set) < 2, "no jump of the sun at New Year");
});

test("a visitor in any time zone sees the same room", () => {
  const moments = ["2026-12-26T12:45:00", "2026-12-26T22:30:00", "2027-01-01T00:00:00", "2026-03-29T01:30:00"].map(at);
  const url = new URL("../../site/live-day.js", import.meta.url).href;
  const code = `const m = await import(${JSON.stringify(url)}); console.log(JSON.stringify(${JSON.stringify(moments)}.map((t) => [m.poseAt(t), m.gustAt(t), m.sunTimes(t)])))`;
  const seen = ["UTC", "America/Los_Angeles", "Europe/Paris", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago"].map((TZ) => {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, TZ }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  });
  for (const out of seen) assert.equal(out, seen[0]);
});

test("gusts by day: one every two to three minutes, 16.4 seconds long, and `left` leads to the next change", () => {
  const from = at("2026-12-26T09:00:00");
  let starts = [], was = 0;
  for (let ms = from; ms < from + 6 * 3600 * 1000; ms += 100) {
    const { gust, left } = gustAt(ms);
    assert.ok(gust >= 0 && gust < 1 && left > 0 && left <= (GUST.every + GUST.jitter) * 1000);
    if (gust > 0 && was === 0) starts.push(ms);
    was = gust;
  }
  const gaps = starts.slice(1).map((ms, i) => (ms - starts[i]) / 1000);
  assert.ok(Math.min(...gaps) >= 119 && Math.max(...gaps) <= 181, Math.min(...gaps) + " to " + Math.max(...gaps));
  const quiet = gustAt(from + 1);
  if (quiet.gust === 0) assert.ok(gustAt(from + 1 + quiet.left + 1).gust > 0, "after `left` the gust is blowing");
});

test("gusts at night: as many as by day", () => {
  const from = at("2026-12-26T23:00:00");
  let starts = 0, was = 0;
  for (let ms = from; ms < from + 20 * GUST.every * 1000; ms += 100) {
    const { gust } = gustAt(ms);
    if (gust > 0 && was === 0) starts++;
    was = gust;
  }
  assert.equal(starts, 20);
});

test("sunrise and sunset in Hanoi agree with a published table within two minutes", () => {
  // gaisma.com, Hanoi, 2026
  for (const [date, rise, set] of [["2026-03-26", "05:56", "18:09"], ["2026-06-26", "05:17", "18:41"], ["2026-09-26", "05:46", "17:50"], ["2026-12-26", "06:31", "17:23"]]) {
    const sun = sunTimes(Date.parse(date + "T12:00:00+07:00"));
    for (const [got, want] of [[sun.rise, rise], [sun.set, set]]) assert.ok(Math.abs(got - (Number(want.slice(0, 2)) * 60 + Number(want.slice(3)))) <= 2, date + " " + want + " " + got);
  }
});
