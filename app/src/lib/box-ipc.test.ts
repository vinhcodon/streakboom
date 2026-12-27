// ADR-0203: the box window is built again after it has been destroyed, so every word its page sends or takes must say which window it is about, or why not.
// A new command or event of the box page fails here until it is listed with one of the two.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const NUMBERED = "numbered"; // carries `boxWindow`, or the page's own id that the pet page holds per window

const BOX_PAGE: Record<string, string> = {
  // commands to the program
  "invoke chatbox_state": NUMBERED,
  "invoke chatbox_composition": NUMBERED,
  "invoke chatbox_fit": NUMBERED,
  "invoke chatbox_hide": NUMBERED,
  "invoke chatbox_pin": NUMBERED,
  "invoke chatbox_take_prefill": NUMBERED,
  "invoke duo_presence": "reads saved state, changes nothing",
  "invoke duo_paws_mode": "reads saved state, changes nothing",
  "invoke chatbox_mode": "reads the current mode, changes nothing",
  // events to the pet page
  "emit chatbox-ready": NUMBERED,
  "emit chatbox-draft": NUMBERED,
  "emit chatbox-restored": NUMBERED,
  "emit chatbox-action": NUMBERED,
  "emit chatbox-composing": NUMBERED,
  // events taken
  "listen chatbox-restore": NUMBERED,
  "listen chatbox-view": "replaces what is shown with the current view; a late one is replaced by the next",
  "listen chatbox-mode": "how the box shows now; a new page asks for it as it starts",
  "listen chatbox-shown": "the showing's own number",
  "listen chatbox-reset": "the close's own number; a new page is composing nothing, so it does nothing there",
  "listen chatbox-members": "asks the page to read saved state again",
  "listen chatbox-fade": "the opacity now; the program sets it again at every showing",
  "listen chatbox-dev-draft": "test aid, sent to the window there is now",
  "listen chatbox-open": "takes the prefill, which the program gives only to the last built window not ended",
};

const calls = [...page.matchAll(/\b(invoke|emitTo|listen)(?:<[^()]*?>)?\(\s*(?:"main",\s*)?"([^"]+)"/g)].map((m) => ({ key: `${m[1] === "emitTo" ? "emit" : m[1]} ${m[2]}`, from: m.index! }));

test("every command and event of the box page is listed, and nothing listed is gone", () => {
  assert.deepEqual([...new Set(calls.map((c) => c.key))].sort(), Object.keys(BOX_PAGE).sort());
});

test("a stamped word carries the page and its own growing number", () => {
  assert.ok(page.includes("const stamp = () => ({ page: pageId, seq: ++seq });"));
});

test("each one marked as numbered does carry the window's number at every place it is used", () => {
  for (const c of calls) {
    if (BOX_PAGE[c.key] !== NUMBERED) continue;
    const here = page.slice(c.from, page.indexOf("\n", c.from));
    assert.match(here, /w: boxWindow|win: boxWindow|page: pageId|e\.payload\.page === pageId|\.\.\.stamp\(\)/, `${c.key}: ${here}`);
  }
});

// The program's side, read in its source (no window is built here): a command from an ended window acts on nothing, and no window starts with a composition.
const program = readFileSync(new URL("../../src-tauri/src/duo.rs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const body = (head: string) => { const a = program.indexOf(head); assert.ok(a >= 0, head); return program.slice(a, program.indexOf("\n}\n", a)); };
const pin = program.split("\n").find((l) => l.startsWith("pub fn chatbox_pin("))!;

test("every command of the box page that acts refuses an ended window, not only an older one", () => {
  for (const [name, code] of [["composition", body("pub fn chatbox_composition(")], ["fit", body("pub fn chatbox_fit(")], ["state", body("pub fn chatbox_state(")], ["pin", pin], ["hide", body("pub fn chatbox_hide(")], ["take_prefill", program.split("\n").find((l) => l.startsWith("pub fn chatbox_take_prefill("))!]])
    assert.ok(code.includes("still_that_window(w"), name);
});

test("a composition start heard as a window ends is dropped, with a word to the pet page: after the window is marked ended, and again before the next is built", () => {
  const ended = body("fn end_reloaded_box(");
  assert.ok(ended.indexOf("BOX_RETIRED.store(serial") < ended.indexOf("drop_composition(app)"));
  assert.ok(body("\nfn make_box(").includes("drop_composition(app)"));
  assert.match(body("fn drop_composition("), /if was \{ let _ = app\.emit_to\("main", "chatbox-composing", false\); \}/);
});

test("a failed invitation says which entry's window it means to drop", () => {
  const drop = body("pub fn duo_box_drop(");
  assert.ok(drop.indexOf("drop_for(entry)") > 0 && drop.indexOf("drop_for(entry)") < drop.indexOf("box_session(&app, false)"), "nothing is ended or hidden before the yes");
  assert.ok(drop.indexOf("with_box(&app") > 0 && drop.indexOf("with_box(&app") < drop.indexOf("paws_in(&app)") && drop.indexOf("paws_in(&app)") < drop.indexOf("drop_for(entry)"), "under the box's lock, and no close is taken before every other no");
  assert.ok(drop.indexOf("ENTRY.count_of(g)") > 0 && drop.indexOf("ENTRY.count_of(g)") < drop.indexOf("thread::spawn"), "the count is the one at the request's arrival");
  assert.ok(body("pub fn duo_box_ambient(").includes("ENTRY.guarded(ENTRY.current(), false, show)"));
  assert.ok(readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").includes('invoke("duo_box_drop", { g: entry.g })'));
});
