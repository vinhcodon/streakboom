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
