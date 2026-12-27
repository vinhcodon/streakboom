// The small script in the head of the Live page, as the build writes it: the weather it asks for has a limit of its own, also in a browser that
// has no AbortSignal.timeout.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../build-site.mjs";

test("every early read has its own limit, without AbortSignal.timeout: the weather two seconds, the room's data twenty", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sb-le-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { pages } = build({ out: join(dir, "_site") });
  const script = pages.find((p) => p.path === "/live/").html.match(/<script id="live-early">([\s\S]*?)<\/script>/)[1];
  assert.ok(!script.includes("AbortSignal.timeout"));
  const timers = [], asked = [];
  const element = () => ({ getContext: () => ({}) });
  const scope = {
    document: { hidden: false, createElement: element, head: { append() {} } },
    matchMedia: () => ({ matches: false }),
    Image: class {},
    setTimeout: (run, ms) => timers.push({ run, ms }),
    fetch: (path, options) => (asked.push({ path, options }), new Promise(() => {})),
    AbortSignal: {},
  };
  const global = {};
  new Function(...Object.keys(scope), "globalThis", script)(...Object.values(scope), global);
  const weather = asked.find((a) => a.path === "/weather.json");
  assert.ok(weather.options.signal && !weather.options.signal.aborted);
  timers.find((t) => t.ms === 2000).run();
  assert.equal(weather.options.signal.aborted, true);
  const data = asked.filter((a) => a.path.startsWith("/assets/live/"));
  assert.equal(data.length, 2);
  assert.ok(data.every((a) => a.options.signal && !a.options.signal.aborted));
  for (const timer of timers.filter((x) => x.ms === 20_000)) timer.run();
  assert.ok(data.every((a) => a.options.signal.aborted));
});
