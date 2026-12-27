import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { chatEnterSends, chatKeyBelongsToIme, type CompositionKey } from "./compose-guard.ts";

test("T3c and #30: the shared solo chat guard applies with the experiment off as well as on", () => {
  for (const confirmation of [
    { key: "Enter", isComposing: true, keyCode: 13 },
    { key: "Enter", isComposing: false, keyCode: 229 },
  ]) {
    const sent: string[] = [];
    let draft = "partial";
    const onKey = (event: CompositionKey) => {
      if (chatEnterSends(event)) sent.push(draft);
    };
    onKey(confirmation);
    assert.deepEqual(sent, []);
    draft = "tiếng Việt / 日本語";
    onKey({ key: "Enter", isComposing: false, keyCode: 13 });
    assert.deepEqual(sent, [draft]);
  }
  assert.ok(chatEnterSends({ key: "Enter", isComposing: false, keyCode: 13 }));
  assert.equal(chatEnterSends({ key: "a", isComposing: false, keyCode: 65 }), false);
});

test("IME keys stay with the input method, including Escape during conversion", () => {
  for (const key of ["Escape", "Enter", "Tab", "ArrowDown", "ArrowUp"]) {
    assert.ok(chatKeyBelongsToIme({ key, isComposing: true, keyCode: 0 }));
    assert.ok(chatKeyBelongsToIme({ key, isComposing: false, keyCode: 229 }));
    assert.equal(chatKeyBelongsToIme({ key, isComposing: false, keyCode: 0 }), false);
  }
});

const bubble = readFileSync(new URL("../routes/bubble/+page.svelte", import.meta.url), "utf8");

test("#30: the short naming field confirms and cancels conversion without submitting or closing in either mode", () => {
  const enter = bubble.match(/onkeydown=\{\(e\) => ([^\n\r{}]*submitInput\(\))\}/)?.[1];
  const key = bubble.match(/  function onKey\([^\n]+\n[\s\S]+?\n  \}/)?.[0];
  assert.ok(enter);
  assert.ok(key);

  for (const duo of [false, true]) {
    let submitted = 0;
    const actions: { type: string }[] = [];
    const onEnter = new Function("chatEnterSends", "submitInput", "return (e) => " + enter)(
      chatEnterSends, () => submitted++,
    ) as (e: CompositionKey) => void;
    const onKey = new Function("view", "chatKeyBelongsToIme", "fromBubble", "alive", stripTypeScriptTypes(key) + "\nreturn onKey;")(
      { kind: "input", duo }, chatKeyBelongsToIme, (action: { type: string }) => actions.push(action), () => {},
    ) as (e: CompositionKey) => void;
    for (const [isComposing, keyCode] of [[true, 13], [false, 229]] as const) {
      onEnter({ key: "Enter", isComposing, keyCode });
      onKey({ key: "Escape", isComposing, keyCode });
    }
    assert.equal(submitted, 0);
    assert.deepEqual(actions, []);
    onEnter({ key: "Enter", isComposing: false, keyCode: 13 });
    onKey({ key: "Escape", isComposing: false, keyCode: 27 });
    assert.equal(submitted, 1);
    assert.deepEqual(actions, [{ type: "close" }]);
  }
});

test("closing the chat without compositionend resets the draft mirror for the next chat", () => {
  const receive = bubble.match(/listen<BubbleView>\("bubble-view", \(e\) => \{([\s\S]+?)\n        \}\)/)?.[1];
  assert.ok(receive);
  const run = new Function("views", "let composingField = true, view; for (const next of views) { const e = { payload: next };" + receive + "} return composingField;") as (views: { kind: string }[]) => boolean;
  assert.equal(run([{ kind: "chat" }]), true, "a chat refresh preserves a current composition");
  assert.equal(run([{ kind: "none" }, { kind: "chat" }]), false, "the next draft can be reported");
});

test("Codex on #29: a close that never got compositionend leaves no old composition behind: at the next opening a plain Enter sends and the held return goes in once", async () => {
  const { HeldReturns, RestoreInbox } = await import("./entry.ts");
  const page = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const pick = (name: string) => { const a = page.indexOf(`  function ${name}(`); assert.ok(a > 0, name); return page.slice(a, page.indexOf("\n  }\n", a) + 4); };
  const focusLine = page.split("\n").find((l) => l.trim().startsWith("const onFocus = "))!;
  const code = stripTypeScriptTypes(pick("resetAtClose") + pick("onKey") + focusLine);
  const sent: string[] = [], acks: string[] = [], reports: boolean[] = [];
  const inbox = new RestoreInbox();
  const env: Record<string, unknown> = {
    composing: true, draft: "typed ti", settledDraft: "typed ", chatKeyBelongsToIme, mentions: [], slash: [], recallIdx: -1, pawsMode: "chat",
    reportComposition: (a: boolean) => reports.push(a), focusInput: () => {}, send: () => sent.push(env.draft as string), chatEnterSends,
  };
  env.returnsHeld = new HeldReturns((id, text) => { env.draft = inbox.apply(env.draft as string, id, text).draft; acks.push(id); });
  (env.returnsHeld as InstanceType<typeof HeldReturns>).arrive(true, "r1", "alpha");
  env.boxGen = 0;
  const api = new Function("env", `with (env) { ${code}; return { resetAtClose, onKey, onFocus }; }`)(env);
  const enter = () => api.onKey({ key: "Enter", isComposing: false, keyCode: 13, shiftKey: false, preventDefault: () => {} });
  api.onFocus(); // an ordinary blur and refocus keeps the composition
  assert.equal(env.composing, true);
  assert.equal(env.draft, "typed ti");
  api.resetAtClose(1); // the close; no compositionend ever comes
  api.resetAtClose(1);
  api.onFocus();
  assert.deepEqual(reports, [true, false, false], "the old flag is not reported again");
  assert.equal(env.draft, "typed \nalpha", "the settled draft and the return, never the candidate");
  assert.deepEqual(acks, ["r1"]);
  enter();
  assert.deepEqual(sent, ["typed \nalpha"]);
  assert.ok(page.includes('listen<number>("chatbox-reset", (e) => resetAtClose(e.payload))'));
});

test("Codex on #29: the reset of a close a reopening beat, arriving late, clears nothing", () => {
  const page = readFileSync(new URL("../routes/chatbox/+page.svelte", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const a = page.indexOf("  function resetAtClose(");
  const code = stripTypeScriptTypes(page.slice(a, page.indexOf("\n  }\n", a) + 4));
  const shown = /listen<number>\("chatbox-shown", \(e\) => \{ (boxGen = e\.payload;) \}\)/.exec(page);
  const env: Record<string, unknown> = { boxGen: 0, composing: true, draft: "old ti", settledDraft: "old ", reportComposition: () => {}, returnsHeld: { settled: () => {} } };
  const api = new Function("env", `with (env) { ${code}; return { resetAtClose }; }`)(env);
  if (shown) env.boxGen = 5; // reopened: the box's newer generation
  api.resetAtClose(4);
  assert.deepEqual([env.composing, env.draft], [true, "old ti"], "the newer composition stays");
  assert.ok(shown, "the page learns the generation of each showing");
  api.resetAtClose(5);
  assert.deepEqual([env.composing, env.draft], [false, "old "]);
});
