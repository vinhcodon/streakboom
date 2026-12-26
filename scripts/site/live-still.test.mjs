// The still painting of the Live page (site/live.js as it is): where nothing can move it is that of the hour in Hanoi, it follows the hour, and it
// is never started over (ADR-0209). The browser is a stand-in; C5's pictures are told apart by giving each light its own name in the copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { lightAt, sunTimes } from "../../site/live-day.js";

const hanoi = (text) => Date.parse(text + "+07:00");

test("the light of a moment follows that date's sunrise and sunset, in December and in June", () => {
  for (const date of ["2026-12-21", "2027-06-21"]) {
    const { rise, set } = sunTimes(hanoi(date + "T12:00"));
    const at = (minute) => lightAt(hanoi(date + "T00:00") + minute * 60_000);
    assert.equal(at(0), "night", date);
    assert.equal(at(rise - 21), "night", date);
    assert.equal(at(rise - 19), "low", date);
    assert.equal(at(rise), "low", date);
    assert.equal(at(rise + 61), "day", date);
    assert.equal(at((rise + set) / 2), "day", date);
    assert.equal(at(set - 121), "day", date);
    assert.equal(at(set - 119), "low", date);
    assert.equal(at(set), "low", date);
    assert.equal(at(set + 41), "night", date);
  }
  assert.ok(sunTimes(hanoi("2027-06-21T12:00")).rise < sunTimes(hanoi("2026-12-21T12:00")).rise - 30, "the two days differ");
});

let copies = 0;
/** site/live.js in a browser that does what the test says: `webgl` there or not, `broken` pictures that do not come, a clock it moves. */
async function open(t, { at, webgl = false, broken = new Set() }) {
  const dir = mkdtempSync(join(tmpdir(), "live-still-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ["live-day.js", "live-air.js"]) copyFileSync(fileURLToPath(new URL("../../site/" + f, import.meta.url)), join(dir, f));
  const source = readFileSync(new URL("../../site/live.js", import.meta.url), "utf8");
  const named = source.replace(/const STILLS = \{[^}]*\};/, 'const STILLS = { night: "night.webp", low: "low.webp", day: "day.webp" };');
  assert.notEqual(named, source, "the table of pictures is where the test expects it");
  writeFileSync(join(dir, "live.js"), named);
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  writeFileSync(join(dir, "live-light.js"), "export const Room = () => globalThis.__still.room;\n");

  const page = { at, shown: [], asked: [], timers: [], intervals: new Set(), listeners: {}, lost: () => {}, broken };
  const quiet = () => {};
  const classes = new Set();
  const context = { getExtension: () => null, drawImage: quiet, getImageData: () => ({ data: [0, 0, 0, 0] }), isContextLost: () => false };
  const element = () => ({ style: {}, dataset: {}, classList: { add: (c) => classes.add(c), toggle: quiet }, setAttribute: quiet, addEventListener: quiet, append: quiet, remove: quiet, getContext: () => (webgl ? context : null) });
  const take = (im) => ((im.isConnected = false), (page.shown = page.shown.filter((x) => x !== im)));
  const put = (im, i) => (take(im), (im.isConnected = true), page.shown.splice(i, 0, im));
  class Picture {
    dataset = {};
    set src(path) {
      this.file = path.split("/assets/live/")[1];
      page.asked.push(this.file);
      queueMicrotask(() => (page.broken.has(this.file) ? this.onerror?.() : this.onload?.()));
    }
    after(next) { put(next, page.shown.indexOf(this) + 1); }
    remove() { take(this); }
  }
  const stage = { ...element(), prepend: (im) => put(im, 0), querySelector: () => null };
  const scene = { ...element(), clientWidth: 1200, clientHeight: 600, querySelector: () => stage };
  globalThis.__still = { room: { els: [], canvas: { addEventListener: (_name, on) => (page.lost = on), getContext: () => context }, fit: quiet, snapshot: element, dispose: quiet, draw: quiet } };
  Object.assign(globalThis, {
    document: { getElementById: () => scene, createElement: element, addEventListener: (name, on) => (page.listeners[name] = on), hidden: false },
    matchMedia: () => ({ matches: false, addEventListener: quiet }),
    addEventListener: quiet,
    Image: Picture,
    fetch: async () => ({ json: async () => ({}) }),
    setTimeout: (run, ms = 0) => page.timers.push({ run, ms }),
    clearTimeout: (id) => id && (page.timers[id - 1] = null),
    setInterval: (run) => (page.intervals.add(run), run),
    clearInterval: (run) => page.intervals.delete(run),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: quiet,
  });
  Date.now = () => page.at;
  if (!globalThis.performance?.now) globalThis.performance = { now: () => 0 };
  page.settle = async () => { for (let i = 0; i < 50; i++) await new Promise((ok) => setImmediate(ok)); };
  /** The hour is looked at again, and the fades finish. */
  page.tick = async (to) => {
    page.at = to;
    for (const run of page.intervals) run();
    await page.settle();
    for (const [i, e] of page.timers.entries()) if (e?.ms === 1100) (page.timers[i] = null), e.run();
  };
  page.files = () => page.shown.map((im) => im.file);
  page.classes = classes;
  page.scene = scene;
  await import(pathToFileURL(join(dir, "live.js")).href + "?" + ++copies);
  await page.settle();
  return page;
}

test("without WebGL only the painting of the hour is fetched, and it follows the hour without being started over", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01") });
  assert.deepEqual(page.asked, ["night.webp"]);
  assert.deepEqual(page.files(), ["night.webp"]);
  assert.equal(page.scene.style.background, "#0d213c");
  const first = page.shown[0];
  await page.tick(hanoi("2026-12-26T23:30"));
  assert.equal(page.shown[0], first, "the same hour of light: the same element");
  await page.tick(hanoi("2026-12-27T06:30"));
  await page.tick(hanoi("2026-12-27T10:00"));
  assert.deepEqual(page.files(), ["day.webp"], "the last one is taken away");
  assert.deepEqual(page.asked, ["night.webp", "low.webp", "day.webp"]);
});

test("back from a hidden tab, the painting is that of the new hour", async (t) => {
  const page = await open(t, { at: hanoi("2027-06-21T16:00") });
  assert.deepEqual(page.files(), ["day.webp"]);
  page.at = hanoi("2027-06-21T21:00");
  page.listeners.visibilitychange();
  await page.settle();
  assert.equal(page.files().at(-1), "night.webp");
});

test("a painting that does not come leaves what is there and is asked for again", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T23:01"), broken: new Set(["night.webp"]) });
  assert.deepEqual(page.files(), [], "the wall's blue");
  assert.equal(page.scene.style.background, "#0d213c");
  page.broken.clear();
  await page.tick(hanoi("2026-12-26T23:02"));
  assert.deepEqual(page.files(), ["night.webp"]);
  page.broken.add("low.webp");
  await page.tick(hanoi("2026-12-27T06:30"));
  assert.deepEqual(page.files(), ["night.webp"], "the last painting stays");
  page.broken.clear();
  await page.tick(hanoi("2026-12-27T06:31"));
  assert.deepEqual(page.files(), ["low.webp"]);
});

test("with WebGL no painting is fetched, and a context lost at night brings the night painting", async (t) => {
  const page = await open(t, { at: hanoi("2026-12-26T16:00"), webgl: true });
  for (let i = 0; i < 2000 && !page.timers.some((e) => e === null); i++) await new Promise((ok) => setImmediate(ok));
  await page.settle();
  assert.ok(!page.asked.includes("low.webp") && !page.classes.has("plain"), "no still painting while the picture runs");
  assert.equal(page.intervals.size, 0);
  page.at = hanoi("2026-12-26T23:01");
  page.lost();
  await page.settle();
  assert.equal(page.files().at(-1), "night.webp");
  assert.ok(page.classes.has("plain"));
});

test("without script the page has one painting; with script the browser does not fetch it", () => {
  const pages = readFileSync(new URL("pages.mjs", import.meta.url), "utf8");
  const stage = pages.match(/<div class="live-stage">\s*([\s\S]*?)\s*<\/div>/)[1];
  assert.match(stage, /^<noscript><img data-layer="room" src="\/assets\/live\/still\.webp" alt="" width="1672" height="941"><\/noscript>$/);
});
