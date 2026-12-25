// The duo's developer channels are for the test build (com.streakboom.duospike) and nowhere else: the log, the command file with its result and dump files,
// canned replies and the no-brain switch. These tests read the source, so that a new word-carrying log line or a second way to those files is seen. That a
// build with another identifier really ignores them was not run (V-255).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
/** The product part of a Rust file: everything before its test modules. */
const product = (src: string) => src.split(/\n#\[cfg\(test\)\]/)[0];
const duo = read("../../src-tauri/src/duo.rs");
const lib = read("../../src-tauri/src/lib.rs");
const rust = readdirSync(new URL("../../src-tauri/src/", import.meta.url)).filter((f) => f.endsWith(".rs")).map((f) => ({ f, src: read(`../../src-tauri/src/${f}`) }));
const page = read("../routes/+page.svelte");

/** The body of a Rust item that starts at the margin, from its header to the closing brace at the margin. */
function body(src: string, header: string): string {
  const at = src.indexOf(header);
  assert.ok(at >= 0, `no ${header}`);
  const end = src.indexOf("\n}", at);
  return src.slice(at, end < 0 ? src.length : end);
}
const count = (src: string, needle: string) => src.split(needle).length - 1;

test("the identifier is decided in one place, from the app's own configuration", () => {
  assert.match(duo, /pub fn is_test_build\(identifier: &str\) -> bool \{ identifier == TEST_IDENTIFIER \}/);
  assert.match(duo, /pub fn test_build\(app: &AppHandle\) -> bool \{ is_test_build\(&app\.config\(\)\.identifier\) \}/);
  const literal = rust.map((r) => ({ f: r.f, n: count(product(r.src), '"com.streakboom.duospike"') })).filter((r) => r.n > 0);
  assert.deepEqual(literal, [{ f: "duo.rs", n: 1 }], "no second comparison with the identifier");
});

test("the duo log is written by one function, and it refuses outside the test build", () => {
  const log = body(duo, "pub fn log(app: &AppHandle, line: &str) {");
  assert.ok(log.indexOf("if !test_build(app) { return; }") >= 0, "the guard");
  assert.ok(log.indexOf("if !test_build(app) { return; }") < log.indexOf("OpenOptions"), "before the file is opened");
  assert.equal(rust.reduce((n, r) => n + count(product(r.src), '"duo-log.txt"'), 0), 1, "no other writer of the file");
});

test("the command file, its results and the dump are reached only through the thread the test build starts", () => {
  const init = body(duo, "pub fn init(app: &AppHandle) {");
  assert.ok(init.includes("if test_build(app) { spawn_dev_commands(app.clone(), dir); }"));
  const p = product(duo);
  assert.equal(count(p, "spawn_dev_commands("), 2, "its definition and that one call");
  const commands = body(duo, "fn spawn_dev_commands(");
  for (const file of ['"duo-cmd.txt"', '"duo-cmd-result.txt"']) assert.equal(count(p, file), count(commands, file), `${file} is used by the command thread only`);
  assert.equal(count(p, '"duo-dump.txt"'), count(body(duo, "fn dump("), '"duo-dump.txt"'));
  assert.equal(count(p, "dump(&app, &dir)"), count(commands, "dump(&app, &dir)"), "the dump is asked by the command thread only");
  assert.ok(count(commands, "dump(&app, &dir)") > 0);
});

test("canned replies and no-brain ask the identifier", () => {
  assert.match(duo, /pub fn duo_fake\(app: AppHandle\) -> bool \{ fake_on\(enabled\(\), [^\n]*&app\.config\(\)\.identifier\) \}/);
  assert.match(duo, /pub fn fake_on\([^\n]*\{ duo && var == Some\("1"\) && is_test_build\(identifier\) \}/);
  assert.equal(rust.reduce((n, r) => n + count(product(r.src), '"STREAKBOOM_DUO_FAKE"'), 0), 1, "read in one place");
  assert.match(body(lib, "fn dev_flag_on("), /name == "STREAKBOOM_DUO_NOBRAIN" && duo::is_test_build\(identifier\)/);
  assert.match(body(lib, "fn dev_flag(app: AppHandle"), /dev_flag_on\(&name, [^\n]*&app\.config\(\)\.identifier\)/);
});

/** Every `${...}` of a template, the nested templates included; an expression that holds a template is listed with that template taken out. */
function holes(template: string): string[] {
  const out: string[] = [];
  for (let i = template.indexOf("${"); i >= 0; i = template.indexOf("${", i)) {
    let depth = 1, j = i + 2;
    while (j < template.length && depth > 0) { if (template[j] === "{") depth++; else if (template[j] === "}") depth--; j++; }
    const expr = template.slice(i + 2, j - 1);
    for (const inner of expr.match(/`[^`]*`/g) ?? []) out.push(...holes(inner));
    out.push(expr.replace(/`[^`]*`/g, "``"));
    i = j;
  }
  return out;
}
/** The template literal that starts at `at` (a backtick), nested templates inside its holes included. */
function templateAt(src: string, at: number): string {
  let depth = 0;
  for (let i = at + 1; i < src.length; i++) {
    if (src[i] === "$" && src[i + 1] === "{") { depth++; i++; }
    else if (depth > 0 && src[i] === "}") depth--;
    else if (depth === 0 && src[i] === "`") return src.slice(at, i + 1);
  }
  throw new Error("unclosed template");
}

// What a line that goes to the log in every build may hold: names, numbers and fixed reasons. A new expression here is a decision: if it can hold a word of
// the person or of a pet, the line goes through wordsLog instead.
const NO_WORDS = new Set([
  "a.end ? \"end\" : \"held\"", "act.join(\", \") || \"nothing\"", "back.length - 1", "back.length", "e.payload", "e.payload.id", "e.payload.type", "e.payload.win", "errKind(e)", "errorKind",
  "fail[1]", "g", "gate", "heldPose", "how", "i + 1", "l.mood || \"neutral\"", "l.pet", "line.length", "p ? `` : \"\"", "p", "panel ? `` : \"\"", "panel", "pending",
  "pet", "press", "r", "r.dropped", "r.outcome", "reason", "role", "s.mid ?? \"no id\"", "s.mid", "sendQueue.waiting().length", "soloReturns.length", "t.g",
  "text.length", "before", "why", "usage()", "String((e as { message?: string })?.message ?? e)",
]);

test("a duo_log line of the pet page is a plain literal, a template that holds no words, or a line one of the libraries made", () => {
  let templates = 0;
  for (const src of [page, read("../routes/paws/+page.svelte")]) {
    for (const m of src.matchAll(/invoke\("duo_log", /g)) {
      const rest = src.slice(m.index + m[0].length);
      if (rest.startsWith("{ line })")) continue; // a library's line, checked below; wordsLog's own call
      if (/^\{ line: "[^"\n]*" \}\)/.test(rest)) continue;
      assert.ok(rest.startsWith("{ line: `"), `a line built some other way: ${rest.slice(0, 80)}`);
      const template = templateAt(src, m.index + m[0].length + "{ line: ".length);
      assert.ok(src.slice(m.index + m[0].length + "{ line: ".length + template.length).startsWith(" })"), `the template is the whole line: ${template}`);
      templates++;
      if (src !== page) continue; // the old walking Paws page: its lines name a scene and floor heights
      for (const hole of holes(template)) assert.ok(NO_WORDS.has(hole), `\${${hole}} in ${template}`);
    }
  }
  assert.ok(templates > 20, "the lines were found");
});

test("the lines the libraries make hold no words", () => {
  let templates = 0;
  const dir = new URL(".", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const src = read(`./${f}`);
    for (const m of src.matchAll(/(?:\blog|\.log)\??\.?\((?=`)/g)) {
      const template = templateAt(src, m.index + m[0].length);
      templates++;
      for (const hole of holes(template)) assert.ok(NO_WORDS.has(hole), `${f}: \${${hole}} in ${template}`);
    }
  }
  assert.ok(templates > 15, "the lines were found");
});

test("the lines that carry words go through the one gate, and the gate is shut outside the test build", () => {
  assert.ok(page.includes('const wordsLog = (line: string) => { if (testBuild) void invoke("duo_log", { line }).catch(() => {}); };'));
  assert.match(page, /let testBuild = false;/);
  assert.ok(page.includes('testBuild = duoOn && (await invoke<boolean>("duo_test_build").catch(() => false));'), "asked of the program; off when it does not answer");
  assert.equal(count(page, "testBuild ="), 2, "the declaration and that one answer");
  for (const start of ["dispatch: ${", "line ${l.pet} ${l.act} to=", "line paws say to=person (authored", "line ${to[0]} say to=person", "line peak say to=person (${gate}", "line peak say to=person ${line}"]) {
    assert.ok(page.includes(`wordsLog(\`${start}`), `through the gate: ${start}`);
  }
});

test("the page records Paws's join where every entry ends, for a committed entry only, and writes it (ADR-0205)", () => {
  const enter = page.slice(page.indexOf("function enterChatVisit("), page.indexOf("const soloWork = new SoloWork()"));
  assert.ok(enter.includes('if (r.outcome.startsWith("committed")) { data = markPawsJoined(data, Date.now()); void petWriter.save().catch(() => {}); }'));
  assert.equal(count(page, "markPawsJoined("), 1, "nowhere else: a failed or closed entry is not a join");
  assert.equal(count(page, "entryTurn("), 1, "every entry goes through it");
});

test("the release-check config holds its identifier and nothing else, and no release path names it", () => {
  assert.deepEqual(JSON.parse(read("../../src-tauri/tauri.releasecheck.conf.json")), { identifier: "com.streakboom.releasecheck" });
  for (const path of ["../../../.github/workflows/release.yml", "../../../.github/ci/tauri.ci.conf.json", "../../../scripts/windows/release.ps1", "../../../scripts/windows/release-lib.ps1", "../../../scripts/windows/release-finish.ps1", "../../../scripts/windows/ci-release-prepare.ps1", "../../src-tauri/tauri.conf.json"]) {
    assert.ok(!/releasecheck/i.test(read(path)), path);
  }
  assert.equal(rust.reduce((n, r) => n + count(product(r.src), '"com.streakboom.releasecheck"'), 0), 1, "one comparison, in the provider's guard");
});
