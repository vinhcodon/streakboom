// ADR-0200 decisions 3 to 5: the page's one entry and one leave (invitePaws, sendPawsHome), run as written with their calls stubbed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pickLine } from "./invite.ts";
import { UI } from "./ui.ts";
import { placeLine } from "./delivery.ts";
import { loseDraft } from "./entry.ts";

const PAGE = readFileSync(new URL("../routes/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const slice = PAGE.slice(PAGE.indexOf("  async function invitePaws("));
const end = slice.indexOf("\n  }\n", slice.indexOf("async function sendPawsHome(")) + 4;
const BODY = stripTypeScriptTypes(slice.slice(0, end));

interface World { pawsOut?: boolean; boxStays?: boolean; quiet?: boolean; peakOut?: boolean; dozing?: boolean; panel?: string | null; draft?: string; outcome?: string }
async function run(call: "invite" | "home", source: string, w: World = {}) {
  const ev: string[] = [];
  const env: Record<string, unknown> = {
    invitation: null, cancelInvitation: () => {}, sendQueue: { keepOnly: () => [] }, addressees: () => ["peak"],
    pawsMode: "chat", pawsOutNow: !!w.pawsOut, peakOutNow: w.peakOut ?? true, boxStays: !!w.boxStays, quiet: !!w.quiet, away: false, pose: w.dozing ? "sleep" : "idle",
    panel: w.panel ?? null, bubbleDraft: w.draft ?? "", lang: "vi", saidLast: "",
    entries: { busy: () => false, takeHeld: () => true }, restorer: { give: (t: string[]) => ev.push(`carry ${t.join()}`), giveSolo: (t: string[]) => ev.push(`to the bubble ${t.join()}`) }, talk: { tucked: () => {} },
    ui: UI.vi, introducePaws: async () => ev.push("introduce once"), sayOne: (l: string[]) => pickLine(l, null, () => 0), isDozing: (p: string) => p === "sleep",
    shelveCard: () => {}, refreshPawsOut: async () => {}, closePanel: () => ev.push("close panel"), pause: async () => {}, addNote: (t: string) => ev.push(`row ${t}`),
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
  assert.deepEqual(ev, ["close panel", "bubble peak Được. Mình nhích sang một tí.", "close panel", 'entry ""', "carry đang gõ dở", "row Paws vào", "say paws Chào bạn. Xin phép đứng cạnh Peak.", "introduce once"]);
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

test("a failed tray invitation with a draft puts the draft in the bubble, and in the box when the box was open before", async () => {
  const fresh = await run("invite", "tray", { panel: "chat", draft: "nháp", outcome: "failed" });
  assert.ok(fresh.ev.includes("to the bubble nháp") && fresh.ev.includes("duo_box_drop"));
  const open = await run("invite", "tray", { panel: "chat", draft: "nháp", outcome: "failed", boxStays: true });
  assert.ok(open.ev.includes("carry nháp") && !open.ev.includes("duo_box_drop"));
});

/** Both calls in one environment, with the invitation held at Peak's line until it is let go. */
function held() {
  const ev: string[] = [];
  let go: () => void = () => {};
  const env: Record<string, unknown> = {
    invitation: null, pawsMode: "chat", pawsOutNow: false, peakOutNow: true, boxStays: false, quiet: false, away: false, pose: "idle", panel: null, bubbleDraft: "",
    entries: { busy: () => false, takeHeld: () => true }, restorer: { give: () => {}, giveSolo: () => {} }, talk: { tucked: () => {} }, sendQueue: { keepOnly: () => [] },
    ui: UI.vi, introducePaws: async () => {}, sayOne: (l: string[]) => l[0], isDozing: () => false, shelveCard: () => {}, refreshPawsOut: async () => {}, closePanel: () => {},
    pause: () => new Promise<void>((r) => { go = r; }), addNote: () => {}, scripted: async (p: string, l: string) => ev.push(`say ${p} ${l}`), sayAs: async () => {},
    enterChatVisit: async () => { ev.push("entry"); return { outcome: "committed", g: 1 }; }, invoke: async () => {}, lt: () => {}, addressees: () => [],
  };
  env.cancelInvitation = () => { const i = env.invitation as { cancelled: boolean } | null; if (i) i.cancelled = true; };
  const api = new Function("env", `with (env) { ${BODY}; return { invitePaws, sendPawsHome }; }`)(env);
  return { ev, api, go: () => go() };
}
const tick = () => new Promise<void>((r) => setImmediate(r));

test("a second invitation while the first is being said is not taken", async () => {
  const h = held();
  const first = h.api.invitePaws("tray", null);
  await tick();
  assert.equal(await h.api.invitePaws("tray", null), "failed");
  h.go();
  assert.equal(await first, "entered");
  assert.equal(h.ev.filter((e) => e === "entry").length, 1);
});

test("sending Paws home during Peak's line cancels the invitation: no 'not here' line and no entry", async () => {
  const h = held();
  const first = h.api.invitePaws("tray", null);
  await tick();
  assert.equal(await h.api.sendPawsHome("typed"), "left");
  h.go();
  assert.equal(await first, "failed");
  assert.ok(!h.ev.includes("entry") && !h.ev.some((e) => e.includes(UI.vi.pawsNotIn)));
});

test("Codex on #29: a box page loaded again during Peak's line cancels the invitation on the page's own functions: no entry, so no box opens again", async () => {
  const ev: string[] = [];
  let go: () => void = () => {};
  const pick = (name: string) => { const a = PAGE.indexOf(`  function ${name}(`); assert.ok(a > 0, name); return PAGE.slice(a, PAGE.indexOf("\n  }\n", a) + 4); };
  const head = PAGE.slice(PAGE.indexOf("  let invitation: "), PAGE.indexOf("  async function invitePaws("));
  const code = stripTypeScriptTypes(head + slice.slice(0, end) + pick("endEntry") + pick("boxLost"));
  const env: Record<string, unknown> = {
    pawsMode: "chat", pawsOutNow: false, peakOutNow: true, boxStays: true, quiet: false, away: false, pose: "idle", panel: null, bubbleDraft: "",
    entries: { busy: () => false, end: () => null, takeHeld: () => true }, deferred: { closed: () => {} }, sendGate: { end: () => {} },
    sendQueue: { takeAll: () => ["waiting"] }, boxMirror: { take: () => ({ draft: "draft", applied: [] }) }, boxComposing: false, compositionWaiters: [], soloReturns: [], loseDraft,
    restorer: { give: () => {}, giveSolo: () => {}, loseBox: (t: string[]) => ev.push(`lost ${t.join()}`) },
    ui: UI.vi, sayOne: (l: string[]) => l[0], isDozing: () => false, shelveCard: () => {}, refreshPawsOut: async () => {}, closePanel: () => {}, pause: async () => {}, addNote: () => {},
    scripted: () => new Promise<void>((r) => { go = r; }), sayAs: async () => {}, enterChatVisit: async () => { ev.push("entry"); return { outcome: "committed", g: 1 }; },
    invoke: async () => {}, lt: () => {},
  };
  const api = new Function("env", `with (env) { ${code}; return { invitePaws, boxLost }; }`)(env);
  const first = api.invitePaws("tray", null);
  await tick();
  api.boxLost("reloaded");
  go();
  assert.equal(await first, "failed");
  assert.deepEqual(ev, ["lost waiting,draft"]);
});

test("C3 on #29: an open box destroyed during Peak's line leaves the invitation alive: the entry still runs, and it is the one that shows a box", async () => {
  const ev: string[] = [];
  let go: () => void = () => {};
  const pick = (name: string) => { const a = PAGE.indexOf(`  function ${name}(`); assert.ok(a > 0, name); return PAGE.slice(a, PAGE.indexOf("\n  }\n", a) + 4); };
  const head = PAGE.slice(PAGE.indexOf("  let invitation: "), PAGE.indexOf("  async function invitePaws("));
  const code = stripTypeScriptTypes(head + slice.slice(0, end) + pick("endEntry") + pick("boxLost"));
  const env: Record<string, unknown> = {
    pawsMode: "chat", pawsOutNow: false, peakOutNow: true, boxStays: true, quiet: false, away: false, pose: "idle", panel: null, bubbleDraft: "",
    entries: { busy: () => false, end: () => null, takeHeld: () => true }, deferred: { closed: () => {} }, sendGate: { end: () => {} },
    sendQueue: { takeAll: () => ["waiting"] }, boxMirror: { take: () => ({ draft: "draft", applied: [] }) }, boxComposing: false, compositionWaiters: [], soloReturns: [], loseDraft,
    restorer: { give: () => {}, giveSolo: () => {}, loseBox: (t: string[]) => ev.push(`lost ${t.join()}`) },
    ui: UI.vi, introducePaws: async () => {}, sayOne: (l: string[]) => l[0], isDozing: () => false, shelveCard: () => {}, refreshPawsOut: async () => {}, closePanel: () => {}, pause: async () => {}, addNote: () => {},
    scripted: (p: string) => (p === "peak" ? new Promise<void>((r) => { go = r; }) : Promise.resolve()), sayAs: async () => {}, enterChatVisit: async () => { ev.push("entry"); return { outcome: "committed", g: 1 }; },
    invoke: async () => {}, lt: () => {},
  };
  const api = new Function("env", `with (env) { ${code}; return { invitePaws, boxLost }; }`)(env);
  const first = api.invitePaws("tray", null);
  await tick();
  api.boxLost("destroyed");
  go();
  assert.equal(await first, "entered");
  assert.deepEqual(ev, ["lost waiting,draft", "entry"]);
});

/** The page's own card functions, with fake timers. */
function cards(extra: Record<string, unknown> = {}) {
  const pick = (name: string) => { const a = PAGE.indexOf(`  function ${name}(`); assert.ok(a > 0, name); return PAGE.slice(a, PAGE.indexOf("\n  }\n", a) + 4); };
  const may = PAGE.split("\n").find((l) => l.startsWith("  const mayOpenByItself = "))!;
  const a = PAGE.indexOf("        let tries = 0;\n        const tryConsent = "), b = PAGE.indexOf("        setTimeout(tryConsent, 12_000);", a);
  const code = stripTypeScriptTypes(may + "\n" + pick("startTour") + pick("tourByItself") + pick("shelveCard") + PAGE.slice(a, b));
  const timers: { at: number; f: () => void }[] = [];
  let now = 0;
  const env: Record<string, unknown> = {
    invitation: null, boxStays: false, pawsOutNow: false, pawsMode: "chat", panel: null, quiet: false, bubbleOn: false, tourStep: 0, asks: 0,
    entries: { busy: () => false }, data: { tour: { done: false }, telemetry: { consent: "unset" } },
    stopTimers: () => {}, enter: () => {}, countsDaily: () => false, scheduleSave: () => {},
    shouldAskConsent: () => (env.asks as number) < 2 && (env.data as { telemetry: { consent: string } }).telemetry.consent === "unset",
    recordConsentAsk: (d: unknown) => { env.asks = (env.asks as number) + 1; return d; },
    openPanel: (p: string) => { env.panel = p; },
    setTimeout: (f: () => void, ms: number) => { timers.push({ at: now + ms, f }); },
    ...extra,
  };
  const api = new Function("env", `with (env) { ${code}; return { tourByItself, shelveCard, tryConsent, mayOpenByItself }; }`)(env);
  const advance = (ms: number) => {
    const to = now + ms;
    for (;;) {
      timers.sort((x, y) => x.at - y.at);
      if (!timers.length || timers[0].at > to) break;
      const t = timers.shift()!; now = t.at; t.f();
    }
    now = to;
  };
  return { env, api, advance };
}

test("ADR-0200: a tour or consent timer never lands on the box; it waits without counting and opens after the box is closed", () => {
  for (const which of ["tour", "consent"] as const) {
    for (const during of [{ invitation: {} }, { boxStays: true }, { pawsOutNow: true }]) {
      const c = cards(during);
      (which === "tour" ? c.api.tourByItself : c.api.tryConsent)();
      c.advance(30 * 60_000);
      assert.equal(c.env.panel, null, which);
      assert.equal(c.env.asks, 0, "no ask counted");
      Object.assign(c.env, { invitation: null, boxStays: false, pawsOutNow: false });
      c.advance(20_000);
      assert.equal(c.env.panel, which);
      assert.equal(c.env.asks, which === "consent" ? 1 : 0);
    }
  }
});

test("ADR-0200: a tour or consent card open when an invitation starts comes back after the box is closed, at the same step, once", () => {
  for (const which of ["tour", "consent"] as const) {
    const c = cards();
    (which === "tour" ? c.api.tourByItself : c.api.tryConsent)();
    c.env.tourStep = which === "tour" ? 2 : 0;
    assert.equal(c.env.panel, which);
    c.env.invitation = {};
    c.api.shelveCard();
    c.env.panel = null; // the invitation's closePanel
    Object.assign(c.env, { invitation: null, boxStays: true });
    c.advance(10 * 60_000);
    assert.equal(c.env.panel, null, which);
    c.env.boxStays = false;
    c.advance(20_000);
    assert.equal(c.env.panel, which);
    if (which === "tour") assert.equal(c.env.tourStep, 2);
    else assert.equal(c.env.asks, 1, "the same ask");
    c.env.panel = null;
    (c.env.data as { tour: { done: boolean }; telemetry: { consent: string } }).tour.done = true;
    (c.env.data as { tour: { done: boolean }; telemetry: { consent: string } }).telemetry.consent = "off";
    c.advance(10 * 60_000);
    assert.equal(c.env.panel, null, "not a second time");
  }
  assert.match(PAGE, /shelveCard\(\);\n    const wasOpen = boxStays;/);
});

test("ADR-0200: without the experiment nothing holds a card back, and every timer that opens something asks the one rule", () => {
  assert.equal(cards({ pawsMode: "walk", pawsOutNow: true }).api.mayOpenByItself(), true);
  assert.equal(cards().api.mayOpenByItself(), true);
  assert.ok(PAGE.includes("setTimeout(tourByItself, 4000)"));
  assert.ok(PAGE.includes("panel !== null || !mayOpenByItself() || isNight("), "no offer and no automatic install during a visit");
  assert.ok(PAGE.includes("if (mayOpenByItself()) return void startUpdate();"));
  assert.ok(PAGE.split("mayOpenByItself()").length >= 14);
});

test("the harness's returning user gets no first-install card", async () => {
  const { parse, shouldAskConsent, shouldAskDaily } = await import("./state.ts");
  const ps = readFileSync(new URL("../../../scripts/windows/returning-user.ps1", import.meta.url), "utf8");
  const d = parse(/'(\{.*\})'/.exec(ps)![1], Date.now());
  assert.ok(d.tour.done && !shouldAskConsent(d) && !shouldAskDaily(d));
});

test("a kept day is not chatter: with the box in use Peak says it there, once; during an entry it waits; not presented is not done; without the experiment the bubble", async () => {
  const pick = (head: string) => { const a = PAGE.indexOf(head); assert.ok(a > 0, head); return PAGE.slice(a, PAGE.indexOf("\n  }\n", a) + 4); };
  const may = PAGE.split("\n").find((l) => l.startsWith("  const mayOpenByItself = "))!;
  const code = stripTypeScriptTypes(may + "\n" + pick("  async function keptTick("));
  const run = (extra: Record<string, unknown>) => {
    const got = { bubble: [] as string[], box: [] as string[], done: 0 };
    let due = true;
    const env: Record<string, unknown> = {
      keptBusy: false, mem: { keptDays: [], keptCheck: "" }, data: { settings: {} }, dayKey: () => "d", pruneOneOff: (l: unknown) => l,
      dueToday: () => (due ? [{ id: "1", label: "Mum" }] : []), missedSince: () => [], scheduleSave: () => {},
      quiet: false, away: false, leaving: false, flying: false, pose: "idle", panel: null, bubbleOn: false, busy: false, isDozing: () => false,
      invitation: null, boxStays: false, pawsOutNow: false, pawsMode: "chat", entries: { busy: () => false },
      probeFocus: async () => ({ speakAllowed: true }), enter: () => {}, moodBeat: () => ({ steps: [{ pose: "happy" }] }), lt: () => {},
      remindLine: (_k: string, v: { label: string }) => `today ${v.label}`, markDone: (l: unknown) => { due = false; got.done++; return l; },
      showBubble: (t: string) => got.bubble.push(t), invoke: async () => true, sayAs: async () => true,
      talk: { room: [] }, addTurn: (_r: unknown, t: { text: string }) => { got.box.push(t.text); return { room: [] }; }, syncLog: () => {},
      ...extra,
    };
    const api = new Function("env", `with (env) { ${code}; return { keptTick }; }`)(env);
    return { env, got, tick: () => api.keptTick() as Promise<void> };
  };
  for (const session of [{ boxStays: true, pawsOutNow: true }, { boxStays: true, pawsOutNow: false }]) {
    const c = run(session);
    await c.tick();
    await c.tick();
    assert.deepEqual(c.got, { bubble: [], box: ["today Mum"], done: 1 });
  }
  for (const during of [{ invitation: {} }, { entries: { busy: () => true } }]) {
    const c = run(during);
    await c.tick();
    assert.deepEqual(c.got, { bubble: [], box: [], done: 0 });
    Object.assign(c.env, { invitation: null, entries: { busy: () => false }, boxStays: true });
    await c.tick();
    await c.tick();
    assert.deepEqual(c.got, { bubble: [], box: ["today Mum"], done: 1 });
  }
  for (const lost of [{ sayAs: async () => false }, { invoke: async () => false }, { quiet: true }]) {
    const c = run({ boxStays: true, ...lost });
    await c.tick();
    assert.deepEqual(c.got, { bubble: [], box: [], done: 0 }, "not presented: not done");
  }
  const plain = run({ pawsMode: "walk" });
  await plain.tick();
  assert.deepEqual(plain.got, { bubble: ["today Mum"], box: [], done: 1 });
});

test("Codex on #29: the first-run tour stays due when Quiet or another card stops it, and opens later; it is not opened again once done", () => {
  for (const stop of [{ quiet: true }, { panel: "chat" }]) {
    const c = cards({ boxStays: true });
    c.api.tourByItself();
    c.env.boxStays = false;
    Object.assign(c.env, stop);
    c.advance(5 * 60_000);
    assert.notEqual(c.env.panel, "tour");
    Object.assign(c.env, { quiet: false, panel: null });
    c.advance(20_000);
    assert.equal(c.env.panel, "tour");
  }
  const done = cards({ quiet: true });
  done.api.tourByItself();
  (done.env.data as { tour: { done: boolean } }).tour.done = true; // taken from Settings
  done.env.quiet = false;
  done.advance(5 * 60_000);
  assert.equal(done.env.panel, null);
});

test("Codex on #29: an invitation during the autostart read: the start-with-Windows question is neither opened nor counted", async () => {
  const a = PAGE.indexOf("  async function fireProactive(");
  const code = stripTypeScriptTypes(PAGE.split("\n").find((l) => l.startsWith("  const mayOpenByItself = "))! + "\n" + PAGE.slice(a, PAGE.indexOf("\n  }\n", a) + 4));
  const got: string[] = [];
  let answer: (v: boolean) => void = () => {};
  const env: Record<string, unknown> = {
    proactiveTimer: 0, invitation: null, boxStays: false, pawsOutNow: false, pawsMode: "chat", entries: { busy: () => false },
    invoke: (cmd: string) => (cmd === "autostart_get" ? new Promise<boolean>((r) => { answer = r; }) : Promise.resolve(false)),
    probeFocus: async () => ({ speakAllowed: true }), quiet: false, away: false, isNight: () => false, pose: "idle", isDozing: () => false, panel: null, bubbleOn: false,
    mayChatter: () => true, mode: "", data: { firstSeen: 0, said: {} }, DAY_MS: 1, MIN: 60_000, FOCUS_RETRY_MS: 1, duoOn: true, mem: { days: 9 }, focusOut: { speakAllowed: true },
    shareNextMark: () => false, startupPossible: true, shouldAskStartup: () => true, markStartupDone: (d: unknown) => d, scheduleSave: () => {}, scheduleProactive: () => {},
    recordStartupAsk: (d: unknown) => { got.push("counted"); return d; }, openPanel: (p: string) => got.push(`open ${p}`), setTimeout: () => got.push("later"),
  };
  const api = new Function("env", `with (env) { ${code}; return { fireProactive }; }`)(env);
  const run = api.fireProactive();
  await tick();
  env.invitation = {};
  answer(false);
  await run;
  assert.deepEqual(got, ["later"]);
});

test("the start-at-login question is asked only where the login item can be turned on (macOS: from an Applications folder)", () => {
  assert.match(PAGE, /if \(startupPossible && shouldAskStartup\(data, t, mem\.days\)\) \{/);
  assert.match(PAGE, /invoke<boolean>\("autostart_possible"\)\.then\(\(v\) => \(startupPossible = v\)\)/);
});

// ADR-0161 point 3: no bubble of Peak beside the box. Found live on 73aba14: the accept line's bubble stayed for its own time next to the box Paws entered.
test("a line of Peak is not shown while a box session is open, comes back if the box goes without a close, and not after a close", () => {
  const rule = PAGE.match(/^ {4}(if \(bubbleOn.*\) return \{ kind: "say".*\};)$/m)![1];
  const say = (bubbleOn: boolean, boxStays: boolean) => new Function("bubbleOn", "boxStays", "bubbleText", "bubbleExclaim", "bubbleWho", `${rule} return { kind: "none" };`)(bubbleOn, boxStays, "Được.", false, null).kind;
  assert.equal(say(true, false), "say");
  assert.equal(say(true, true), "none"); // the box covers it, whatever opened the box
  assert.equal(say(false, false), "none");
  assert.match(PAGE, /let boxStays = \$state\(false\)/); // not reactive, the view would never hear of the box
  assert.match(PAGE, /listen\("chatbox-closed"[\s\S]{0,400}?bubbleOn = false;/);
  assert.match(PAGE, /function boxLost\([^\n]*\{\n    bubbleOn = false;/);
});

test("with the box kept after Paws left, a line of Peak in the talk is a row of the box, not a bubble", async () => {
  const at = PAGE.indexOf("  async function scripted(");
  const body = stripTypeScriptTypes(PAGE.slice(at, PAGE.indexOf("\n  }\n", at) + 4));
  const turns: { from: string; text: string }[] = [], logs: string[] = [], bubbles: string[] = [];
  const box = { boxShowing: async () => true, bubbleTo: async () => true, quiet: () => false, away: () => false, show: (_: string, t: string) => bubbles.push(t), log: (l: string) => logs.push(l) };
  const env = { talk: { room: [] }, addTurn: (_: unknown, t: { from: string; text: string }) => ({ room: (turns.push(t), []) }), syncLog: () => {}, sayAs: (pet: string, line: string) => placeLine(box, pet, line) };
  await new Function("env", `with (env) { ${body}; return scripted("peak", "Đây."); }`)(env);
  assert.deepEqual([turns.map((t) => t.from + " " + t.text), logs, bubbles], [["peak Đây."], ["box shows: no bubble for peak"], []]);
});

test("a reaction is not said and not used up while the box shows", () => {
  for (const name of ["say", "memSay"]) assert.match(PAGE, new RegExp(`function ${name}\\([^\\n]*\\{\\n    if \\(boxStays\\) return false;`), name);
});
