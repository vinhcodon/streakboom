// ADR-0200 decisions 3 to 5: the page's one entry and one leave (invitePaws, sendPawsHome), run as written with their calls stubbed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pickLine } from "./invite.ts";
import { UI } from "./ui.ts";

const PAGE = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const slice = PAGE.slice(PAGE.indexOf("  async function invitePaws("));
const end = slice.indexOf("\n  }\n", slice.indexOf("async function sendPawsHome(")) + 4;
const BODY = stripTypeScriptTypes(slice.slice(0, end));

interface World { pawsOut?: boolean; boxStays?: boolean; quiet?: boolean; peakOut?: boolean; dozing?: boolean; panel?: string | null; draft?: string; outcome?: string }
async function run(call: "invite" | "home", source: string, w: World = {}) {
  const ev: string[] = [];
  const env: Record<string, unknown> = {
    pawsMode: "chat", pawsOutNow: !!w.pawsOut, peakOutNow: w.peakOut ?? true, boxStays: !!w.boxStays, quiet: !!w.quiet, away: false, pose: w.dozing ? "sleep" : "idle",
    panel: w.panel ?? null, bubbleDraft: w.draft ?? "", lang: "vi", saidLast: "",
    entries: { busy: () => false, takeHeld: () => true }, restorer: { give: (t: string[]) => ev.push(`carry ${t.join()}`) }, talk: { tucked: () => {} },
    ui: UI.vi, introducePaws: async () => ev.push("introduce once"), sayOne: (l: string[]) => pickLine(l, null, () => 0), isDozing: (p: string) => p === "sleep",
    refreshPawsOut: async () => {}, closePanel: () => ev.push("close panel"), pause: async () => {}, addNote: (t: string) => ev.push(`row ${t}`),
    scripted: async (pet: string, line: string) => ev.push(`say ${pet} ${line}`), sayAs: async (pet: string, line: string) => ev.push(`bubble ${pet} ${line}`),
    enterChatVisit: async (words: string) => { ev.push(`entry "${words}"`); return { outcome: w.outcome ?? "committed", g: 1 }; },
    invoke: async (cmd: string) => { ev.push(cmd); }, tuckPaws: async () => { ev.push("tuck"); return true; }, endEntry: () => {}, membership: {}, dropPetLines: (p: string) => ev.push(`drop ${p}`), lt: () => {},
  };
  const fn = new Function("env", "source", "words", `with (env) { ${BODY}; return ${call === "invite" ? "invitePaws(source, words)" : "sendPawsHome(source)"}; }`);
  const result = await fn(env, source, source === "typed" ? "gọi Paws" : null);
  return { result, ev };
}

test("an invitation from the bubble: Peak's line, the typed text carried, the entry, the row, then Paws's line", async () => {
  const { result, ev } = await run("invite", "tray", { panel: "chat", draft: "đang gõ dở" });
  assert.equal(result, "entered");
  assert.deepEqual(ev, ["carry đang gõ dở", "close panel", "bubble peak Được. Mình nhích sang một tí.", "close panel", 'entry ""', "row Paws vào", "say paws Chào bạn. Xin phép đứng cạnh Peak.", "introduce once"]);
});

test("Peak says no line when hidden, asleep or in Quiet; in Quiet Paws says none either", async () => {
  for (const w of [{ peakOut: false }, { dozing: true }]) {
    const { ev } = await run("invite", "tray", w);
    assert.ok(!ev.some((e) => e.includes("peak")), JSON.stringify(w));
    assert.ok(ev.some((e) => e.startsWith("say paws")));
  }
  const { result, ev } = await run("invite", "tray", { quiet: true, outcome: "committed-quiet" });
  assert.equal(result, "entered");
  assert.deepEqual(ev.filter((e) => e.startsWith("say") || e.startsWith("bubble")), []);
  assert.ok(ev.includes("row Paws vào"));
});

test("invited again with the box open, Peak's line is in the box; with Paws in, the tray gets the already-here line and no entry", async () => {
  const again = await run("invite", "tray", { boxStays: true });
  assert.ok(again.ev.includes("say peak Được. Mình nhích sang một tí."));
  const there = await run("invite", "tray", { pawsOut: true });
  assert.equal(there.result, "already");
  assert.deepEqual(there.ev, ["say peak Nó ở đây rồi. Ngay cạnh mình."]);
});

test("a failed invitation leaves no box behind, but does not close a box that was open before it", async () => {
  const fresh = await run("invite", "typed", { outcome: "failed" });
  assert.equal(fresh.result, "failed");
  assert.ok(fresh.ev.includes("duo_box_drop") && !fresh.ev.some((e) => e.startsWith("row")));
  assert.ok(!(await run("invite", "typed", { outcome: "failed", boxStays: true })).ev.includes("duo_box_drop"));
});

test("Paws goes home: tucked, its pending lines dropped, the row, its line; the box is not closed", async () => {
  const { result, ev } = await run("home", "tray", { pawsOut: true, boxStays: true });
  assert.equal(result, "left");
  assert.deepEqual(ev, ["tuck", "drop paws", "row Paws về", "say paws Hết ca của tôi. Chào bạn, chào Peak."]);
  assert.deepEqual((await run("home", "tray", { pawsOut: true, quiet: true })).ev, ["tuck", "drop paws", "row Paws về"]);
  const none = await run("home", "typed", {});
  assert.equal(none.result, "notIn");
  assert.deepEqual(none.ev, ["say peak Paws có ở đây đâu."]);
});

test("the leaving row and Paws's last line exist in all three languages, and no row says \"Paws ra\"", () => {
  for (const l of ["en", "vi", "ja"] as const) assert.ok(UI[l].pawsRowOut && UI[l].pawsBye.length >= 2, l);
  assert.equal(UI.vi.pawsRowOut, "Paws về");
});
