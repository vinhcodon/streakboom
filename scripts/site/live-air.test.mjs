// The air of the Live page between the gusts (ADR-0209 points 23 to 25): the rules Vinh approved, held over a whole day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { airAt } from "../../site/live-air.js";
import { gustAt, roomTime, sunTimes } from "../../site/live-day.js";

const FROM = Date.parse("2026-12-26T00:00:00+07:00");
const look = (ms, more = {}) => {
  const { rise, set } = sunTimes(ms), gust = gustAt(ms).gust > 0;
  return { gust, air: airAt(ms, { minute: roomTime(ms).second / 60, rise, set, gust, ...more }) };
};
const day = [];
for (let ms = FROM; ms < FROM + 86400e3; ms += 100) day.push({ ms, ...look(ms) });

test("one thing at a time: a gust, a puff and a passing cloud never meet", () => {
  for (const { ms, gust, air } of day) assert.ok([gust, !!air.puff, air.light > 0].filter(Boolean).length <= 1, new Date(ms).toISOString());
  assert.ok(day.some((d) => d.air.puff) && day.some((d) => d.air.light > 0) && day.some((d) => !d.gust && d.air.sway === 0), "each of them does happen");
});

test("after a gust, at least 30 seconds with only the hem", () => {
  let ended = -Infinity, soonest = Infinity;
  for (const { ms, gust, air } of day) {
    if (gust) ended = ms;
    else if (air.puff || air.light > 0) soonest = Math.min(soonest, (ms - ended) / 1000);
  }
  assert.ok(soonest >= 30, String(soonest));
});

test("a puff is .27 to .36 of a gust, by day and by night alike (the amount the author chose, ADR-0213)", () => {
  for (const { air } of day) if (air.puff) assert.ok(air.puff.amp >= 0.27 && air.puff.amp <= 0.36, String(air.puff.amp));
});

test("nothing blinks: the sway and the light move in small steps", () => {
  let was = day[0], sway = 0, light = 0;
  for (const now of day.slice(1)) {
    if (!now.gust && !was.gust) (sway = Math.max(sway, Math.abs(now.air.sway - was.air.sway))), (light = Math.max(light, Math.abs(now.air.light - was.air.light)));
    was = now;
  }
  assert.ok(sway < 0.05 && light < 0.09, sway + " " + light);
});

test("everyone sees the same: it comes from the time alone, in any order and any time zone", () => {
  const moments = day.filter((_, i) => i % 7001 === 0).map((d) => d.ms);
  const here = moments.map((ms) => look(ms).air);
  assert.deepEqual([...moments].reverse().map((ms) => look(ms).air).reverse(), here);
  const code = `const a = await import(${JSON.stringify(new URL("../../site/live-air.js", import.meta.url).href)}), d = await import(${JSON.stringify(new URL("../../site/live-day.js", import.meta.url).href)});
    console.log(JSON.stringify(${JSON.stringify(moments)}.map((ms) => { const s = d.sunTimes(ms); return a.airAt(ms, { minute: d.roomTime(ms).second / 60, rise: s.rise, set: s.set, gust: d.gustAt(ms).gust > 0 }); })))`;
  const far = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, TZ: "America/Los_Angeles" }, encoding: "utf8" });
  assert.equal(far.status, 0, far.stderr);
  assert.deepEqual(JSON.parse(far.stdout), JSON.parse(JSON.stringify(here)));
});

test("the clouds go on: no moment at which they all jump", () => {
  const sky = (iso) => look(Date.parse(iso)).air.sky;
  // where the count once began again at nothing (every 34.7 days), it now goes on
  const before = sky("2027-01-15T07:59:50+07:00"), after = sky("2027-01-15T08:00:10+07:00");
  assert.ok(after > before && after - before < 1, before + " " + after);
  // and on the day the page was approved they stand where they were seen
  const ms = Date.parse("2026-12-26T12:00:00+07:00"), s = (ms + 252e5) / 1000;
  assert.equal(sky("2026-12-26T12:00:00+07:00"), (Math.floor(s / 2.5) * 2.5) / 60 * 2 % 100000);
});

test("when rain has taken the air, nothing of it is left", () => {
  for (const { ms } of day.filter((_, i) => i % 50 === 0)) {
    const { air } = look(ms, { damp: 0 });
    assert.ok(air.sway === 0 && air.puff === null && air.light === 0 && air.every >= 100);
  }
});
