// The build of the Paws real-model trial (docs/plans/paws-real-model-trial.md, V-261) and every other build. The page's part of the guard stands behind
// __TRIAL__ (vite.config.js). Here the page's own functions are taken from the source and run with the switch off and on: off, they behave as if the lines were
// not there. What a finished build holds is looked at by scripts/trial-build-check.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const page = read("../routes/+page.svelte");
/** A function of the page, from its header to its closing brace, without types. */
function part(header: string): string {
  const at = page.indexOf(`\n  ${header}`);
  assert.ok(at >= 0, header);
  return stripTypeScriptTypes(page.slice(at + 1, page.indexOf("\n  }\n", at) + 4));
}
const settled = () => new Promise((r) => setTimeout(r, 5));

/** sendChat and onBoxAction with stand-ins for what they call. `admit`: the guard's answer. */
function harness(trial: boolean, opts: { duo?: boolean; admit?: boolean; quiet?: boolean } = {}) {
  const calls: string[] = [];
  const env = {
    __TRIAL__: trial, duoOn: opts.duo ?? true, quiet: opts.quiet ?? false, away: false, panel: null, pawsOutNow: true, chatPhase: "compose", chatUser: "", chatReply: "", busy: false,
    soloIsStable: () => false, soloGiveBack: undefined, soloGiveBackN: 0,
    entries: { busy: () => false }, sendQueue: { waiting: () => [], active: () => false }, soloGate: { isHeld: () => false, reserve: () => false, release: () => {} },
    sendChatNow: (t: string) => { calls.push(`now ${t}`); }, sendViaQueue: (t: string, mid?: string, at?: number) => { calls.push(`queue ${t} ${mid} ${at}`); }, refreshPawsOut: async () => {},
    invoke: async (name: string, a?: { text?: string; quiet?: boolean }) => { calls.push(`${name}${a?.text ? ` ${a.text} quiet=${a.quiet}` : ""}`); return opts.admit ?? true; },
    restorer: { boxUsed: () => { calls.push("boxUsed"); } }, cancelTalk: () => { calls.push("cancelTalk"); }, cleanName: (v: string) => v, answerInput: (k: string, v: string) => { calls.push(`${k} ${v}`); },
    talk: { room: null, lastSpoken: null }, newRoom: () => null, boxNotes: [], notices: { settle: () => {} }, syncLog: () => {},
  };
  const src = `with (env) { let trialPass = false; ${part("function sendChat(raw: string")}\n${part("function onBoxAction(a: BoxAction)")}\nreturn { sendChat, onBoxAction }; }`;
  return { calls, ...(new Function("env", src)(env) as { sendChat(t: string, mid?: string, at?: number): void; onBoxAction(a: object): void }) };
}

test("in every build but the trial's, a message goes on at once and nobody is asked", async () => {
  for (const quiet of [false, true]) {
    const h = harness(false, { quiet, admit: false });
    h.sendChat(" any words ", "m1", 5);
    assert.deepEqual(h.calls, ["queue any words m1 5"], "in the same turn of the loop, not after an answer");
    h.sendChat("   ");
    await settled();
    assert.equal(h.calls.length, 1);
  }
  const solo = harness(false, { duo: false });
  solo.sendChat("hi");
  assert.deepEqual(solo.calls, ["now hi"]);
});

test("in every build but the trial's, the chat box works as before", () => {
  const h = harness(false);
  h.onBoxAction({ type: "send", text: "hi", mid: "m2", at: 7 });
  h.onBoxAction({ type: "name", value: "An" });
  h.onBoxAction({ type: "clear" });
  assert.deepEqual(h.calls, ["boxUsed", "queue hi m2 7", "boxUsed", "callMe An", "boxUsed", "cancelTalk"]);
});

test("in the trial build only a message the guard admits goes on, once, and nothing comes from the box", async () => {
  const yes = harness(true, { quiet: true });
  yes.sendChat("planned");
  await settled();
  assert.deepEqual(yes.calls, ["trial_send planned quiet=true", "queue planned undefined undefined"]);
  yes.sendChat("next");
  await settled();
  assert.equal(yes.calls.filter((c) => c.startsWith("trial_send")).length, 2, "each message is asked about anew");
  const no = harness(true, { admit: false });
  no.sendChat("typed by hand");
  no.onBoxAction({ type: "send", text: "typed in the box" });
  no.onBoxAction({ type: "clear" });
  await settled();
  assert.deepEqual(no.calls, ["trial_send typed by hand quiet=false", "trial_input", "trial_input"], "the box's words are not even passed on");
});

test("the credential store has one way in, and the trial build asks its guard there; its start comes before everything else", () => {
  const product = (f: string) => read(`../../src-tauri/src/${f}`).split(/\n#\[cfg\(test\)\]\nmod tests/)[0];
  const brain = product("brain.rs"), lib = product("lib.rs");
  for (const f of ["lib.rs", "duo.rs", "claude.rs", "openai.rs", "updater.rs", "trial.rs"]) assert.ok(!product(f).includes("keyring::"), f);
  assert.equal(brain.split("Entry::new(").length - 1, 1);
  const entry = brain.slice(brain.indexOf("fn entry("), brain.indexOf("\n}", brain.indexOf("fn entry(")));
  assert.ok(entry.indexOf("#[cfg(streakboom_trial)]\n    if !crate::trial::store_open(user == KEY_USER_GEMINI, write) { return Err(") > 0);
  assert.ok(entry.indexOf("store_open(") < entry.indexOf("Entry::new("));
  for (const m of brain.matchAll(/[^n] entry\(([^\n]*)/g)) assert.equal(/, true\)/.test(m[0]), !/get_password/.test(brain.slice(m.index, m.index + 160)), m[0]); // whoever does not read, writes
  const run = lib.slice(lib.indexOf("pub fn run() {"));
  const start = run.indexOf("#[cfg(streakboom_trial)]\n    if trial::start(&context.config().identifier).is_err() { std::process::exit(2); }");
  assert.ok(start > 0 && start < run.indexOf("tauri::Builder::default()"));
  assert.deepEqual(run.slice(0, start).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("//")), ["pub fn run() {", "let context = tauri::generate_context!();"], "nothing before it");
  assert.equal(lib.split("forget_retired_keys()").length - 1, 1);
  assert.ok(lib.includes("if !cfg!(streakboom_trial) { brain::forget_retired_keys(); }"));
});

test("every line of the trial stands behind the switch, and the program's part behind its own", () => {
  const lines = page.split("\n");
  for (const [i, l] of lines.entries()) if (/trial_|trialPass/.test(l)) assert.ok(l.includes("__TRIAL__") || lines[i - 1].includes("only the next prepared message") || l.includes("let trialPass"), l.trim());
  assert.match(read("../../vite.config.js"), /define: \{ __TRIAL__: JSON\.stringify\(process\.env\.STREAKBOOM_TRIAL_BUILD === "1"\) \}/);
  assert.match(read("../../src-tauri/build.rs"), /if std::env::var\("STREAKBOOM_TRIAL_BUILD"\)\.as_deref\(\) == Ok\("1"\) \{ println!\("cargo::rustc-cfg=streakboom_trial"\); \}/);
  for (const f of ["lib.rs", "duo.rs", "brain.rs"]) {
    const src = read(`../../src-tauri/src/${f}`).split("\n");
    for (const [i, l] of src.entries()) {
      if (!/\btrial::/.test(l)) continue;
      const before = src.slice(Math.max(0, i - 6), i).join("\n");
      assert.ok(before.includes("#[cfg(streakboom_trial)]"), `${f}:${i + 1} ${l.trim()}`);
    }
  }
});
