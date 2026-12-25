// Run with: node --test src/lib/press.test.ts
// T3b1 (issue 28; ADR-0166 rows 26, 27, ADR-0167 decision 4, rows 26, 28a, 28b): the page's part of a press with the group chat, run on the page's own code
// (extracted from +page.svelte and run with its calls stubbed), not on a mirror. Where a press goes is decided natively and tested in press.rs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { boxAmbientNow, soloInputAct } from "./press.ts";

const PAGE = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
function slice(from: string, to: string): string {
  const a = PAGE.indexOf(from);
  const b = PAGE.indexOf(to, a + from.length);
  assert.ok(a > 0 && b > a, `found ${from.slice(0, 50)}`);
  return PAGE.slice(a, b + to.length);
}

test("solo input: Quiet does nothing; a double click closes an open panel or opens the input; the shortcut wakes, refocuses an open chat, never hides", () => {
  for (const press of ["double click", "shortcut", "second-start"]) for (const dozing of [false, true]) for (const panel of [null, "chat", "ask"]) {
    assert.deepEqual(soloInputAct(press, { quiet: true, dozing, panel }), []);
  }
  assert.deepEqual(soloInputAct("double click", { quiet: false, dozing: false, panel: null }), ["open"]);
  assert.deepEqual(soloInputAct("double click", { quiet: false, dozing: true, panel: "chat" }), ["close"]);
  assert.deepEqual(soloInputAct("shortcut", { quiet: false, dozing: false, panel: null }), ["open"]);
  assert.deepEqual(soloInputAct("shortcut", { quiet: false, dozing: true, panel: null }), ["wake", "open"]);
  assert.deepEqual(soloInputAct("shortcut", { quiet: false, dozing: false, panel: "chat" }), ["keyboard"]);
  assert.deepEqual(soloInputAct("shortcut", { quiet: false, dozing: true, panel: "ask" }), ["wake", "close", "open"]);
  // the shortcut never closes the chat it is meant to open (ADR-0159 point 3), and nothing but a double click closes one
  for (const dozing of [false, true]) for (const panel of [null, "chat", "ask", "tour"]) {
    const a = soloInputAct("shortcut", { quiet: false, dozing, panel });
    assert.ok(!(panel === "chat" && a.includes("close")));
    assert.equal(a.filter((x) => x === "open" || x === "keyboard").length, 1, "one effect on the input per press");
  }
});

test("the box's ambient log: always in the older duo modes; with the group chat only in a visit or an entry (no box in solo)", () => {
  for (const out of [false, true]) for (const ent of [false, true]) {
    assert.equal(boxAmbientNow("walk", out, ent), true);
    assert.equal(boxAmbientNow("portrait", out, ent), true);
    assert.equal(boxAmbientNow("chat", out, ent), out || ent);
  }
});

// ---------------------------------------------------------------- the page's own code

function dblClickRun(s: { duoOn: boolean; pawsMode: string; pending: boolean; panel: string | null; quiet?: boolean }) {
  const calls: string[] = [];
  const src = stripTypeScriptTypes(slice("  function onDblClick() {", "\n  }"));
  const env = {
    clickTimer: 0, quiet: s.quiet ?? false, suppressClick: false, duoOn: s.duoOn, pawsMode: s.pawsMode, panel: s.panel, kept: null as string | null,
    deferred: { keep: (p: string, g: number) => { env.kept = `${p}@${g}`; } },
    entries: { pending: () => s.pending, current: () => (s.pending ? 7 : 0) },
    invoke: (cmd: string, args?: Record<string, unknown>) => { calls.push(`${cmd} ${JSON.stringify(args ?? {})}`); return Promise.resolve(); },
    closePanel: () => calls.push("closePanel"), soloOpen: () => calls.push("soloOpen"), clearTimeout: () => {},
  };
  const run = new Function("env", `with (env) { ${src}; onDblClick(); }`);
  run(env);
  return { calls, deferred: env.kept };
}

test("the page's double click: with the group chat it asks the native routing (no box, no old input decided here); during an entry it waits; the older duo modes and the experiment off are unchanged", () => {
  assert.deepEqual(dblClickRun({ duoOn: true, pawsMode: "chat", pending: false, panel: null }).calls, ['duo_press {"press":"double click"}']);
  const d = dblClickRun({ duoOn: true, pawsMode: "chat", pending: true, panel: null });
  assert.equal(d.deferred, "double click@7"); // kept for the entry in progress (R1 of #28)
  assert.ok(!d.calls.some((c) => c.startsWith("duo_press") || c.startsWith("duo_open_box")));
  assert.deepEqual(dblClickRun({ duoOn: true, pawsMode: "walk", pending: false, panel: null }).calls, ['duo_open_box {"pet":"peak"}']);
  assert.deepEqual(dblClickRun({ duoOn: false, pawsMode: "walk", pending: false, panel: null }).calls, ["soloOpen"]);
  assert.deepEqual(dblClickRun({ duoOn: false, pawsMode: "walk", pending: false, panel: "chat" }).calls, ["closePanel"]);
  assert.deepEqual(dblClickRun({ duoOn: true, pawsMode: "chat", pending: false, panel: null, quiet: true }).calls, []);
});

function soloInputRun(press: string, s: { quiet: boolean; pose: string; panel: string | null }) {
  const calls: string[] = [];
  const src = stripTypeScriptTypes(slice("  function soloInput(press: string) {", "\n  }"));
  const env = {
    soloInputAct, quiet: s.quiet, pose: s.pose, panel: s.panel, isDozing: (p: string) => p === "sleep" || p === "doze",
    invoke: (cmd: string) => { if (cmd !== "duo_log") calls.push(cmd); return Promise.resolve(); },
    enter: (p: string) => calls.push(`enter ${p}`), closePanel: () => calls.push("closePanel"), soloOpen: () => calls.push("soloOpen"),
  };
  new Function("env", "press", `with (env) { ${src}; soloInput(press); }`)(env, press);
  return calls;
}

test("the page's soloInput does the decided acts in order: wake, then close or keyboard, then open", () => {
  assert.deepEqual(soloInputRun("shortcut", { quiet: false, pose: "sleep", panel: null }), ["enter idle", "soloOpen"]);
  assert.deepEqual(soloInputRun("shortcut", { quiet: false, pose: "idle", panel: "chat" }), ["bubble_keyboard"]);
  assert.deepEqual(soloInputRun("shortcut", { quiet: false, pose: "idle", panel: "ask" }), ["closePanel", "soloOpen"]);
  assert.deepEqual(soloInputRun("double click", { quiet: false, pose: "idle", panel: null }), ["soloOpen"]);
  assert.deepEqual(soloInputRun("shortcut", { quiet: true, pose: "sleep", panel: null }), []);
});

test("a press kept during an entry is routed after the outcome with the group chat (settled, so not deferred again); the older modes keep T2a's path", () => {
  const src = slice("      doDeferred: (press) => {", "\n      },");
  const body = stripTypeScriptTypes(`const h = {\n${src}\n};`);
  for (const mode of ["chat", "walk"]) for (const press of ["double click", "shortcut", "second-start"]) {
    const calls: string[] = [];
    const env = { pawsMode: mode, invoke: (cmd: string, args?: Record<string, unknown>) => { calls.push(`${cmd} ${JSON.stringify(args ?? {})}`); return Promise.resolve(); } };
    new Function("env", "press", `with (env) { ${body}; h.doDeferred(press); }`)(env, press);
    if (mode === "chat") assert.deepEqual(calls, [`duo_press ${JSON.stringify({ press, settled: true })}`]);
    else assert.deepEqual(calls, [...(press === "second-start" ? ["duo_second_start_resume {}"] : []), "duo_focus_box {}"]);
  }
  // the deferred-open event that arrives after the entry settled is routed the same way
  assert.ok(slice('      cleanups.push(await win.listen<string>("duo-open-deferred"', "})));").includes('press: (press) => void invoke("duo_press", { press, settled: true })'));
  assert.ok(PAGE.includes('win.listen<string>("duo-solo-input", (e) => soloInput(e.payload))'));
  assert.ok(PAGE.includes("boxAmbientNow(pawsMode, pawsOutNow || boxStays, entries.busy())"));
});
