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
  "invoke chatbox_load": "asks which load of the page this is, changes nothing of the box",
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
  "emit chatbox-action": "what the person did in a window they could see; a window is retired only after 45 s hidden",
  "emit chatbox-composing": "solo only, where the box window is never retired",
  // events taken
  "listen chatbox-restore": NUMBERED,
  "listen chatbox-view": "the current view, the same for any window",
  "listen chatbox-mode": "the current mode, the same for any window",
  "listen chatbox-shown": "the showing's own number",
  "listen chatbox-reset": "the close's own number",
  "listen chatbox-members": "asks the page to read saved state again",
  "listen chatbox-fade": "the current opacity, the same for any window",
  "listen chatbox-dev-draft": "test aid",
  "listen chatbox-open": "takes the prefill, which carries the window number",
};

const calls = [...page.matchAll(/\b(invoke|emitTo|listen)(?:<[^()]*?>)?\(\s*(?:"main",\s*)?"([^"]+)"/g)].map((m) => ({ key: `${m[1] === "emitTo" ? "emit" : m[1]} ${m[2]}`, from: m.index! }));

test("every command and event of the box page is listed, and nothing listed is gone", () => {
  assert.deepEqual([...new Set(calls.map((c) => c.key))].sort(), Object.keys(BOX_PAGE).sort());
});

test("a stamped word carries the page, which load it is (the program's count, asked before ready) and a growing number", () => {
  assert.ok(page.includes("const stamp = () => ({ page: pageId, born, seq: ++seq });"));
  assert.ok(page.indexOf('born = await invoke<number>("chatbox_load")') < page.indexOf('"chatbox-ready"'));
});

test("each one marked as numbered does carry the window's number at every place it is used", () => {
  for (const c of calls) {
    if (BOX_PAGE[c.key] !== NUMBERED) continue;
    const here = page.slice(c.from, page.indexOf("\n", c.from));
    assert.match(here, /w: boxWindow|win: boxWindow|page: pageId|e\.payload\.page === pageId|\.\.\.stamp\(\)/, `${c.key}: ${here}`);
  }
});
