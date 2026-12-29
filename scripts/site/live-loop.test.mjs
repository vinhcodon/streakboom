// The Live page's loop (site/live.js as it is) under a clock that the test moves: a computer's clock can step back or forward, or sleep, in the
// middle of a gust (ADR-0209). The browser and C5's painter are stand-ins; the painter only notes what it was asked to draw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { GUST, ROOM_OFFSET_MS, gustAt, gustOf } from "../../site/live-day.js";

const clock = { wall: 0, perf: 0, queue: [], next: 1 };
const later = (run, ms) => (clock.queue.push({ id: clock.next, at: clock.perf + ms, run }), clock.next++);
const cancel = (id) => (clock.queue = clock.queue.filter((e) => e.id !== id));
/** Time passes: the timers and frames that fall due run in their order. */
function pass(ms) {
  const until = clock.perf + ms;
  for (;;) {
    const due = clock.queue.filter((e) => e.at <= until).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!due) break;
    cancel(due.id);
    clock.wall += Math.max(0, due.at - clock.perf);
    clock.perf = Math.max(clock.perf, due.at);
    due.run(clock.perf);
  }
  clock.wall += until - clock.perf;
  clock.perf = until;
}

const draws = [];
let weather = () => {};
const quiet = () => {};
const context = { getExtension: () => null, drawImage: quiet, getImageData: () => ({ data: [0, 0, 0, 0] }) };
const element = () => ({ style: {}, classList: { add: quiet, remove: quiet, toggle: quiet }, setAttribute: quiet, addEventListener: quiet, append: quiet, remove: quiet, getContext: () => context });
const stage = { ...element(), prepend: quiet }, scene = { ...element(), dataset: { weather: "/weather.json" }, clientWidth: 1200, clientHeight: 600, querySelector: () => stage };
globalThis.__live = {
  room: () => ({ els: [], canvas: { addEventListener: quiet, getContext: () => ({ isContextLost: () => false }) }, fit: quiet, snapshot: element, dispose: quiet,
    draw: (asked) => draws.push({ t: asked.t, wall: clock.wall }) }),
  watch: async (_url, on) => ((weather = on), on(null)),
};
Object.assign(globalThis, {
  document: { getElementById: () => scene, createElement: element, addEventListener: quiet, hidden: false },
  matchMedia: () => ({ matches: false, addEventListener: quiet }),
  addEventListener: quiet,
  Image: class { dataset = {}; after() {} remove() {} set src(_) { queueMicrotask(() => this.onload?.()); } },
  fetch: async () => ({ json: async () => ({}) }),
  setTimeout: (run, ms = 0) => later(run, ms),
  clearTimeout: cancel,
  requestAnimationFrame: (run) => later(run, 16),
  cancelAnimationFrame: cancel,
});
Date.now = () => clock.wall;
Object.defineProperty(globalThis, "performance", { value: { now: () => clock.perf }, configurable: true });

/** The moment a gust of the room's day begins, for a slot counted from noon of 27 December 2026 in Hanoi. */
const SLOT = Math.floor(Date.parse("2026-12-27T12:00:00Z") / 1000 / GUST.every);
const start = (n) => gustOf(SLOT + n) * 1000 - ROOM_OFFSET_MS;

/** Every picture asked for since `from`: at rest, or the gust exactly where the clock says it is. */
function sound(from) {
  const seen = draws.slice(from);
  for (const { t, wall } of seen) {
    if (t === 0) continue;
    const { gust } = gustAt(wall);
    assert.ok(gust > 0 && Math.abs(t - (2 + gust * GUST.length)) < 1e-6, `drew t=${t} where the gust is at ${gust}`);
  }
  return seen;
}

test("a clock that steps, sleeps or runs into rain never leaves the gust drawing elsewhere", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "live-loop-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ["live.js", "live-day.js", "live-air.js", "live-still.js", "live-moon.js"]) copyFileSync(fileURLToPath(new URL("../../site/" + f, import.meta.url)), join(dir, f));
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  writeFileSync(join(dir, "live-light.js"), "export const Room = () => globalThis.__live.room();\n");
  writeFileSync(join(dir, "live-weather.js"), "export const watch = (...a) => globalThis.__live.watch(...a);\n");
  clock.wall = start(0) - 2000;
  await import(pathToFileURL(join(dir, "live.js")).href);
  // the clock moves a little as it waits: the running picture waits for the painting to fade in
  for (let i = 0; i < 2000 && !draws.length; i++) {
    await new Promise((ok) => setImmediate(ok));
    if (i % 50 === 49) pass(100);
  }
  assert.ok(draws.length, "the loop runs");

  const into = (seconds) => {
    clock.wall = start(0) + seconds * 1000;
    pass(1500);
  };
  into(3);
  assert.ok(sound(0).some((d) => d.t > 2), "the gust is drawn");
  for (const [what, move, blows] of [
    ["an hour back", () => (clock.wall -= 3600_000), false],
    ["back inside the gust", () => (clock.wall -= 2000), true],
    ["forward past its end", () => (clock.wall += 60_000), false],
    ["into another gust", () => (clock.wall = start(2) + 5000), true],
    ["a long sleep", () => ((clock.wall += 3 * 3600_000), (clock.perf += 3 * 3600_000)), false],
  ]) {
    into(3);
    let from = draws.length;
    move();
    pass(1000);
    const seen = sound(from);
    assert.ok(seen.length, what + ": the picture goes on");
    if (blows) assert.ok(seen.some((d) => d.t > 0), what + ": the gust of the new time is drawn");
    from = draws.length;
    pass(400_000);
    assert.ok(sound(from).some((d) => d.t > 0), what + ": later gusts still come");
  }

  into(3);
  weather({ sky: "rain" });
  const from = draws.length;
  pass(5000);
  const wet = sound(from);
  assert.ok(wet.length > 50 && wet.every((d) => d.t === 0), "in rain the curtain hangs still and the drops move");
});
