// The still painting of the Live page (site/live.js as it is): where nothing can move it is that of the hour in Hanoi, it follows the hour, and it
// is never started over (ADR-0209). The browser is a stand-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sunTimes } from "../../site/live-day.js";
import { stillAt } from "../../site/live-still.js";
import { moonSky } from "../../site/live-moon.js";

const hanoi = (text) => Date.parse(text + "+07:00");

test("the painting of a moment follows that date's sunrise and sunset and the pose, in December and in June", () => {
  for (const date of ["2026-12-21", "2027-06-21"]) {
    const { rise, set } = sunTimes(hanoi(date + "T12:00"));
    const at = (minute) => stillAt(hanoi(date + "T00:00") + Math.round(minute * 60) * 1000);
    for (const [minute, file] of [
      [0, "still-night"], [rise - 41, "still-night"], [rise - 39, "still-dark"], [rise - 19, "still-twilight"], [rise + 59, "still-twilight"], [rise + 61, "still-day"],
      [12 * 60 + 46, "still-nap"], [14 * 60 + 16, "still-day"], [set - 85, "still-day"], [set - 83, "still-late-early"], [set - 54, "still"], [set - 13, "still"], [set - 11, "still-late-end"], [set - 6, "still-late-end"], [set - 4, "still-dusk"],
      [set + 28, "still-dark"], [22 * 60 + 29, "still-dark"], [22 * 60 + 31, "still-night"],
    ]) assert.equal(at(minute), file + ".webp", date + " at minute " + Math.round(minute));
  }
});

test("under cloud or rain the paintings are the cloudy ones; at night and in the dark there is one for any weather", () => {
  const { rise, set } = sunTimes(hanoi("2026-12-21T12:00"));
  const at = (minute) => stillAt(hanoi("2026-12-21T00:00") + Math.round(minute * 60) * 1000, true);
  for (const [minute, file] of [
    [0, "still-night"], [rise - 39, "still-dark"], [rise, "still-cloudy-dawn"], [rise + 61, "still-cloudy-day"], [12 * 60 + 46, "still-cloudy-nap"],
    [set - 73, "still-cloudy-day"], [set - 71, "still-cloudy-late"], [set - 2, "still-cloudy-dusk"], [set + 28, "still-dark"],
  ]) assert.equal(at(minute), file + ".webp", "at minute " + Math.round(minute));
  for (const f of ["day", "late", "nap", "dawn", "dusk"]) assert.ok(readFileSync(new URL(`../../site/assets/live/still-cloudy-${f}.webp`, import.meta.url)).length > 10_000);
});

let copies = 0;
/**
 * site/live.js in a browser that does what the test says: `webgl` there or not, `broken` pictures that do not come, `held` pictures that wait for
 * `release`, the system's reduced motion, a hidden tab, and clocks it moves. `asked` is every request the script makes, pictures and data.
 */
async function open(t, { at, webgl = false, broken = new Set(), held = new Set(), calm = false, hidden = false, late = 0, painter, weather, claimed, manual = false }) {
  const dir = mkdtempSync(join(tmpdir(), "live-still-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ["live.js", "live-day.js", "live-air.js", "live-still.js", "live-moon.js"]) copyFileSync(fileURLToPath(new URL("../../site/" + f, import.meta.url)), join(dir, f));
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  writeFileSync(join(dir, "live-light.js"), "await globalThis.__still.painter;\nglobalThis.__still.imported = true;\nexport const Room = () => globalThis.__still.room();\n");

  // "real": the site's own watcher, asking a weather.json that never answers
  if (weather === "real") copyFileSync(fileURLToPath(new URL("../../site/live-weather.js", import.meta.url)), join(dir, "live-weather.js"));
  else writeFileSync(join(dir, "live-weather.js"), "export const watch = (...a) => globalThis.__still.watch(...a);\n");

  const page = { at, shown: [], asked: [], timers: [], intervals: new Set(), broken, held, waiting: [], dataSignals: [], rooms: [], draws: 0, fits: 0, imported: false, perf: late, claimed };
  const quiet = () => {};
  const classes = new Set();
  const listeners = new Map();
  const on = (name, run) => (listeners.get(name) ?? listeners.set(name, new Set()).get(name)).add(run);
  const off = (name, run) => listeners.get(name)?.delete(run);
  page.fire = (name, event = {}) => [...(listeners.get(name) ?? [])].forEach((run) => run(event));
  const listen = (name, run, options) => (on(name, run), options?.signal?.addEventListener("abort", () => off(name, run)));
  const context = { getExtension: () => null, drawImage: quiet, getImageData: () => ({ data: [0, 0, 0, 0] }), isContextLost: () => false };
  const element = () => ({ style: {}, dataset: {}, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: quiet }, setAttribute: quiet, addEventListener: quiet, append: quiet, remove: quiet, getContext: () => (webgl ? context : null) });
  const take = (im) => ((im.isConnected = false), (page.shown = page.shown.filter((x) => x !== im)));
  const put = (im, i) => (take(im), (im.isConnected = true), page.shown.splice(i, 0, im));
  class Picture {
    dataset = {};
    set src(path) {
      this.cancelled = !path;
      if (!path) return;
      this.file = path.split("/assets/live/")[1].split("?")[0];
      page.asked.push(this.file);
      const come = () => !this.cancelled && (page.broken.has(this.file) ? this.onerror?.() : this.onload?.());
      if (page.held.has(this.file)) page.waiting.push({ file: this.file, come });
      else queueMicrotask(come);
    }
    after(next) { put(next, page.shown.indexOf(this) + 1); }
    remove() { take(this); }
  }
  const stage = { ...element(), prepend: (im) => put(im, 0), querySelector: () => null, append: (el) => (page.group = el) };
  const scene = { ...element(), dataset: weather ? { weather: "/weather.json" } : {}, clientWidth: 1200, clientHeight: 600, querySelector: () => stage };
  /** The painter: each one built is noted, with whether its canvas is still on the page. */
  globalThis.__still = {
    room: () => {
      const canvas = { removed: false, classes: [], classList: { add: (c) => canvas.classes.push(c) }, setAttribute: quiet, addEventListener: (name, run) => (room.events[name] = run), getContext: () => context, remove() { this.removed = true; } };
      const room = { events: {}, canvas, els: [canvas], disposed: false, fit: () => listen("resize", room.refit), refit: () => page.fits++, unwatch: () => off("resize", room.refit), snapshot: element, dispose: () => (room.disposed = true), draw: (o) => ((page.last = { ...o }), page.draws++) };
      page.rooms.push(room);
      return room;
    },
    set imported(v) { page.imported = v; },
    painter, // a promise the painter's module waits for
    watch: (_address, apply, signal) => ((page.weatherSignal = signal), (page.claim = apply), page.claimed && apply(page.claimed), weather),
  };
  const motion = { matches: calm, addEventListener: (_name, run) => on("motion", run) };
  Object.assign(globalThis, {
    document: { getElementById: () => scene, createElement: element, addEventListener: listen, removeEventListener: off, hidden },
    matchMedia: () => motion,
    addEventListener: listen,
    Image: Picture,
    fetch: async (path, options) => {
      if (path === "/weather.json") return new Promise((_ok, no) => (page.weatherSignal = options.signal).addEventListener("abort", () => no(new Error("aborted"))));
      const file = path.split("/assets/live/")[1];
      page.asked.push(file);
      page.dataSignals.push(options.signal);
      if (page.held.has(file)) return new Promise((_ok, no) => options.signal?.addEventListener("abort", () => no(new Error("aborted"))));
      return { json: async () => ({}) };
    },
    setTimeout: (run, ms = 0) => page.timers.push({ run, ms }),
    clearTimeout: (id) => id && (page.timers[id - 1] = null),
    setInterval: (run) => (page.intervals.add(run), run),
    clearInterval: (run) => page.intervals.delete(run),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: quiet,
  });
  Date.now = () => page.at;
  Object.defineProperty(globalThis, "performance", { value: { now: () => page.perf }, configurable: true });
  // Unless the test says `manual`, the short waits pass by themselves: the painting's own fade (450) and the moment to reach the screen (60).
  page.settle = async () => {
    for (;;) {
      for (let i = 0; i < 100; i++) await new Promise((ok) => setImmediate(ok));
      const due = manual ? [] : [...page.timers.entries()].filter(([, e]) => e?.ms === 450 || e?.ms === 60);
      if (!due.length) return;
      for (const [i, e] of due) (page.timers[i] = null), e.run();
    }
  };
  /** The timers of this length run: 1000 is the wait for the weather, 2000 the wait for the painting, 60 the moment to reach the screen, 1100 the end of a fade. */
  page.after = async (ms) => {
    for (const [i, e] of page.timers.entries()) if (e?.ms === ms) (page.timers[i] = null), e.run();
    await page.settle();
  };
  /** The hour is looked at again, and the fades finish. */
  page.tick = async (to) => {
    page.perf += Math.max(0, to - page.at);
    page.at = to;
    for (const run of page.intervals) run();
    await page.settle();
    await page.after(1100);
  };
  page.release = async (file) => {
    const due = page.waiting.filter((w) => w.file === file);
    page.waiting = page.waiting.filter((w) => w.file !== file);
    page.held.delete(file);
    for (const w of due) w.come();
    await page.settle();
  };
  /** The lengths of the waits still to run. */
  page.waits = () => page.timers.filter(Boolean).map((e) => e.ms);
  page.hide = async (value) => { document.hidden = value; page.fire("visibilitychange"); await page.settle(); };
  page.reduce = async (value) => { motion.matches = value; page.fire("motion"); await page.settle(); };
  page.files = () => page.shown.map((im) => im.file);
  page.stills = () => page.asked.filter((f) => /^still/.test(f));
  page.classes = classes;
  page.scene = scene;
  await import(pathToFileURL(join(dir, "live.js")).href + "?" + ++copies);
  await page.settle();
  return page;
}

test("without WebGL only the painting of the hour is fetched, and it follows the hour without being started over", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01") });
  assert.deepEqual(page.asked, ["still-night.webp"]);
  assert.deepEqual(page.files(), ["still-night.webp"]);
  assert.equal(page.scene.style.background, "#0e233e");
  const first = page.shown[0];
  await page.tick(hanoi("2026-12-26T23:30"));
  assert.equal(page.shown[0], first, "the same hour of light: the same element");
  await page.tick(hanoi("2026-12-27T06:30"));
  await page.tick(hanoi("2026-12-27T10:00"));
  assert.deepEqual(page.files(), ["still-day.webp"], "the last one is taken away");
  assert.deepEqual(page.asked, ["still-night.webp", "still-twilight.webp", "still-day.webp"]);
});

test("back from a hidden tab, the painting is that of the new hour", async (t) => {
  const page = await open(t, { at: hanoi("2027-06-21T16:00") });
  assert.deepEqual(page.files(), ["still-day.webp"]);
  await page.hide(true);
  page.at = hanoi("2027-06-21T21:00");
  await page.hide(false);
  assert.equal(page.files().at(-1), "still-dark.webp");
});

test("a painting that does not come leaves what is there and is asked for again", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01"), broken: new Set(["still-night.webp"]) });
  assert.deepEqual(page.files(), [], "the wall's blue");
  assert.equal(page.scene.style.background, "#0e233e");
  page.broken.clear();
  await page.tick(hanoi("2026-12-26T23:02"));
  assert.deepEqual(page.files(), ["still-night.webp"]);
  page.broken.add("still-twilight.webp");
  await page.tick(hanoi("2026-12-27T06:30"));
  assert.deepEqual(page.files(), ["still-night.webp"], "the last painting stays");
  page.broken.clear();
  await page.tick(hanoi("2026-12-27T06:31"));
  assert.deepEqual(page.files(), ["still-twilight.webp"]);
});

test("with WebGL the painting of the hour is asked for before any picture of the room, and the running picture comes over it slowly", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T16:30"), webgl: true, held: new Set(["day/sun-room.webp"]) });
  assert.equal(page.asked[0], "still.webp");
  assert.deepEqual(page.files(), ["still.webp"], "the room is there while its pictures are on their way");
  assert.equal(page.rooms.length, 0);
  await page.release("day/sun-room.webp");
  assert.equal(page.group.className, "live-run over"); // the two canvases, faded as one over the painting
  assert.equal(page.intervals.size, 0, "the painting is left as it is under the picture");
  assert.deepEqual(page.stills(), ["still.webp"]);
});

test("a context lost at night brings the night painting, which stays", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T16:00"), webgl: true });
  assert.equal(page.rooms.length, 1);
  page.at = hanoi("2026-12-26T23:01");
  page.rooms[0].events.webglcontextlost();
  await page.settle();
  await page.after(1100);
  assert.deepEqual(page.files(), ["still-night.webp"]);
  assert.ok(page.classes.has("plain") && page.rooms[0].canvas.removed);
  // the context coming back does not bring the picture back: the still stays until the page is loaded again (ADR-0209 point 30)
  page.rooms[0].events.webglcontextrestored?.();
  await page.reduce(true);
  await page.reduce(false);
  await page.hide(true);
  await page.hide(false);
  assert.equal(page.rooms.length, 1);
});

test("reduced motion from the start: one painting and nothing else, no painter, no picture of the room, no data", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01"), webgl: true, calm: true });
  assert.deepEqual(page.asked, ["still-night.webp"]);
  assert.equal(page.imported, false);
  assert.equal(page.rooms.length, 0);
  await page.tick(hanoi("2026-12-27T06:30"));
  assert.deepEqual(page.asked, ["still-night.webp", "still-twilight.webp"], "it still follows the hour");
});

test("reduced motion switched on and off while the page is open: the picture gives way to the painting and comes back", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["still-day.webp"]) });
  await page.after(2000); // the running picture does not wait for the painting for ever
  await page.after(60);
  await page.reduce(true);
  assert.equal(page.rooms[0].canvas.removed, false, "the last picture stays, still, until the painting is there");
  const drawn = page.draws;
  await page.release("still-day.webp");
  await page.after(1100);
  assert.ok(page.rooms[0].canvas.removed && page.rooms[0].disposed);
  assert.deepEqual(page.files(), ["still-day.webp"]);
  assert.equal(page.draws, drawn, "nothing more is painted");
  await page.reduce(false);
  assert.equal(page.rooms.length, 2);
  assert.ok(page.draws > drawn);
  assert.equal(page.intervals.size, 0);
  assert.ok(!page.classes.has("plain"));
});

test("reduced motion switched on while the pictures of the room are loading: no painter is built", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]) });
  await page.reduce(true);
  await page.release("day/sun-room.webp");
  assert.equal(page.rooms.length, 0);
  assert.deepEqual(page.files(), ["still-day.webp"]);
});

test("a page opened in a hidden tab asks for nothing until it is seen", async (t) => {
  for (const webgl of [true, false]) {
    const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl, hidden: true });
    await page.after(10000);
    assert.deepEqual(page.asked, []);
    assert.equal(page.draws, 0);
    await page.hide(false);
    assert.ok(page.asked.length > 0);
    assert.equal(page.rooms.length, webgl ? 1 : 0);
  }
});

test("hidden while loading: nothing more is asked for, nothing is painted; seen again, it goes on", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]) });
  await page.hide(true);
  const asked = page.asked.length;
  await page.release("day/sun-room.webp");
  assert.equal(page.asked.length, asked);
  assert.equal(page.rooms.length, 0);
  assert.equal(page.draws, 0);
  await page.hide(false);
  assert.equal(page.rooms.length, 1);
  assert.ok(page.draws > 0);
});

test("a hidden tab fetches no painting of a new hour", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01") });
  await page.hide(true);
  await page.tick(hanoi("2026-12-27T06:30"));
  assert.deepEqual(page.asked, ["still-night.webp"]);
  await page.hide(false);
  assert.deepEqual(page.asked, ["still-night.webp", "still-twilight.webp"]);
});

test("latest wanted wins: a painting that comes late never covers a newer one", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01") }); // A, night
  page.held.add("still-twilight.webp");
  await page.tick(hanoi("2026-12-27T06:30")); // B, held
  await page.tick(hanoi("2026-12-27T10:00")); // C, comes first
  await page.release("still-twilight.webp");
  await page.after(1100);
  assert.deepEqual(page.files(), ["still-day.webp"]);
});

test("back to the painting on screen: it stays, and what was on its way is dropped", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-27T10:00") });
  const first = page.shown[0];
  page.held.add("still-nap.webp");
  await page.tick(hanoi("2026-12-27T13:00"));
  await page.tick(hanoi("2026-12-27T15:00"));
  await page.release("still-nap.webp");
  await page.after(1100);
  assert.equal(page.shown.length, 1);
  assert.equal(page.shown[0], first);
});

test("a request that never ends does not stop the painting being asked for again", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01"), held: new Set(["still-night.webp"]) });
  assert.equal(page.stills().length, 1);
  page.held.clear(); // the next request is answered; the first stays silent
  await page.tick(hanoi("2026-12-26T23:02"));
  assert.equal(page.stills().length, 2);
  assert.deepEqual(page.files(), ["still-night.webp"]);
});

test("a script that comes after the style's net leaves the net up until its own painting is there", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01"), late: 12_000, held: new Set(["still-night.webp"]) });
  assert.ok(!page.classes.has("run"));
  await page.release("still-night.webp");
  assert.ok(!page.classes.has("run"), "the painting is still fading in");
  await page.after(1100);
  assert.ok(page.classes.has("run"));
});

test("a page left for good takes the picture down and fetches no painting; one left but kept only pauses", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true });
  page.fire("pagehide", { persisted: true });
  await page.settle();
  assert.equal(page.rooms[0].disposed, false);
  page.fire("pageshow", { persisted: true });
  page.fire("pagehide", { persisted: false });
  await page.settle();
  assert.ok(page.rooms[0].disposed);
  assert.deepEqual(page.stills(), ["still-day.webp"], "only the one asked for on opening");
});

const held = () => { let done, fail; const promise = new Promise((ok, no) => ((done = ok), (fail = no))); return { promise, done, fail }; };

test("hidden while the painter's module is on its way: no picture is built or painted until the page is seen", async (t) => {
  const painter = held();
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, painter: painter.promise });
  await page.hide(true);
  const asked = page.asked.length;
  painter.done();
  await page.settle();
  assert.equal(page.asked.length, asked);
  assert.equal(page.rooms.length, 0);
  await page.hide(false);
  assert.equal(page.rooms.length, 1);
});

test("a picture of the room that fails while hidden: no painting is asked for until the page is seen", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]), broken: new Set(["day/sun-room.webp"]) });
  await page.hide(true);
  const asked = page.asked.length;
  await page.release("day/sun-room.webp");
  assert.equal(page.asked.length, asked);
  await page.hide(false);
  assert.deepEqual(page.files(), ["still-day.webp"]);
});

/** A try that waits for the weather, then `end`ed some way: no room is built and the weather is no longer watched. */
async function waiting(t, end) {
  const weather = held();
  weather.promise.catch(() => {});
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: weather.promise });
  assert.equal(page.rooms.length, 0);
  assert.deepEqual(page.stills(), [], "the painting waits a moment to hear of the weather");
  await end(page, weather);
  await page.settle();
  await page.after(1000);
  assert.equal(page.rooms.length, 0);
  assert.ok(page.weatherSignal.aborted, "the weather is no longer watched");
  return page;
}
test("waiting for the weather, the page is left for good: no painting is fetched", async (t) => {
  const page = await waiting(t, (p) => p.fire("pagehide", { persisted: false }));
  assert.deepEqual(page.stills(), []);
});
test("waiting for the weather, which is rejected: the painting stands in", async (t) => {
  const page = await waiting(t, (_p, weather) => weather.fail(new Error("no")));
  assert.deepEqual(page.files(), ["still-day.webp"]);
});
test("waiting for the weather, reduced motion is switched on: the painting stands in", async (t) => {
  const page = await waiting(t, (p) => p.reduce(true));
  assert.deepEqual(page.files(), ["still-day.webp"]);
});

test("a weather that is slow: the painting of a clear sky after a moment, and the cloudy one in its place if that is what is heard", async (t) => {
  const weather = held();
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: weather.promise, held: new Set(["day/sun-room.webp"]) });
  await page.after(1000);
  assert.deepEqual(page.files(), ["still-day.webp"]);
  page.claim({ sky: "rain", wind: false });
  await page.settle();
  await page.after(1100);
  assert.deepEqual(page.files(), ["still-cloudy-day.webp"]);
  weather.done();
  await page.release("day/sun-room.webp");
  assert.equal(page.rooms.length, 1);
});

test("rain heard of only after the picture runs comes over it gently; it does not open dry and jump to rain", async (t) => {
  const weather = held();
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: weather.promise });
  await page.after(1000); // waited long enough
  await page.after(60);
  assert.equal(page.rooms.length, 1);
  assert.equal(page.last.wet, 0);
  page.claim({ sky: "rain", wind: false });
  await page.settle();
  assert.ok(page.last.wet < 1, "not all at once");
});

test("cloud or rain heard of in time: sun is never shown", async (t) => {
  for (const sky of ["cloudy", "drizzle", "rain"]) {
    const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: Promise.resolve(), claimed: { sky, wind: false } });
    assert.deepEqual(page.stills(), ["still-cloudy-day.webp"], sky);
    assert.equal(page.rooms.length, 1);
  }
});

test("without WebGL or with reduced motion the weather is not asked", async (t) => {
  for (const how of [{ webgl: false }, { webgl: true, calm: true }]) {
    const page = await open(t, { at: hanoi("2026-12-26T10:00"), weather: Promise.resolve(), ...how });
    assert.equal(page.weatherSignal, undefined);
    assert.deepEqual(page.asked, ["still-day.webp"]);
  }
});

test("reduced motion takes over while its painting is slow: the picture stays, but nothing fits or paints it any more", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["still-day.webp"]) });
  await page.after(2000); // the running picture does not wait for the painting for ever
  await page.after(60);
  page.fire("resize");
  const before = page.fits;
  assert.ok(before > 0);
  await page.reduce(true);
  assert.equal(page.rooms[0].canvas.removed, false);
  page.fire("resize");
  assert.equal(page.fits, before);
  const src = readFileSync(new URL("../../site/live-light.js", import.meta.url), "utf8");
  assert.match(src, /unwatch\(\) \{ watching\?\.\(\); \}/);
  assert.match(src, /bin\.push\(stop\); watching = stop;/);
});

test("reduced motion off and on again while a picture of the room never comes: the pictures are asked for once", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]) });
  for (let i = 0; i < 3; i++) (await page.reduce(true), await page.reduce(false));
  const rooms = () => page.asked.filter((f) => f === "day/sun-room.webp" || f === "day/day.json");
  assert.deepEqual(rooms().sort(), ["day/day.json", "day/sun-room.webp"]);
  await page.release("day/sun-room.webp");
  assert.equal(page.rooms.length, 1, "the one batch serves the try that is under way");
  assert.ok(!page.classes.has("plain"));
});

test("pictures that did not come are asked for again by the next page load only", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, broken: new Set(["day/sun-room.webp"]) });
  assert.deepEqual(page.files(), ["still-day.webp"]);
  await page.reduce(true);
  await page.reduce(false);
  assert.equal(page.asked.filter((f) => f === "day/sun-room.webp").length, 2); // asked, once more, and no more
});

test("with the site's own weather watcher, a try that ends stops the question on its way; unanswered it is given up after two seconds", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: "real" });
  assert.equal(page.weatherSignal.aborted, false);
  await page.reduce(true);
  assert.equal(page.weatherSignal.aborted, true);
  await page.reduce(false);
  assert.equal(page.weatherSignal.aborted, false);
  await page.after(2000);
  assert.equal(page.weatherSignal.aborted, true);
  assert.equal(page.classes.has("plain"), false, "no news is the plain day, and the picture runs");
});

// Codex's review of phase 1 (codex-live-phase1-postdeploy-verdict-41): a painting that is only put on the page does not yet stand on it
// Codex's verdict on phase 1b: the net is let go only for a layer that covers, and comes back when that layer goes
for (const [boot, late] of [["an early script", 0], ["a late script", 12_000]]) {
  const night = hanoi("2026-12-26T23:01");
  test(`${boot}, no WebGL: a painting that fails or never answers leaves the net to the page`, async (t) => {
    for (const how of ["broken", "held"]) {
      const page = await open(t, { at: night, late, [how]: new Set(["still-night.webp"]) });
      await page.after(1100);
      assert.deepEqual(page.files(), [], how);
      assert.ok(!page.classes.has("run"), how);
    }
  });
  test(`${boot}: the context lost with no painting landed gives the net back`, async (t) => {
    for (const how of ["broken", "held"]) {
      const page = await open(t, { at: night, late, webgl: true, [how]: new Set(["still-night.webp"]) });
      await page.after(2000);
      await page.after(60);
      await page.after(2100);
      assert.ok(page.classes.has("run"), "the running picture covers: " + how);
      page.rooms[0].events.webglcontextlost();
      await page.settle();
      await page.after(1100);
      assert.ok(!page.classes.has("run"), how);
    }
  });
  test(`${boot}: the context lost over a painting that has landed keeps the net away`, async (t) => {
    const page = await open(t, { at: night, late, webgl: true });
    await page.after(2100);
    await page.after(1100);
    page.rooms[0].events.webglcontextlost();
    await page.settle();
    assert.ok(page.classes.has("run"));
  });
}

test("without AbortSignal.timeout a data file that never answers is still given up", async (t) => {
  const { timeout } = AbortSignal;
  AbortSignal.timeout = undefined;
  t.after(() => (AbortSignal.timeout = timeout));
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["curves.json"]) });
  assert.ok(page.dataSignals.length && page.dataSignals.every(Boolean), "every data read has a signal");
  await page.after(20_000);
  assert.equal(page.dataSignals.some((s) => s.aborted), true);
  assert.equal(page.rooms.length, 0);
});

test("a late script: the running picture waits until the painting has faded in, and the style's net stays until the picture covers it", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, late: 12_000, manual: true, held: new Set(["day/sun-room.webp"]) });
  await page.release("day/sun-room.webp"); // during the painting's fade
  assert.deepEqual(page.files(), ["still-day.webp"]);
  assert.equal(page.rooms.length, 0);
  assert.equal(page.classes.has("run"), false);
  await page.after(450);
  await page.after(60);
  assert.equal(page.rooms.length, 1);
  assert.equal(page.classes.has("run"), false, "the net stays while the picture fades in");
  await page.after(2100);
  assert.equal(page.classes.has("run"), true);
});

test("a painting that does not come holds the running picture back two seconds, and the net stays until the picture covers it", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, late: 12_000, manual: true, held: new Set(["still-day.webp"]) });
  assert.equal(page.rooms.length, 0);
  await page.after(2000);
  await page.after(60);
  assert.equal(page.rooms.length, 1);
  assert.equal(page.classes.has("run"), false);
  await page.after(2100);
  assert.equal(page.classes.has("run"), true);
});

test("a picture of the room that never answers: given up after twenty seconds, asked once more, then the painting stands", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]) });
  const times = () => page.asked.filter((f) => f === "day/sun-room.webp").length;
  await page.after(20_000);
  assert.equal(times(), 2);
  await page.after(20_000);
  assert.equal(times(), 2);
  assert.equal(page.rooms.length, 0);
  assert.equal(page.classes.has("plain"), true);
  assert.deepEqual(page.files(), ["still-day.webp"]);
});

test("a picture of the room lost after reduced motion was switched on is not asked for again", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, held: new Set(["day/sun-room.webp"]), broken: new Set(["day/sun-room.webp"]) });
  await page.reduce(true);
  await page.release("day/sun-room.webp");
  assert.equal(page.asked.filter((f) => f === "day/sun-room.webp").length, 1);
});

test("the weather the page's head has already asked for is read, not asked again", async (t) => {
  globalThis.liveSky = Promise.resolve({ sky: "rain", wind: false, t: Math.floor(hanoi("2026-12-26T10:00") / 1000) });
  t.after(() => delete globalThis.liveSky);
  const page = await open(t, { at: hanoi("2026-12-26T10:00"), webgl: true, weather: "real" });
  assert.equal(page.weatherSignal, undefined, "no second request");
  assert.deepEqual(page.files(), ["still-cloudy-day.webp"]);
});

// Phase 2 (ADR-0214): what the page hands to the painter beside what it did before
/** Pictures ten seconds apart, each hearing the same record: the values move a step with each. */
const hear = async (page, record, times = 15) => {
  for (let i = 0; i < times; i++) {
    page.at += 10_000;
    page.perf += 10_000;
    page.claim(record);
  }
  await page.settle();
};
const raining = (rain, more = {}) => ({ sky: rain > 1 ? "rain" : "drizzle", wind: false, rain, ...more });
const opened = async (t, claimed) => {
  const page = await open(t, { at: hanoi("2027-01-13T19:20"), webgl: true, weather: Promise.resolve(), claimed });
  await page.after(2100);
  return page;
};

test("the painter gets the true moon of the moment, with a record or with none", async (t) => {
  const page = await opened(t, null);
  await hear(page, null, 1);
  assert.deepEqual(page.last.more.moon, moonSky(page.at));
  assert.equal(page.last.more.much, 0);
  assert.equal(page.last.more.glass, 0);
  assert.equal(page.last.more.fog, 0);
  assert.equal(page.last.more.cloud, 0);
  assert.equal(page.last.more.speed, 4);
});

test("each step of rain has its strength and its water on the pane; drizzle falls as streaks too", async (t) => {
  for (const [rain, much, glass] of [[1, 0.12, 0.36], [2, 0.5, 0.7], [3, 1, 1]]) {
    const page = await opened(t, raining(rain));
    await hear(page, raining(rain));
    assert.equal(page.last.wet, 1);
    assert.equal(page.last.streaks, 1);
    assert.ok(Math.abs(page.last.more.much - much) < 1e-9, `rain ${rain}: ${page.last.more.much}`);
    assert.ok(Math.abs(page.last.more.glass - glass) < 0.011, `rain ${rain}: glass ${page.last.more.glass}`);
    const w = 0.03 + 0.11 * much;
    assert.ok(page.last.more.wind >= w * 0.25 - 1e-9 && page.last.more.wind <= w * 1.75 + 1e-9, `rain ${rain}: wind ${page.last.more.wind}`);
  }
});

test("a record of before rains as it can: drizzle light, rain middling", async (t) => {
  for (const [sky, much] of [["drizzle", 0.12], ["rain", 0.5]]) {
    const page = await opened(t, { sky, wind: false });
    await hear(page, { sky, wind: false });
    assert.equal(page.last.streaks, 1);
    assert.ok(Math.abs(page.last.more.much - much) < 1e-9, sky);
  }
});

test("fog, cloud and wind speed reach the painter", async (t) => {
  const record = { sky: "cloudy", wind: false, fog: true, cloud: 80, speed: 6, rain: 0 };
  const page = await opened(t, record);
  await hear(page, record);
  for (const [key, value] of [["fog", 0.7], ["cloud", 80], ["speed", 6]]) assert.ok(Math.abs(page.last.more[key] - value) < 1e-9, `${key} ${page.last.more[key]}`);
});

test("after a rain the page saw end, the water dries to nothing in twenty minutes; a page opened later is dry", async (t) => {
  const page = await opened(t, raining(3));
  await hear(page, raining(3));
  const dry = { sky: "clear", wind: false, rain: 0 };
  await hear(page, dry, 1);
  assert.ok(page.last.more.glass > 0.9, `just after: ${page.last.more.glass}`);
  await hear(page, dry, 23); // four minutes after
  assert.ok(Math.abs(page.last.more.glass - 0.25) < 0.021, `four minutes: ${page.last.more.glass}`);
  assert.equal(page.last.wet, 0);
  await hear(page, dry, 100);
  assert.equal(page.last.more.glass, 0);
  const later = await opened(t, dry);
  await hear(later, dry);
  assert.equal(later.last.more.glass, 0);
});

test("the painter does not paint on a resize while the page is hidden", () => {
  const src = readFileSync(new URL("../../site/live-light.js", import.meta.url), "utf8");
  assert.match(src, /const again = \(\) => \{ if \(over \|\| gone\(\) \|\| document\.hidden\) return;/);
  assert.match(src, /document\.addEventListener\("visibilitychange", again\)/);
  assert.match(src, /document\.removeEventListener\("visibilitychange", again\)/);
});

test("with reduced motion the style's net does not fade", () => {
  const css = readFileSync(new URL("../../site/style.css", import.meta.url), "utf8");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.live-scene:not\(\.run\) \.live-stage::before \{ animation-duration: 0s; \} \}/);
});

test("without script the page has one painting; with script the browser does not fetch it", () => {
  const pages = readFileSync(new URL("pages.mjs", import.meta.url), "utf8");
  const stage = pages.match(/<div class="live-stage">\s*([\s\S]*?)\s*<\/div>/)[1];
  assert.match(stage, /^<noscript><img data-layer="room" src="\/assets\/live\/still-day\.webp" alt="" width="1672" height="941"><\/noscript>$/);
});
