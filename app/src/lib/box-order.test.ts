// ADR-0203 (Codex on #29, 2026-12-24): the orders in which the two box pages, the program and the pet page can be heard. The real BoxMirror, Restorer and
// RestoreInbox; the pet page's handlers as +page.svelte has them (entry.test.ts holds the source to that). Every order keeps each sender's own sequence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BoxMirror, Restorer, RestoreInbox, answerIdle } from "./entry.ts";

const IDLE = { pending: false, inviting: false, returns: false };
/** A message on its way; `tag` says everything it carries, so that two worlds in the same state can be told to be the same. */
type Msg = (() => void) & { tag: string };
const msg = (tag: string, run: () => void): Msg => Object.assign(run, { tag });

function world() {
  const mirror = new BoxMirror();
  let solo: { id: string; text: string }[] = [];
  const toPage: { win: number; id: string; text: string }[] = [];
  const restorer = new Restorer((id, text) => {
    if (!mirror.takesReturns()) return Promise.reject(new Error("held"));
    toPage.push({ win: mirror.window(), id, text });
    return Promise.resolve();
  }, (l) => (solo = l));
  const lostVisit = () => { const l = mirror.take(); restorer.loseBox([l.draft], l.applied); };
  const pet = {
    ready(page: BoxPage) {
      const applied = page.inbox.ids(), field = page.field;
      return msg(`ready ${page.id} ${field} ${applied}`, () => {
        const a = mirror.arrive(page.id, page.win);
        if (a === "stale" || a === "same") return;
        if (a === "reload") { lostVisit(); return; }
        if (a === "replaced") { const old = mirror.take(); restorer.recover(old.draft, old.applied); }
        mirror.draft(page.id, field, applied);
        restorer.retry();
      });
    },
    draft(page: BoxPage) { const field = page.field, applied = page.inbox.ids(); return msg(`draft ${page.id} ${field} ${applied}`, () => mirror.draft(page.id, field, applied)); },
    restored(page: BoxPage, id: string) {
      const field = page.field, applied = page.inbox.ids();
      return msg(`restored ${page.id} ${id} ${field} ${applied}`, () => { if (!mirror.isCurrent(page.id)) return; mirror.draft(page.id, field, applied); restorer.acked(id, "box"); });
    },
    lost(win: number, late: boolean) {
      return msg(`lost ${win} ${late}`, () => {
        const what = mirror.destroyed(win, late);
        if (what === "visit") lostVisit();
        else if (what === "words") { const old = mirror.take(); restorer.recover(old.draft, old.applied); }
      });
    },
    retired(win: number) { return msg(`retired ${win}`, () => mirror.retired(win)); },
    kept(ask: number) { return msg(`kept ${ask}`, () => { if (mirror.lift(ask)) restorer.retry(); }); },
  };
  /** Everything the pet page holds and everything on its way to a box page. */
  const state = () => JSON.stringify([mirror, restorer, toPage, solo], (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v));
  return { mirror, restorer, pet, toPage, solo: () => solo, state };
}
type World = ReturnType<typeof world>;

class BoxPage {
  inbox = new RestoreInbox();
  queue: Msg[] = [];
  alive = true;
  id: string;
  win: number;
  field: string;
  constructor(id: string, win: number, field = "") { this.id = id; this.win = win; this.field = field; }
  /** The page takes a return meant for its window: its field and what it then says. */
  take(w: World, at: number) {
    const [m] = w.toPage.splice(at, 1);
    const r = this.inbox.apply(this.field, m.id, m.text);
    if (r.applied) this.field = r.draft;
    this.queue.push(w.pet.draft(this), w.pet.restored(this, m.id));
  }
}

/** All the orders: `build` makes a fresh world and the choices open at each step. A state met before has had all its continuations tried already, so every
 *  order's outcome is checked while each state is walked once. Returns how many end states were judged. */
function every(build: () => { steps: () => (() => void)[]; key: () => string; end: (name: string) => void }, limit = 100_000): number {
  const seen = new Set<string>();
  let ends = 0;
  const walk = (path: number[]) => {
    const run = build();
    for (const i of path) run.steps()[i]();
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

const count = (where: string, text: string) => where.split(text).length - 1;
function exactlyOnce(w: World, field: string, texts: string[], name: string) {
  const places = [field, ...w.solo().map((s) => s.text), ...w.restorer.waiting().filter((x) => !w.solo().some((s) => s.id === x.id)).map((x) => x.text)].join("|");
  for (const t of texts) assert.equal(count(places, t), 1, `${name}: "${t}" in ${JSON.stringify(places)}`);
}

test("a box lost and built again, one return and one draft: in every order each text is in exactly one place, and the old window never comes back", () => {
  let orders = 0;
  for (const repeats of [false, true]) {
    orders += every(() => {
      const w = world();
      const one = new BoxPage("p1", 1, "typed"), two = new BoxPage("p2", 2);
      w.pet.ready(one)();
      w.restorer.give(["returned"]);
      let dead = false, built = false;
      const native: Msg[] = [];
      let ended = false;
      const steps = () => {
        const s: (() => void)[] = [];
        // the old page: takes the return while it lives; what it has said is still heard after it is gone
        const mine = w.toPage.findIndex((m) => m.win === 1);
        if (!dead && mine >= 0) s.push(() => one.take(w, mine));
        if (one.queue.length) s.push(() => one.queue.shift()!());
        if (!dead) s.push(() => { dead = true; if (repeats) one.queue.push(w.pet.ready(one)); });
        if (dead && !built) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
        // the program hears of the end before or after it has built the next window
        if (dead && !ended) s.push(() => { ended = true; native.push(w.pet.lost(1, built)); if (repeats) native.push(w.pet.lost(1, built)); });
        if (native.length) s.push(() => native.shift()!());
        if (two.queue.length) s.push(() => two.queue.shift()!());
        const theirs = w.toPage.findIndex((m) => m.win === 2);
        if (built && theirs >= 0) s.push(() => two.take(w, theirs));
        return s;
      };
      const key = () => JSON.stringify([w.state(), one.field, one.inbox.ids(), two.field, two.inbox.ids(), dead, built, ended, [one.queue, two.queue, native].map((q) => q.map((m) => m.tag))]);
      return { steps, key, end: (name) => {
        assert.equal(w.mirror.isCurrent("p1"), false, name);
        assert.equal(w.mirror.isCurrent("p2"), true, name);
        assert.equal(w.mirror.retiring(), false, name);
        exactlyOnce(w, two.field, ["typed", "returned"], name);
      } };
    });
  }
  assert.ok(orders > 0, `${orders}`);
});

test("a box asked, then kept or retired, with a return made meanwhile: in every order no fence stays on a living window and the text is in one place", () => {
  let orders = 0;
  for (const outcome of ["kept", "retired"] as const) {
    orders += every(() => {
      const w = world();
      const one = new BoxPage("p1", 1), two = new BoxPage("p2", 2);
      w.pet.ready(one)();
      let asked = false, decided = false, given = false, built = false;
      const native: Msg[] = [];
      const again = [w.pet.ready(one)]; // the page's ready said a second time, at any moment
      const steps = () => {
        const s: (() => void)[] = [];
        if (!asked) s.push(() => { asked = true; answerIdle(w.mirror, 7, 1, IDLE); });
        if (asked && !decided) s.push(() => { decided = true; native.push(outcome === "kept" ? w.pet.kept(7) : w.pet.retired(1)); });
        if (!given) s.push(() => { given = true; w.restorer.give(["carried"]); });
        if (again.length) s.push(() => again.shift()!());
        if (outcome === "retired" && decided && !built) s.push(() => { built = true; two.queue.push(w.pet.ready(two)); });
        if (native.length) s.push(() => native.shift()!());
        if (two.queue.length) s.push(() => two.queue.shift()!());
        if (one.queue.length) s.push(() => one.queue.shift()!());
        const at = w.toPage.findIndex((m) => m.win === (outcome === "kept" ? 1 : 2));
        if (at >= 0 && (outcome === "kept" || built)) s.push(() => (outcome === "kept" ? one : two).take(w, at));
        return s;
      };
      const key = () => JSON.stringify([w.state(), one.field, one.inbox.ids(), two.field, two.inbox.ids(), asked, decided, given, built, again.length, [one.queue, two.queue, native].map((q) => q.map((m) => m.tag))]);
      return { steps, key, end: (name) => {
        const living = outcome === "kept" ? one : two;
        assert.ok(w.mirror.isCurrent(living.id), `${outcome} ${name}`);
        assert.equal(w.mirror.retiring(), false, `${outcome} ${name}`);
        exactlyOnce(w, living.field, ["carried"], `${outcome} ${name}`);
      } };
    });
  }
  assert.ok(orders > 0, `${orders}`);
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
  one.take(w, 0);
  one.queue.shift()!(); // the draft that holds it is heard, the acknowledgement is not yet
  w.pet.ready(two)();
  w.pet.lost(1, true)();
  while (w.toPage.some((m) => m.win === 2)) two.take(w, w.toPage.findIndex((m) => m.win === 2));
  while (two.queue.length) two.queue.shift()!();
  exactlyOnce(w, two.field, ["draft", "returned"], "Codex 3");
});
