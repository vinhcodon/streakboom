// Run with: node --test src/lib/invite.test.ts   The invite package's page-side helpers (ADR-0200 decisions 1, 2 and 7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { introducePawsOnce, pickLine } from "./invite.ts";
import { defaultMemory, parseMemory, type Memory } from "./memory.ts";
import { UI } from "./ui.ts";
import { typedCall, sendsPawsIn, trayPawsCommand, trayPawsLabel } from "./duo-command.ts";

test("pickLine: one of the lines, never the same twice in a row, and a single line may repeat", () => {
  const lines = ["a", "b", "c"];
  for (let i = 0; i < 50; i++) {
    const r = i / 50;
    assert.notEqual(pickLine(lines, "b", () => r), "b");
    assert.ok(lines.includes(pickLine(lines, null, () => r)));
  }
  assert.equal(pickLine(["only"], "only"), "only");
  assert.equal(pickLine([], null), "");
  assert.equal(pickLine(lines, null, () => 0.9999), "c", "the top of the range stays inside the list");
});

function harness(start: Partial<Memory> = {}, quiet = false) {
  let mem: Memory = { ...defaultMemory(), ...start };
  const ev: string[] = [];
  const d = {
    memory: () => mem, save: (m: Memory) => { mem = m; ev.push(`save ${m.pawsIntroduced}`); }, quiet: () => quiet,
    peakSays: (t: string) => { ev.push(`peak ${t}`); }, hint: (t: string) => { ev.push(`hint ${t}`); }, u: UI.vi,
  };
  return { d, ev, mem: () => mem };
}

test("introducePawsOnce: the first entry says Peak's line, then the hint, with the mark saved first; the second entry says nothing", async () => {
  const h = harness();
  assert.equal(await introducePawsOnce(h.d), true);
  assert.deepEqual(h.ev, ["save true", `peak ${UI.vi.pawsIntro}`, `hint ${UI.vi.pawsIntroHint}`]);
  assert.equal(h.mem().pawsIntroduced, true);
  assert.equal(await introducePawsOnce(h.d), false);
  assert.equal(h.ev.length, 3, "nothing more");
  assert.equal(parseMemory(JSON.stringify(h.mem())).pawsIntroduced, true, "the mark survives a save and a read");
});

test("introducePawsOnce: not in Quiet, and still due afterwards; not when already introduced", async () => {
  const q = harness({}, true);
  assert.equal(await introducePawsOnce(q.d), false);
  assert.deepEqual(q.ev, []);
  assert.equal(q.mem().pawsIntroduced, false, "still due");
  const done = harness({ pawsIntroduced: true });
  assert.equal(await introducePawsOnce(done.d), false);
  assert.deepEqual(done.ev, []);
});

test("C4's copy: every list the page picks from has lines in every language, and the tray's words reach the same commands as the typed ones", () => {
  for (const l of ["en", "vi", "ja"] as const) {
    const u = UI[l];
    assert.equal(u.pawsAccept.length, 3, `${l}: Peak's three accepting lines`);
    assert.equal(u.pawsFirst.length, 3, `${l}: Paws's three first lines`);
    assert.equal(u.pawsAlready.length, 2, `${l}: the two already-here lines`);
    for (const t of [...u.pawsAccept, ...u.pawsFirst, ...u.pawsAlready, u.pawsRowIn, u.pawsNotIn, u.pawsInviteFailed, u.pawsIntro, u.pawsIntroHint]) {
      assert.ok(t.trim().length > 0 && !/\p{Extended_Pictographic}/u.test(t), `${l}: ${t} (G10: no emoji)`);
    }
    assert.equal(trayPawsLabel(false, u), u.trayInvitePaws);
    assert.equal(trayPawsLabel(true, u), u.traySendPawsHome);
  }
  assert.deepEqual(trayPawsCommand(false), { target: "paws", act: "out" });
  assert.deepEqual(trayPawsCommand(true), { target: "paws", act: "in" });
  // the arrival row and the invite item never send Paws home (C4's copy sections 1 and 1a); "See Paws out" does, on purpose (the tray's words typed)
  for (const l of ["en", "vi", "ja"] as const) {
    for (const t of [UI[l].pawsRowIn, UI[l].trayInvitePaws]) assert.equal(sendsPawsIn(t), false, `${l}: "${t}" does not send Paws home`);
  }
  assert.equal(sendsPawsIn(UI.en.traySendPawsHome), true, "typing the English tray item sends Paws home");
  assert.equal(typedCall(UI.vi.pawsRowIn), false, "the arrival row is not a call");
});
