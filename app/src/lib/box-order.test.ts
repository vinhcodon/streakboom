// ADR-0203 (Codex on #29, 2026-12-24): the orders in which the box pages, the program and the pet page can be heard. The real BoxMirror, Restorer,
// RestoreInbox and the pet page's own handlers (`boxEvents`, `boxSend`, `loseDraft`). Every order keeps each sender's own sequence; the rules are checked
// after every step, and at the end each text is in exactly one place. The program hands its own words to the pet page in order; a box page's words go through
// asynchronous commands, so one page's are delivered here in any order.
// Chosen limit, not a gap (ADR-0203): a loss heard while a page's newest draft or first ready is still on its way saves only what was heard with a known
// window; the rest is lost. It needs a crash within the time a message takes, like a word still being composed (ADR-0167 decision 2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { BoxMirror, Restorer, RestoreInbox, answerIdle, boxEvents, boxSend, loseDraft } from "./entry.ts";

const IDLE = { pending: false, inviting: false, returns: false };
/** A message on its way; `tag` says everything it carries, so that two worlds in the same state can be told to be the same. */
type Msg = (() => void) & { tag: string };
const msg = (tag: string, run: () => void): Msg => Object.assign(run, { tag });

class BoxPage {
  inbox = new RestoreInbox();
  queue: Msg[] = [];
  id: string;
  win: number;
  seq = 0;
  field: string;
  constructor(id: string, win: number, field = "") { this.id = id; this.win = win; this.field = field; }
}

function world() {
  const mirror = new BoxMirror();
  let solo: { id: string; text: string }[] = [];
  const toPage: { page: string; id: string; text: string }[] = [];
  const restorer = new Restorer(boxSend(mirror, (m) => { toPage.push(m); return Promise.resolve(); }), (l) => (solo = l));
  const entry = { newest: 0, visits: 0 };
  const box = boxEvents(mirror, restorer, { lostVisit: () => { entry.visits++; loseDraft(mirror, restorer, []); }, newestEntry: () => entry.newest, reloaded: () => {}, show: () => {} });
  const newEntry = () => { entry.newest++; restorer.boxUsed(); };
  const ended = new Set<string>(); // the pages the pet page has been told, or shown by a newer window, to be gone
  const pages: BoxPage[] = [];
  const goneBelow = (win: number) => { for (const p of pages) if (p.win < win) ended.add(p.id); };
  const gone = (win: number) => { for (const p of pages) if (p.win === win) ended.add(p.id); };
  const know = (p: BoxPage) => { if (!pages.includes(p)) pages.push(p); };
  const said = (p: BoxPage) => ({ page: p.id, seq: ++p.seq, draft: p.field, applied: p.inbox.ids() });
  const pet = {
    ready(p: BoxPage) {
      know(p);
      const m = { ...said(p), win: p.win };
      return msg(`ready ${JSON.stringify(m)}`, () => { if (box.ready(m)) goneBelow(p.win); });
    },
    draft(p: BoxPage) { const m = said(p); return msg(`draft ${JSON.stringify(m)}`, () => box.draft(m)); },
    restored(p: BoxPage, id: string) { const m = { ...said(p), id }; return msg(`restored ${JSON.stringify(m)}`, () => { box.restored(m); }); },
    /** Published now: it says the newest entry there is now. */
    lost(win: number, late: boolean) {
      const published = entry.newest;
      return msg(`lost ${win} ${late} ${published}`, () => {
        const before = entry.visits;
        box.lost({ win, late, entry: published });
        assert.ok(entry.visits === before || entry.newest === published, "a loss ended an entry begun after it was published");
        gone(win);
      });
    },
    /** The program's own word that the window's page was loaded again. */
    loadedAgain(win: number) {
      const published = entry.newest;
      return msg(`loaded again ${win} ${published}`, () => { box.loadedAgain({ win, entry: published }); gone(win); });
    },
    retired(win: number) { return msg(`retired ${win}`, () => { box.retired({ win }); gone(win); }); },
    kept(ask: number) { return msg(`kept ${ask}`, () => box.idleKept({ ask })); },
  };
  /** The page hears a return: its own it applies (its field and what it then says), another page's it leaves alone. */
  const take = (p: BoxPage, at: number) => {
    const [m] = toPage.splice(at, 1);
    if (m.page !== p.id) return;
    const r = p.inbox.apply(p.field, m.id, m.text);
    if (r.applied) p.field = r.draft;
    p.queue.push(pet.draft(p), pet.restored(p, m.id));
  };
  /** The rules that hold at every moment. */
  const check = (texts: string[], name: string) => {
    for (const p of pages) if (ended.has(p.id)) assert.equal(mirror.isCurrent(p.id), false, `${name}: the ended ${p.id} is current`);
    const returns = restorer.waiting().map((x) => x.text).join("|");
    for (const t of texts) assert.ok(returns.split(t).length <= 2, `${name}: "${t}" is in two returns: ${returns}`);
  };
  /** Everything the pet page holds and everything on its way to a box page. */
  const state = () => JSON.stringify([mirror, restorer, toPage, solo, [...ended], entry], (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v));
  /** At the end each text is in exactly one place: the living box's field, the bubble's returns, or a return still waiting. */
  const exactlyOnce = (field: string, texts: string[], name: string) => {
    const waiting = restorer.waiting().filter((x) => !solo.some((s) => s.id === x.id));
    const places = [field, ...solo.map((s) => s.text), ...waiting.map((x) => x.text)].join("|");
    for (const t of texts) assert.equal(places.split(t).length - 1, 1, `${name}: "${t}" in ${JSON.stringify(places)}`);
  };
  return { mirror, restorer, box, pet, take, toPage, check, state, exactlyOnce, newEntry, entry };
}

type Run = { steps: () => (() => void)[]; key: () => string; check: (name: string) => void; end: (name: string) => void };
/** All the orders: `build` makes a fresh world and the choices open at each step. A state met before has had all its continuations tried already, so every
 *  order is checked while each state is walked once. Returns how many end states were judged. */
function every(build: () => Run, limit = 100_000): number {
  const seen = new Set<string>();
  let ends = 0;
  const walk = (path: number[]) => {
    const run = build();
    for (const i of path) run.steps()[i]();
    run.check(path.join(","));
    const key = run.key();
    if (seen.has(key)) return;
    seen.add(key);
    assert.ok(seen.size < limit, "too many states");
    const open = run.steps().length;
    if (open === 0) { ends++; run.end(path.join(",")); return; }
    for (let i = 0; i < open; i++) walk([...path, i]);
  };
  walk([]);
  return ends;
}
const tags = (...queues: Msg[][]) => queues.map((q) => q.map((m) => m.tag));
/** The program's words: in their order. */
const next = (s: (() => void)[], q: Msg[]) => { if (q.length) s.push(() => q.shift()!()); };
/** A box page's words: any of them next, when `swapped`; else in their order. */
const any = (s: (() => void)[], q: Msg[], swapped = true) => { if (!swapped) next(s, q); else q.forEach((_, i) => s.push(() => q.splice(i, 1)[0]())); };

// S1, S4 and S5: a box lost and built again; `repeats`: the old ready and the end are heard again, also after an entry has started on the new window.
// Left out to keep the walk cheap: the pages' words are swapped only without repeats; with repeats each page is heard in its own order.
test("a box lost and built again, one return and one draft: in every order each text is in exactly one place, and the old window never comes back", () => {
  let orders = 0;
  for (const repeats of [false, true]) {
    orders += every(() => {
      const w = world();
      const one = new BoxPage("p1", 1, "typed"), two = new BoxPage("p2", 2);
      w.pet.ready(one)();
      w.restorer.give(["returned"]);
      let dead = false, built = false, ended = false, entered = false;
      const native: Msg[] = [];
      const steps = () => {
        const s: (() => void)[] = [];
        // the old page: takes the return while it lives; what it has said is still heard after it is gone
        const mine = w.toPage.findIndex((m) => m.page === "p1");
        if (!dead && mine >= 0) s.push(() => w.take(one, mine));
        any(s, one.queue, !repeats);
        if (!dead) s.push(() => { dead = true; if (repeats) one.queue.push(w.pet.ready(one)); });
        if (dead && !built) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
        // the program hears of the end before or after it has built the next window
        if (dead && !ended) s.push(() => { ended = true; native.push(w.pet.lost(1, built)); if (repeats) native.push(w.pet.lost(1, built), w.pet.retired(1)); });
        next(s, native);
        any(s, two.queue, !repeats);
        if (!entered) s.push(() => { entered = true; w.newEntry(); });
        const theirs = w.toPage.findIndex((m) => m.page === "p2");
        if (built && theirs >= 0) s.push(() => w.take(two, theirs));
        return s;
      };
      const key = () => JSON.stringify([w.state(), one.field, one.inbox.ids(), two.field, two.inbox.ids(), dead, built, ended, entered, one.seq, two.seq, tags(one.queue, two.queue, native)]);
      return { steps, key, check: (name) => w.check(["typed", "returned"], name), end: (name) => {
        assert.equal(w.mirror.isCurrent("p2"), true, name);
        assert.equal(w.mirror.retiring(), false, name);
        w.exactlyOnce(two.field, ["typed", "returned"], name);
      } };
    });
  }
  assert.ok(orders > 0, `${orders}`);
});

test("a box asked, then kept, retired or nothing heard, with a return made meanwhile: in every order a waiting return means no, no fence stays on a living window and the text is in one place", () => {
  let refused = 0;
  for (const outcome of ["kept", "retired", "silent"] as const) for (const reloads of [false, true]) {
    every(() => {
      const w = world();
      const one = new BoxPage("p1", 1), two = new BoxPage("p2", 2), again1 = new BoxPage("p1b", 1);
      w.pet.ready(one)();
      let reloaded = false, entered = false;
      let asked = false, decided = false, given = false, built = false, yes = false, retiring = false;
      const native: Msg[] = [];
      const again = [w.pet.ready(one)]; // the page's ready said a second time, at any moment
      const steps = () => {
        const s: (() => void)[] = [];
        if (!asked) s.push(() => {
          asked = true;
          const waiting = w.restorer.waitsForBox();
          yes = w.box.idleAsk({ ask: 7, win: 1 }, { pending: false, inviting: false });
          if (waiting) { assert.equal(yes, false, "a waiting return: no"); refused++; }
        });
        // the program retires only on a yes
        // "silent": after a yes neither word comes
        if (asked && !decided && !(yes && outcome === "silent")) s.push(() => { decided = true; retiring = yes && outcome === "retired"; native.push(retiring ? w.pet.retired(1) : w.pet.kept(7)); });
        if (!given) s.push(() => { given = true; w.restorer.give(["carried"]); });
        next(s, again);
        // window 1's page is loaded again at any moment: the window ends (the program says so too), and an entry may then take returns for a box again
        if (reloads && !reloaded && !built) s.push(() => { reloaded = true; again1.queue.push(w.pet.ready(again1)); native.push(w.pet.loadedAgain(1)); });
        any(s, again1.queue);
        if (reloaded && !entered) s.push(() => { entered = true; w.newEntry(); });
        if (!built && (retiring || (reloaded && !native.length))) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
        next(s, native);
        any(s, two.queue);
        any(s, one.queue);
        const living = built ? two : reloaded ? again1 : one;
        const at = w.toPage.findIndex((m) => m.page === living.id);
        if (at >= 0 && (!retiring || built)) s.push(() => w.take(living, at));
        return s;
      };
      const key = () => JSON.stringify([w.state(), one.field, one.inbox.ids(), two.field, two.inbox.ids(), asked, decided, given, built, yes, retiring, reloaded, entered, one.seq, two.seq, again1.seq, again1.field, again1.inbox.ids(), again.length, tags(one.queue, two.queue, again1.queue, native)]);
      return { steps, key, check: (name) => w.check(["carried"], name), end: (name) => {
        const living = retiring || reloaded ? two : one;
        assert.ok(w.mirror.isCurrent(living.id), `${outcome} ${name}`);
        if (yes && outcome === "silent" && !reloaded) { // the fence stays, the return waits, and nothing was sent to the window
          assert.equal(w.mirror.retiring(), true, name);
          assert.equal(one.field + again1.field, "", name);
          assert.equal(w.toPage.length, 0, name);
          w.exactlyOnce("", ["carried"], `${outcome} ${name}`);
          return;
        }
        assert.equal(w.mirror.retiring(), false, `${outcome} ${name}`);
        w.exactlyOnce(living.field, ["carried"], `${outcome} ${name}`);
      } };
    });
  }
  assert.ok(refused > 0, "the order with the return before the question was walked");
});

test("S7: the box's page is loaded again in its window: in every order the window ends, the typed text is in one place and neither page comes back", () => {
  let orders = 0;
  for (const late of [false, true]) orders += every(() => {
    const w = world();
    // a page whose first word is still on its way has had nothing typed in it
    const texts = late ? ["returned"] : ["typed", "returned"];
    const one = new BoxPage("p1", 1, late ? "" : "typed"), again = new BoxPage("p1b", 1), two = new BoxPage("p2", 2);
    if (late) one.queue.push(w.pet.ready(one)); else w.pet.ready(one)();
    w.restorer.give(["returned"]);
    let dead = false, built = false;
    const native: Msg[] = [];
    const steps = () => {
      const s: (() => void)[] = [];
      // whatever is on its way is heard by the page that is there then
      const at = w.toPage.findIndex((m) => built ? m.page === "p2" : true);
      if (at >= 0) s.push(() => w.take(built ? two : dead ? again : one, at));
      any(s, one.queue);
      if (!dead) s.push(() => { dead = true; again.queue.push(w.pet.ready(again)); one.queue.push(w.pet.ready(one), w.pet.draft(one)); native.push(w.pet.loadedAgain(1)); });
      any(s, again.queue);
      next(s, native);
      // the next showing builds a new window, after the program ended the old one
      if (dead && !built && !native.length) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
      any(s, two.queue);
      return s;
    };
    const key = () => JSON.stringify([w.state(), one.field, again.field, two.field, two.inbox.ids(), dead, built, one.seq, again.seq, two.seq, tags(one.queue, again.queue, two.queue, native)]);
    return { steps, key, check: (name) => w.check(texts, name), end: (name) => {
      assert.equal(w.mirror.isCurrent("p1"), false, name);
      assert.equal(w.mirror.isCurrent("p1b"), false, name);
      w.exactlyOnce(two.field, texts, name);
    } };
  });
  assert.ok(orders > 0, `${orders}`);
});

test("the second page of a window is heard first: neither is the box, and the first page's words come back once", () => {
  const w = world();
  const one = new BoxPage("p1", 1, "typed"), again = new BoxPage("p1b", 1), two = new BoxPage("p2", 2);
  const first = w.pet.ready(one), second = w.pet.ready(again);
  second();
  first();
  assert.equal(w.mirror.isCurrent("p1"), false);
  assert.equal(w.mirror.isCurrent("p1b"), false);
  w.pet.loadedAgain(1)();
  w.pet.ready(two)();
  while (w.toPage.length) w.take(two, 0);
  while (two.queue.length) two.queue.shift()!();
  w.exactlyOnce(two.field, ["typed"], "reverse ready order");
});

// Codex on b7a83ac: what the person did in a box page carries its page and window.
const action = (p: BoxPage, type: string, text?: string) => ({ type, text, page: p.id, win: p.win, seq: ++p.seq, applied: p.inbox.ids() });

test("a clear from a reloaded window, heard after its replacement is there, is not done; the replacement's own is", () => {
  const w = world();
  const one = new BoxPage("p1", 1), two = new BoxPage("p2", 2);
  w.pet.ready(one)();
  const clear = action(one, "clear");
  assert.equal(w.box.composing({ page: "p1", win: 1 }), true);
  w.pet.loadedAgain(1)();
  w.pet.ready(two)();
  assert.equal(w.box.action(clear), false);
  assert.equal(w.box.composing({ page: "p1", win: 1 }), false);
  assert.equal(w.box.action(action(two, "clear")), true);
});

test("an action before the ready of its window is heard counts; one from a second page of a known window does not", () => {
  const w = world();
  const one = new BoxPage("p1", 1), other = new BoxPage("p1b", 1);
  assert.equal(w.box.action(action(one, "clear")), true);
  w.pet.ready(one)();
  assert.equal(w.box.action(action(other, "command")), false);
});

test("a send against a loss of its window, in every order with the emptied field: the text is there once, sent or given back", () => {
  let orders = 0, sent = 0, back = 0;
  orders += every(() => {
    const w = world();
    const one = new BoxPage("p1", 1, "hello"), two = new BoxPage("p2", 2);
    w.pet.ready(one)();
    const talk: string[] = [];
    const m = action(one, "send", "hello");
    one.field = "";
    one.queue.push(msg("send", () => { if (w.box.action(m)) { talk.push(m.text!); sent++; } else back++; }), w.pet.draft(one));
    let lost = false, built = false;
    const steps = () => {
      const s: (() => void)[] = [];
      any(s, one.queue);
      if (!lost) s.push(() => { lost = true; w.pet.lost(1, false)(); });
      if (lost && !built) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
      any(s, two.queue);
      const at = w.toPage.findIndex((x) => x.page === "p2");
      if (built && at >= 0) s.push(() => w.take(two, at));
      return s;
    };
    const key = () => JSON.stringify([w.state(), talk, two.field, two.inbox.ids(), lost, built, two.seq, tags(one.queue, two.queue)]);
    return { steps, key, check: (name) => w.check(["hello"], name), end: (name) => w.exactlyOnce([two.field, ...talk].join("|"), ["hello"], name) };
  });
  assert.ok(orders > 0 && sent > 0 && back > 0, `${orders} ${sent} ${back}`);
});

test("C3: the last keystroke's report still on its way at the loss: the whole text comes back, not the part beside it; a later send is its own message", () => {
  const w = world();
  const one = new BoxPage("p1", 1, "hell");
  w.pet.ready(one)();
  w.pet.lost(1, false)();
  assert.equal(w.box.action(action(one, "send", "hello")), false);
  assert.deepEqual(w.restorer.waiting().map((x) => x.text), ["hello"]);
  assert.equal(w.box.action(action(one, "send", "hello again")), false);
  assert.deepEqual(w.restorer.waiting().map((x) => x.text), ["hello", "hello again"]);
});

test("Codex's control: a text removed on purpose stays removed when an older report with it is heard later, then a loss", () => {
  const w = world();
  const one = new BoxPage("p1", 1, "unwanted");
  w.pet.ready(one)();
  const older = w.pet.draft(one);
  one.field = "";
  w.pet.draft(one)();
  older();
  w.pet.lost(1, false)();
  assert.equal(w.restorer.waiting().length, 0, "nothing comes back");
});

test("S8: a pet page that knows nothing yet (loaded again): it says no, holds a return until a box page is ready, and takes an early loss", () => {
  const w = world();
  const one = new BoxPage("p1", 1);
  assert.equal(w.box.idleAsk({ ask: 3, win: 1 }, { pending: false, inviting: false }), false);
  w.restorer.give(["carried"]);
  w.box.restored({ page: "p1", id: "r9", draft: "old", applied: [] });
  assert.equal(w.toPage.length, 0);
  w.pet.ready(one)();
  w.take(one, 0);
  while (one.queue.length) one.queue.shift()!();
  w.exactlyOnce(one.field, ["carried"], "S8");
  const lost = world();
  lost.box.lost({ win: 1, late: false });
  lost.box.ready({ page: "p1", win: 1, draft: "", applied: [] });
  assert.equal(lost.mirror.isCurrent("p1"), false, "a window already ended");
});

test("Codex 1: ready, retired, then a late ready of the same window: the retired page does not come back", () => {
  const m = new BoxMirror();
  m.arrive("p1", 1);
  m.retired(1);
  m.arrive("p1", 1);
  assert.equal(m.isCurrent("p1"), false);
});

test("Codex 2: ready, a yes to the idle question, then ready again: the fence stays until the program's word", () => {
  const m = new BoxMirror();
  m.arrive("p1", 1);
  m.draft("p1", "");
  assert.equal(answerIdle(m, 1, 1, IDLE), true);
  m.arrive("p1", 1);
  assert.equal(m.retiring(), true);
});

test("Codex 3: the old page had applied the return, the new window is ready, then the old loss: the words are there once", () => {
  const w = world();
  const one = new BoxPage("p1", 1, "draft"), two = new BoxPage("p2", 2);
  w.pet.ready(one)();
  w.restorer.give(["returned"]);
  w.take(one, 0);
  one.queue.shift()!(); // the draft that holds it is heard, the acknowledgement is not yet
  w.pet.ready(two)();
  w.pet.lost(1, true)();
  while (w.toPage.length) w.take(two, 0);
  while (two.queue.length) two.queue.shift()!();
  w.exactlyOnce(two.field, ["draft", "returned"], "Codex 3");
});

test("a yes, then the page is loaded again in its window: nothing is sent to it, so the retirement takes no words", () => {
  const w = world();
  const one = new BoxPage("p1", 1), again = new BoxPage("p1b", 1), two = new BoxPage("p2", 2);
  w.pet.ready(one)();
  assert.equal(w.box.idleAsk({ ask: 1, win: 1 }, { pending: false, inviting: false }), true);
  w.pet.ready(again)();
  w.restorer.boxUsed();
  w.restorer.give(["carried"]);
  assert.equal(w.toPage.length, 0, "held: the window may be on its way out");
  w.pet.retired(1)();
  w.pet.ready(two)();
  w.take(two, 0);
  while (two.queue.length) two.queue.shift()!();
  w.exactlyOnce(two.field, ["carried"], "yes, reload, retired");
});

test("Codex 4: an old loss heard after a newer entry has begun does not end it, and the draft still comes back once", () => {
  const w = world();
  const one = new BoxPage("p1", 1, "typed"), two = new BoxPage("p2", 2);
  w.pet.ready(one)();
  const loss = w.pet.lost(1, false);
  w.newEntry();
  loss();
  assert.equal(w.entry.visits, 0);
  w.pet.ready(two)();
  while (w.toPage.length) w.take(two, 0);
  while (two.queue.length) two.queue.shift()!();
  w.exactlyOnce(two.field, ["typed"], "Codex 4");
});

test("Codex 6: an older empty draft heard after the acknowledgement does not erase what a loss must recover", () => {
  const w = world();
  const one = new BoxPage("p1", 1);
  w.pet.ready(one)();
  const older = w.pet.draft(one);
  w.restorer.give(["returned"]);
  w.take(one, 0);
  while (one.queue.length) one.queue.shift()!();
  older();
  w.pet.lost(1, false)();
  w.exactlyOnce("", ["returned"], "Codex 6");
});

test("a page types after its ready was sent: in either order of hearing the two, a loss gives the words back", () => {
  const orders = every(() => {
    const w = world();
    const one = new BoxPage("p1", 1), two = new BoxPage("p2", 2);
    one.queue.push(w.pet.ready(one));
    one.field = "hi";
    one.queue.push(w.pet.draft(one));
    let lost = false, built = false;
    const steps = () => {
      const s: (() => void)[] = [];
      any(s, one.queue);
      if (!one.queue.length && !lost) s.push(() => { lost = true; w.pet.lost(1, false)(); });
      if (lost && !built) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
      any(s, two.queue);
      const at = w.toPage.findIndex((m) => m.page === "p2");
      if (built && at >= 0) s.push(() => w.take(two, at));
      return s;
    };
    const key = () => JSON.stringify([w.state(), two.field, two.inbox.ids(), lost, built, one.seq, two.seq, tags(one.queue, two.queue)]);
    return { steps, key, check: (name) => w.check(["hi"], name), end: (name) => w.exactlyOnce(two.field, ["hi"], name) };
  });
  assert.ok(orders > 0, `${orders}`);
});

test("a second page heard only by its draft before its ready: its words are taken with the window", () => {
  const m = new BoxMirror();
  m.arrive("p1", 1);
  m.draft("p1b", "typed early", [], 2);
  assert.equal(m.arrive("p1b", 1), "reload");
  assert.equal(m.destroyed(1), "nothing", "the program's word after it changes nothing");
  assert.equal(m.take().draft, "typed early");
});
