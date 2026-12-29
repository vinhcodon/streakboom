// PS-9: the privacy checks of the screen picture, on the page's side. The picture (a grey grid 192 cells wide and at most 216 tall) is read for
// empty cells and dropped; these tests read the sources so that a later change that saves, logs or sends it fails here. They are checks of
// the code, not a proof of what a person's machine does (that stays in docs/plans/verification-debt.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SETTINGS, defaultData, parse } from "./state.ts";
import { pictureInUse } from "./picture.ts";

const src = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8").replace(/\r\n/g, "\n"); // a checkout on Windows ends its lines with CRLF

test("the pure modules of the picture and of the clear-place rule touch no storage, network or log", () => {
  for (const file of ["./picture.ts", "./settle.ts"]) {
    const t = src(file).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const bad of ["fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "localStorage", "sessionStorage", "indexedDB", "console.", "invoke(", "@tauri-apps", "writeFile", "emitTo"]) {
      assert.ok(!t.includes(bad), `${file} must not use ${bad}`);
    }
  }
});

test("every note into the loop and perch traces is made of fixed words and numbers, never the picture or a name", () => {
  const page = src("../routes/+page.svelte");
  const calls = [...page.matchAll(/\b(?:lp|pt|lt|ct)\(`([^`]*)`\)/g)].map((m) => m[1]);
  assert.ok(calls.length > 20, "the trace calls were found");
  for (const t of calls) {
    for (const m of t.matchAll(/\$\{([^}]*)\}/g)) {
      const e = m[1];
      const bare = e.replace(/data\.(ai\.chat|settings\.\w+)/g, "0").replace(/shortEnoughForSkill\(text\)/g, "0").replace(/boxCoverage\([^)]*\)/g, "0"); // a number or a yes/no computed from the picture or from the length of a command is allowed, the picture and the words themselves are not
      assert.ok(!/\b(grid|seen|spots|data|text|title|name|label|words?|reply|prompt|history)\b/.test(bare), `a trace line uses ${e} in: ${t}`);
    }
  }
  // the two invoke calls that write the loop and chat traces pass only a step string
  assert.ok(/invoke\("loop_trace", \{ step:/.test(page) && /invoke\("chat_trace", \{ step:/.test(page));
});

test("the chat trace has the gate, a number of characters and a count of the day, and not the words", () => {
  const page = src("../routes/+page.svelte");
  const line = page.match(/invoke\("chat_trace", \{ step: `([^`]*)`/)![1];
  assert.equal(line.replace(/\$\{[^}]*\}/g, "N"), "chat gate=N chars=N day=N");
  assert.ok(line.includes("text.length"), "it counts the characters");
  assert.ok(!/\$\{text\}/.test(line), "it never holds the text");
});

test("the screen picture switch is off by default, kept only when it is exactly true, and the file stays readable by an older build", () => {
  assert.equal(DEFAULT_SETTINGS.screenPicture, false);
  assert.equal(defaultData(0).settings.screenPicture, false);
  const old = JSON.stringify({ settings: { lang: "vi", gentle: true } }); // a file written before the switch existed
  assert.equal(parse(old, 0).settings.screenPicture, false);
  for (const v of ['"yes"', "1", "null", "false"]) {
    assert.equal(parse(`{"settings":{"screenPicture":${v}}}`, 0).settings.screenPicture, false, `not true: ${v}`);
  }
  assert.equal(parse('{"settings":{"screenPicture":true}}', 0).settings.screenPicture, true);
});

test("the page asks for the picture only when a switch is on", () => {
  const page = src("../routes/+page.svelte");
  const fn = page.slice(page.indexOf("async function readScene()"), page.indexOf("/** Walk or hop to the place the chooser gave."));
  assert.ok(fn.includes('invoke<PictureGrid | null>("screen_grid")'));
  // the readers of the picture are called only behind pictureOn
  assert.ok(/async function settleNow[\s\S]{0,400}readScene\(\)/.test(page));
  assert.ok(page.includes("if (!pictureOn || settleOff || flying) return false;"), "clearAside and clearOutOfLane check the switch");
  assert.ok(page.includes("pictureOn = pictureInUse(pictureBuild, user, pictureTray);"), "the switch is the person's choice or the tray, in a build that has the picture");
});

test("in a Stable build the clear-place rules are off and get no grid, whatever is saved (ADR-0207)", () => {
  for (const user of [false, true]) for (const tray of [false, true]) {
    assert.equal(pictureInUse(false, user, tray), false, `Stable user=${user} tray=${tray}`);
    assert.equal(pictureInUse(true, user, tray), user || tray, `Preview user=${user} tray=${tray}`);
  }
  const page = src("../routes/+page.svelte");
  assert.ok(page.includes("let pictureBuild = false;"), "no until Rust answers");
  assert.ok(page.includes('invoke<boolean>("picture_available").then((v) => { pictureBuild = v === true; syncPicture(); })'), "Rust says it, and the saved choice is read again then");
  assert.equal([...page.matchAll(/pictureBuild = /g)].length, 2, "nothing else sets it");
  assert.equal([...page.matchAll(/pictureOn = /g)].length, 2, "the start and syncPicture only");
  // every place that asks for a grid is behind pictureOn: the overlay's timer, and readScene, whose callers all check it
  assert.equal([...page.matchAll(/"screen_grid"/g)].length, 2);
  assert.ok(/if \(pictureOn\) \{\s*const grid = await invoke<[^\n]*>\("screen_grid"\)/.test(page), "the overlay's timer");
  assert.equal([...page.matchAll(/await readScene\(\)/g)].length, 3, "settleNow, clearOutOfLane and clearAside");
  assert.equal([...page.matchAll(/if \(!pictureOn \|\| settleOff \|\| flying\) return false;/g)].length, 2, "clearOutOfLane and clearAside");
  const settles = page.split("\n").map((l, i, a) => [l, a[i - 1], a[i - 2]].join("\n")).filter((l) => /void settleNow\(/.test(l.split("\n")[0]));
  assert.equal(settles.length, 2);
  for (const l of settles) assert.ok(/if \(pictureOn && /.test(l), `settleNow is called behind the switch: ${l}`);
});

test("Settings shows the switch and its note only when Rust says the build has the picture (ADR-0207)", () => {
  const settings = src("../routes/settings/+page.svelte");
  assert.ok(settings.includes("let pictureOffered = $state(false);"), "hidden until Rust answers");
  assert.ok(settings.includes('invoke<boolean>("picture_available").then((v) => (pictureOffered = v === true)).catch(() => {})'));
  assert.equal([...settings.matchAll(/pictureOffered = /g)].length, 2, "nothing else sets it");
  const [script, markup] = [settings.slice(0, settings.indexOf("</script>")), settings.slice(settings.indexOf("</script>"))];
  // hidden as well on a Mac whose system has no picture ("old", ADR-0196)
  const block = markup.match(/\{#if pictureOffered && pictureAccess !== "old"\}([\s\S]*?)\{\/if\}/)?.[1] ?? "";
  for (const part of ["s?.screenPicture", "setPicture(", "ui.screenPictureLabel", "ui.screenPictureNote"]) {
    assert.ok(block.includes(part), `${part} is inside the block`);
    assert.equal(markup.split(part).length, 2, `${part} is nowhere else on the page`);
  }
  // the choice is written by the switch, and by the effect that sees a Mac permission withdrawn, which does nothing in a build without the picture
  assert.ok(!markup.includes('patch("screenPicture"'));
  const rest = script.replace(/async function setPicture\([\s\S]*?\n  \}\n/, "").replace(/\$effect\(\(\) => \{\n    if \(!pictureOffered\) return;[\s\S]*?\n  \}\);\n/, "");
  assert.ok(!rest.includes('patch("screenPicture"'), "nothing else writes it");
  // ADR-0196: the permission is asked for in one place, the switch being turned on; opening Settings only reads it
  const set = script.match(/async function setPicture\([\s\S]*?\n  \}\n/)?.[0] ?? "";
  assert.equal([...script.matchAll(/"picture_access"/g)].length, 2);
  assert.equal([...script.matchAll(/ask: true/g)].length, 1);
  assert.ok(set.includes('invoke<string>("picture_access", { ask: true })') && set.indexOf("if (!box.checked)") < set.indexOf("ask: true"), "asked only when it is turned on");
  assert.ok(script.includes('invoke<string>("picture_access", { ask: false })'));
  // turned on only with the permission; the effect only ever turns it off
  assert.deepEqual([...set.matchAll(/patch\("screenPicture", ([^)]*)\)/g)].map((m) => m[1]), ["false", 'pictureAccess === "yes"']);
  const effect = script.match(/\$effect\(\(\) => \{\n    if \(!pictureOffered\) return;[\s\S]*?\n  \}\);\n/)?.[0] ?? "";
  assert.deepEqual([...effect.matchAll(/patch\("screenPicture", ([^)]*)\)/g)].map((m) => m[1]), ["false"]);
});

test("the choice made in a Preview stays in pet.json when a Stable build reads and writes it (ADR-0207)", () => {
  const kept = parse(JSON.stringify(parse('{"settings":{"screenPicture":true}}', 0)), 0);
  assert.equal(kept.settings.screenPicture, true);
  assert.ok(!/screenPicture\s*[:=]\s*false/.test(src("../routes/+page.svelte")), "the page never clears it");
});

test("the fine sampler of the pointer (ADR-0135) is a test build only, keeps its ring in memory and writes only fixed numbers", () => {
  const pure = src("../../src-tauri/src/fastpass.rs").replace(/\/\/.*$/gm, "");
  for (const bad of ["std::fs", "File::", "write(", "println!", "eprintln!", "emit(", "reqwest", "TcpStream", "serde_json", "invoke"]) {
    assert.ok(!pure.includes(bad), `fastpass.rs must not use ${bad}`);
  }
  const lib = src("../../src-tauri/src/lib.rs");
  const fn = lib.slice(lib.indexOf("fn spawn_fast_pass"), lib.indexOf("// ---------------------------------------------------------------------- tray"));
  assert.ok(fn.includes("if !overlay_allowed()"), "the sampler starts only in a test build");
  // ADR-0136: the page is told of one thing only, a flick, with its way and its power: no position, no speed, no time
  const emits = [...fn.matchAll(/\.emit\(([\s\S]*?)\);/g)].map((m) => m[1].replace(/\s+/g, " "));
  assert.equal(emits.length, 1, "one event");
  assert.ok(/^"percept", serde_json::json!\(\{ "kind": "flick", "way": way, "power": f\.power \}\)$/.test(emits[0]), `the event is a flick with a way and a power only: ${emits[0]}`);
  const writes = [...fn.matchAll(/append_trace\(([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(writes.length >= 2 && writes.every((w) => w.includes('"loop-trace.log"') && (w.includes("&line") || w.includes('&format!("flick_fired way={way} power={} vpeak={} vend={}"'))), "the only things written are the line of numbers and the flick line of fixed words and numbers");
});
