// The Live page (ADR-0209, proposed): C5's accepted curtain and day. Peak at the window; the light is
// that of the hour in Hanoi, from that date's sunrise and sunset; the curtain hangs, a gust fills it, and it falls again. When a gust comes
// is fixed by the date (live-day.js), and between gusts the hem, a small puff and a passing cloud (live-air.js), so everyone sees the same. Nothing to operate, and no word names a place or an hour. Peak sits by
// day, naps after noon and sleeps at night; someone watching sees the picture sink into the wall's blue and come back with the new pose. Rain and drizzle hang the curtain still; under cloud it
// still moves. Between gusts a picture is painted when the air says one is worth it. While the page is hidden nothing is asked for and no canvas is
// painted; a painting that was already asked for may be put on the page as it arrives.
// The room is there at once: the still painting of the hour (live-still.js), and the running picture comes in over it. With weather connected the
// painting waits a moment to hear whether the sky is dull, so that sun is not shown under cloud or rain.
// Reduced motion, no WebGL, WebGL lost or a picture of the room that does not come: that painting stays, and with reduced motion or without WebGL
// only it is fetched: the painter, its pictures and the weather are not.
// Everything painted is C5's one module (live-light.js); this file keeps the time, the weather and the pose. Beside them it hands over the true
// moon of the moment (live-moon.js) and, from the record, how hard it rains, the water on the pane, the fog, the cloud and the wind (ADR-0214).
import { GUST, gustAt, poseAt, roomTime, sunTimes } from "./live-day.js";
import { ROOM_DATA, ROOM_PICTURES, stillAt } from "./live-still.js";

const W = 1672, H = 941; // the painting
const FROM = 2, FRAME_MS = 32; // where in C5's round a gust begins (seconds); 30 pictures a second at most
const STILL_MS = 10_000; // the pose and the weather move on in steps of this
const DIE_MS = 8_000; // when rain comes the air dies down within this
const FOCUS_X = 0.33, FOCUS_Y = 0.62; // what stays in view when the frame is narrower, and how much of a height crop comes off the top
const MAX_CROP = 0.75; // never show less than this share of the height: a very low window gets the wall's colour at the sides

const scene = document.getElementById("live-canvas");
// the sky over the room: wet 0 to 1 is rain, sun 0 is an overcast day; much is how hard it rains, drops the water on the pane, cloud and speed
// (the wind, ten metres a second is 1) as the record says them. `goal` is what it is moving to
const sky = { wet: 0, streaks: 1, sun: 1, much: 0, drops: 0, fog: 0, cloud: 0, speed: 0.4 }, goal = { ...sky };
const RAIN = [[0, 0], [0.12, 0.36], [0.5, 0.7], [1, 1]]; // for each step of rain: its strength, and the water it leaves on the pane
let offset = 0, moved = false; // the preview moves them (live-dev.js, ?at= and ?weather=)
let asked = false; // the preview asked for a weather: the record then does not overrule it
let wake = () => {};
// listening from the first moment: the preview asks before the pictures have loaded
scene?.addEventListener("live:control", ({ detail }) => {
  if (detail.at !== undefined) offset = detail.at - Date.now();
  for (const k of Object.keys(sky)) if (detail[k] !== undefined) (sky[k] = goal[k] = detail[k]), (asked = true);
  moved = true; // another moment altogether: the pose is chosen again
  if (following) still();
  wake();
});
/* Where nothing can move, the painting of the hour in Hanoi stands in, and changes with the hour while the page stays open. */
// the wall as each painting of live-still.js has it (measured on the paintings, ADR-0209)
const WALLS = { "still-cloudy-day.webp": "#2c4a5f", "still-cloudy-late.webp": "#274156", "still-late-early.webp": "#284051", "still-late-end.webp": "#233a4d", "still-cloudy-nap.webp": "#2e4d61", "still-cloudy-dawn.webp": "#233c53", "still-cloudy-dusk.webp": "#1a2e46", "still-dusk.webp": "#1d314a", "still-night.webp": "#0e233e", "still-dark.webp": "#0e233e", "still-twilight.webp": "#253c54", "still.webp": "#243a4c", "still-day.webp": "#324f60", "still-nap.webp": "#385363" };
const FOLLOW_MS = 60_000, FADE_MS = 1100; // how often the hour is looked at; a painting's fade is done
const WEATHER_WAIT_MS = 1000; // how long the first painting and the running picture wait to hear of the weather
const STAND_WAIT_MS = 2000, SEEN_MS = 60; // how long the running picture waits for the painting to stand on the page; long enough to reach the screen
const PAINTING_FADE_MS = 450, PICTURE_FADE_MS = 2100; // as the style fades them: a painting, the running picture over it
const PICTURE_MS = 20_000; // a picture of the room that has not answered by then is given up
let dull = false; // the sky is known to be cloudy or wet
const RETRY_MS = 45_000; // a painting asked for longer ago than this is asked for again
let shown = null, coming = null, askedAt = 0; // the painting on the page; the one on its way, and since when
let following = 0; // the timer that follows the hour; it runs while a still painting stands in

/** The wall's blue at about this hour: what the frame holds until a picture comes. */
const wall = (ms) => WALLS[stillAt(ms, dull)];

/**
 * Puts up the painting of this hour. The painting on the page is kept apart from the one on its way, and the latest one wanted wins: what was on
 * its way for another hour is dropped. The same picture is never started over. The next one comes in over the last and only then is the last
 * taken away, so there is no flash. One that does not come leaves what is there (the last painting, or the wall's blue) and is asked for again.
 */
function still() {
  if (document.hidden) return; // asked for when the page is seen
  const ms = Date.now() + offset, file = stillAt(ms, dull);
  scene.style.background = wall(ms);
  if (coming && coming.dataset.still === file && performance.now() - askedAt < RETRY_MS) return;
  const again = coming?.dataset.still === file; // the same one, asked for long ago and still not here
  drop();
  if (shown?.dataset.still === file) return arrived();
  const stage = scene.querySelector(".live-stage"), next = new Image();
  next.alt = "";
  next.fetchPriority = "high"; // before the pictures of the running picture
  next.dataset.layer = "room";
  next.dataset.still = file;
  next.onload = () => {
    if (coming !== next) return;
    const before = shown;
    coming = null;
    shown = next;
    if (before) {
      before.after(next);
      setTimeout(() => before.remove(), FADE_MS);
    } else stage.prepend(next); // under the running picture, if one is still there
    arrived();
    // on the page is not yet seen: it stands once it has faded in
    setTimeout(() => ((next.dataset.faded = "1"), attempt?.stood?.()), PAINTING_FADE_MS);
  };
  next.onerror = () => coming === next && ((coming = null), attempt?.stood?.());
  coming = next;
  askedAt = performance.now();
  // another address after a request that never ended, or the browser would only go on waiting for it
  next.src = "/assets/live/" + file + (again ? "?again=" + Math.round(askedAt) : "");
}
/** Stops waiting for the painting on its way. */
function drop() {
  if (!coming) return;
  const old = coming;
  coming = null;
  old.src = "";
}
/** The painting of the hour is on the page: once it has faded in, the style's net and the last running picture may go. */
function arrived() {
  setTimeout(() => {
    if (!following) return; // the running picture is back
    scene.classList.add("run");
    clearAway();
  }, FADE_MS);
}
/** Nothing will move here: the still painting of the hour, and follow it. */
function plain() {
  scene.classList.add("plain");
  following ||= setInterval(still, FOLLOW_MS);
  still();
}
/** The running picture is up: the still one underneath is left as it is. */
function unfollow() {
  clearInterval(following);
  following = 0;
  drop();
  scene.classList.remove("plain");
}

/* What is on the page: the running picture, or the still painting. Decided here, and only while somebody can see the page. */
let motion = null; // the system's reduced motion
/**
 * The one try at the running picture that is under way or running. It has one way to end (end): aborting `life` stops all it has started and all
 * it waits for, and `free`, set as soon as it holds anything on the page or in the engine, gives that back. `run` is there once it runs.
 */
let attempt = null;
let leftover = null; // gives back a stopped picture that is kept on the page until the painting that replaces it is there
let failed = false; // the engine would not run: the still painting stays until the page is loaded again
let left = false; // the page was left for good

const clearAway = () => (leftover?.(), (leftover = null));
/** Resolves when the page is seen again, or when the wait is given up. */
const seenAgain = (signal) => new Promise((ok) => {
  const done = () => (document.removeEventListener("visibilitychange", look), ok());
  const look = () => document.hidden || done();
  document.addEventListener("visibilitychange", look);
  signal.addEventListener("abort", done);
});
/** The one way an attempt ends. With `keep`, a picture that runs stays on the page, still, until the painting of the hour is there. */
function end(keep) {
  const a = attempt;
  attempt = null;
  if (!a) return;
  a.life.abort();
  if (keep && a.run) leftover = a.free;
  else a.free?.();
}
/** Nothing will move for now: the still painting. */
function quieten() {
  end(true);
  plain();
}
/** The engine would not run: the still painting, for good. */
function fail() {
  failed = true;
  end(false);
  clearAway();
  if (!shown) scene.classList.remove("run"); // the picture that covered is gone and no painting has landed: the style's net again
  plain();
}
function choose() {
  if (left || document.hidden) return;
  if (motion.matches || failed) {
    if (following && !attempt) still();
    else quieten();
    return;
  }
  if (!attempt) return run();
  if (attempt.run) return attempt.run.resume();
  if (following) still(); // the painting stands in already: that of the hour as it is now
}
/** Tries the running picture, with the painting of the hour standing in from the start. */
function run() {
  // ask for WebGL before anything of the running picture is fetched, the weather included
  const probe = document.createElement("canvas").getContext("webgl");
  if (!probe) return fail(); // nothing will move
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const a = (attempt = { life: new AbortController(), free: null, run: null, soon: null, standing: null, stood: null });
  a.standing = new Promise((ok) => (a.stood = ok));
  // off in the build until the weather is connected (ADR-0209). `soon`: heard, or waited for long enough
  const weather = scene.dataset.weather ? forecast(a) : null;
  if (weather) a.soon = Promise.race([weather, new Promise((ok) => setTimeout(ok, WEATHER_WAIT_MS))]);
  // the painting at once; with a weather to hear of, when it answers or after a moment
  const stand = () => {
    if (attempt !== a || a.run) return;
    plain();
    if (shown?.dataset.faded && !coming) a.stood(); // it stands there already
  };
  if (!a.soon || following) stand();
  else a.soon.then(stand, stand);
  start(a).catch(() => attempt === a && fail());
}
/** Asks for the weather beside everything else; what it claims moves the sky and chooses the painting. */
async function forecast(a) {
  const { signal } = a.life;
  const { watch } = await import("./live-weather.js");
  if (signal.aborted) return;
  let first = true;
  await watch(scene.dataset.weather, (claim) => {
    if (asked || signal.aborted) return;
    const drizzle = claim?.sky === "drizzle", wet = drizzle || claim?.sky === "rain";
    // a record of before has no step: drizzle is the light one, rain the middle one
    const [much, drops] = RAIN[wet ? claim.rain || (drizzle ? 1 : 2) : 0];
    Object.assign(goal, { wet: wet ? 1 : 0, streaks: 1, sun: claim?.sky === "cloudy" ? 0 : 1, much, drops, fog: claim?.fog ? 0.7 : 0, cloud: (claim?.cloud ?? 0) / 100, speed: (claim?.speed ?? 4) / 10 });
    if (first && !a.run) Object.assign(sky, goal); // the page opens in the weather there is; heard late, it comes over gently like any change
    first = false;
    const was = dull;
    dull = wet || claim?.sky === "cloudy";
    if (dull !== was && following) still();
    wake();
  }, signal);
}
function visit() {
  scene.style.background = wall(Date.now() + offset);
  const stage = scene.querySelector(".live-stage");
  size(stage);
  addEventListener("resize", () => size(stage));
  motion = matchMedia("(prefers-reduced-motion: reduce)");
  // the style's net (the day painting, after ten seconds) lies under whatever this script puts up, and is let go (`run`) only once a painting or
  // the running picture covers it
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return choose();
    attempt?.run?.pause();
  });
  addEventListener("pageshow", (e) => e.persisted && choose());
  // left but kept (persisted): pause. Left for good: take everything down, and fetch nothing more
  addEventListener("pagehide", (e) => {
    if (e.persisted) return attempt?.run?.pause();
    left = true;
    end(false);
    clearAway();
    drop();
    clearInterval(following);
  });
  motion.addEventListener("change", choose);
  choose();
}
/** Cover the frame with the painting, keeping the window and the sun on the floor in view. */
function size(stage) {
  const fw = scene.clientWidth, fh = scene.clientHeight;
  const w = Math.max(Math.min(fw, (fh / MAX_CROP) * (W / H)), (fh * W) / H), h = (w * H) / W;
  const left = w > fw ? Math.min(0, Math.max(fw - w, fw / 2 - FOCUS_X * w)) : (fw - w) / 2;
  stage.style.cssText = `width:${w}px;height:${h}px;left:${left}px;top:${(fh - h) * FOCUS_Y}px`;
  stage.classList.toggle("banded", w < fw - 1);
}

/* The pictures and data of the running picture: asked for once in the page's life, however many tries need them; dropped if one does not come. */
let gathered = null;
const pictures = () => (gathered ||= gather().catch((error) => {
  gathered = null;
  throw error;
}));
function gather() {
  const DIR = "/assets/live/";
  // once more, while somebody can see a picture that is still wanted: one lost picture would otherwise cost the whole visit. One that never
  // answered is asked for at another address, or the browser would only go on waiting for the first
  const load = (path) => picture(path).catch((e) => (document.hidden || !attempt ? Promise.reject(e) : picture(e.silent ? path + "?again=1" : path)));
  const picture = (path) => new Promise((ok, no) => {
    const i = new Image();
    const patience = setTimeout(() => ((i.onload = i.onerror = null), (i.src = ""), no(Object.assign(new Error("no answer"), { silent: true }))), PICTURE_MS);
    i.fetchPriority = "low";
    i.onload = () => (clearTimeout(patience), ok(i));
    i.onerror = () => (clearTimeout(patience), no(new Error("lost: " + path)));
    i.src = DIR + path;
  });
  // a limit of its own: AbortSignal.timeout is not everywhere
  const data = (address) => {
    const limit = new AbortController(), patience = setTimeout(() => limit.abort(), PICTURE_MS);
    return fetch(address, { signal: limit.signal }).then((r) => r.json()).finally(() => clearTimeout(patience));
  };
  return Promise.all([
    Promise.all(ROOM_PICTURES.map(async ([n, path]) => [n, await load(path)])).then(Object.fromEntries),
    ...ROOM_DATA.map((path) => data(DIR + path)),
  ]);
}

async function start(a) {
  const { signal } = a.life;
  const over = () => signal.aborted;
  /** Waits until the page is seen, so that nothing is asked for or painted unseen. False: the attempt has ended, before or while waiting. */
  const seen = async () => (!over() && document.hidden && (await seenAgain(signal)), !over());
  const stage = scene.querySelector(".live-stage");
  // the painter, its pictures and the weather side by side (run() has seen the page)
  const [[{ Room }, { airAt }, { moonSky }], [shared, day, curves]] = await Promise.all([Promise.all([import("./live-light.js"), import("./live-air.js"), import("./live-moon.js")]), pictures(), a.soon]);
  const pics = { ...shared }; // this try's own list: it empties it when it gives the room back
  if (!(await seen())) return;
  // building the room holds the page for a moment: let the painting reach the screen first
  if (!shown?.dataset.faded) {
    await Promise.race([a.standing, new Promise((ok) => setTimeout(ok, STAND_WAIT_MS))]);
    await new Promise((ok) => setTimeout(ok, SEEN_MS));
    if (!(await seen())) return;
  }
  const room = Room(pics, day, curves);
  if (!room) return fail(); // no WebGL: the still picture

  const now = () => Date.now() + offset;
  const pose = { sleeping: false, nap: false };
  const seconds = () => performance.now() / 1000; // what moves the drops
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d"); };

  let air = null, damp = 1, eased = 0; // what airAt() last said, and how much of it the rain has left
  let ended = 0, left = 0, glass = 0; // when this page saw the rain end, the water there was then, and the water now
  /**
   * The water on the pane: what the rain has put there. After a rain that ended while the page was watching it dries: most of it between a
   * quarter of a minute and four minutes, the last quarter until twenty minutes. A page opened later has a dry pane.
   */
  function pane(clock) {
    if (goal.wet) {
      if (ended) (sky.drops = glass), (ended = 0); // it rains again: from the water there is
      return (glass = sky.drops);
    }
    if (!ended) (ended = clock), (left = sky.drops);
    const ease = (from, to) => { const k = Math.min(1, Math.max(0, ((clock - ended) / 1000 - from) / (to - from))); return k * k * (3 - 2 * k); };
    return (glass = left * (1 - 0.75 * ease(15, 240) - 0.25 * ease(240, 1200)));
  }
  /** One picture: the curtain at second t of its round (0 = at rest, or in the air), in the light and weather of the moment. */
  function draw(t) {
    const at = now(), sun = sunTimes(at), minute = roomTime(at).second / 60;
    const clock = performance.now(), aim = goal.wet || sky.wet ? 0 : 1, step = (clock - eased) / DIE_MS;
    damp = eased ? damp + Math.max(-step, Math.min(step, aim - damp)) : aim;
    eased = clock;
    air = airAt(at, { minute, rise: sun.rise, set: sun.set, gust: t > 0, damp, sun: sky.sun });
    // the slant of the rain: a slow swell of its own, the same for everyone at the same moment
    const s = at / 1000, wind = (0.03 + 0.11 * sky.much) * (1 + 0.5 * Math.sin(0.071 * s + 1) + 0.25 * Math.sin(0.173 * s));
    const more = { moon: moonSky(at), much: sky.much, wind, glass: Math.round(pane(clock) * 50) / 50, fog: sky.fog, cloud: sky.cloud * 100, speed: sky.speed * 10 };
    room.draw({ t, minute, rise: sun.rise, set: sun.set, wet: sky.wet, streaks: sky.streaks, sun: sky.sun, sec: seconds(), ...pose, air, more });
    scene.dataset.paints = Number(scene.dataset.paints || 0) + 1;
  }

  function repose(to = poseAt(now())) {
    Object.assign(pose, to);
    drawn = null;
  }
  let veil = null, turning = 0;
  /** Takes the wall's blue off the picture at once. */
  function lift() {
    clearTimeout(turning);
    veil?.remove();
    veil = null;
  }
  /**
   * The pose changes (only at the hours of sleep) while somebody may be looking: the whole picture sinks into the blue of the wall for
   * about two seconds and comes back with the new pose (C1 and C5).
   */
  function turn() {
    if (veil) return;
    const to = poseAt(now());
    if (to.sleeping === pose.sleeping && to.nap === pose.nap) return;
    const dot = sheet(1, 1);
    dot.drawImage(room.snapshot(), 1300, 300, 1, 1, 0, 0, 1, 1); // the wall as it is at this hour
    const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
    veil = document.createElement("div");
    veil.setAttribute("aria-hidden", "true");
    veil.style.cssText = `background:rgb(${r},${g},${b});opacity:0;transition:opacity 2s`;
    stage.append(veil);
    requestAnimationFrame(() => requestAnimationFrame(() => veil && (veil.style.opacity = "1")));
    turning = setTimeout(() => {
      repose(to);
      wake();
      veil.style.opacity = "0";
      turning = setTimeout(lift, 2100);
    }, 2100);
  }

  let raf = 0, soon = 0, last = 0, drawn = null;
  /** Weather comes and goes over two minutes, a step with each still picture (C5: over a few minutes, never at once). */
  const soak = () => { for (const k in sky) if (k !== "drops" || goal.wet) sky[k] = Math.min(1, Math.max(0, sky[k] + Math.max(-1 / 12, Math.min(1 / 12, goal[k] - sky[k])))); };
  /** Is anything falling, or about to? Then the pane is painted all the time. */
  const falling = () => (sky.wet > 0 || goal.wet > 0) && sky.streaks > 0;
  /** A picture of the curtain at rest: at most one for every ten seconds. */
  function atRest() {
    const slot = Math.floor(now() / STILL_MS);
    if (drawn === slot) return;
    turn();
    soak();
    draw(0);
    drawn = slot;
  }
  function stop() {
    cancelAnimationFrame(raf);
    clearTimeout(soon);
    raf = soon = 0;
  }
  // from here the attempt holds a room: both ways of letting go are in place before anything else is awaited
  signal.addEventListener("abort", () => {
    stop();
    lift();
    wake = () => {};
    room.unwatch?.(); // the picture may stay a while, still; nothing fits or paints it again
  });
  // The painter's two canvases fade in as one: faded each by itself, their overlap is covered twice and shows as a box round the curtain (C2)
  const layers = document.createElement("div");
  layers.className = shown ? "live-run over" : "live-run"; // over the painting: slowly, so that nothing leaps
  a.free = () => {
    layers.remove();
    for (const el of room.els) el.remove();
    try {
      room.dispose?.();
    } catch {
      // the context may be past giving anything back
    }
    for (const k in pics) delete pics[k];
  };
  /** A step of the loop: anything it throws ends the running picture instead of repeating. */
  const safe = (step) => (...args) => {
    if (over()) return;
    try {
      step(...args);
    } catch (error) {
      fail();
      throw error;
    }
  };
  /** A frame is asked of the screen only when the next picture is nearly due: asking every time costs as much as painting (C5). */
  const later = (step) => (soon = setTimeout(() => (raf = requestAnimationFrame(step)), 20));
  const frame = safe((time) => {
    // asked of the clock every time: a computer's clock can step back or forward, or sleep, in the middle of a gust
    const { gust } = gustAt(now());
    if (!gust) return wait();
    if (time - last < FRAME_MS) return (raf = requestAnimationFrame(frame));
    last = time;
    draw(FROM + gust * GUST.length);
    drawn = null;
    later(frame);
  });
  const pour = safe((time) => {
    if (time - last < FRAME_MS) return (raf = requestAnimationFrame(pour));
    last = time;
    if (Math.floor(now() / STILL_MS) === drawn) draw(0); // only the drops
    else atRest();
    if (!falling()) return wait(); // the rain is over, or has turned to drizzle
    later(pour);
  });
  /** Between the gusts: a picture whenever the air says one is worth painting, and every ten seconds what a still picture does (pose, weather). */
  const breathe = safe(() => {
    // a gust is joined only when it is dry, as wait() does: otherwise the two would call each other on every frame
    if (falling() || (!sky.wet && !goal.wet && gustAt(now()).gust > 0)) return wait();
    if (Math.floor(now() / STILL_MS) === drawn) draw(0);
    else atRest();
    soon = setTimeout(() => (raf = requestAnimationFrame(breathe)), Math.max(4, Math.min(air.every, gustAt(now()).left) - 12));
  });
  /** Join the gust that blows, or go on in the air until one does. In rain the curtain hangs still and only the drops move. */
  const wait = safe(() => {
    stop();
    if (document.hidden) return;
    if (moved) {
      moved = false;
      repose();
    }
    if (falling()) {
      atRest();
      raf = requestAnimationFrame(pour);
      return;
    }
    if (!sky.wet && !goal.wet && gustAt(now()).gust > 0) {
      raf = requestAnimationFrame(frame);
      return;
    }
    atRest();
    raf = requestAnimationFrame(breathe);
  });

  // back from hidden, or out of the browser's back and forward cache: the hour as it is now, and one loop (wait stops whatever ran)
  const resume = () => {
    lift();
    repose(); // nobody saw the picture change
    wait();
  };
  const pause = () => (lift(), stop());
  // a context that comes back does not bring the picture back: the still painting stays until the page is loaded again
  room.canvas.addEventListener("webglcontextlost", () => over() || fail(), { signal });
  const lost = () => room.canvas.getContext("webgl").isContextLost(); // the event itself may still be on its way

  if (!(await seen())) return;
  if (lost()) return fail();
  // from here the picture runs: whatever throws, fail() leaves the still painting
  safe(() => {
    repose();
    atRest();
    for (const el of room.els) el.setAttribute("aria-hidden", "true");
    layers.append(...room.els);
    stage.append(layers);
    a.run = { resume, pause };
    clearAway();
    unfollow();
    // the style's net stays underneath until this picture covers the frame
    setTimeout(() => attempt === a && scene.classList.add("run"), PICTURE_FADE_MS);
    room.fit(() => over() || fail()); // painted at the size shown, on the screen's own pixels; it follows resizes itself and says if that fails
    if (over()) return;
    wake = wait;
    wait();
  })();
}

// last, once everything above is set: the first try asks for the pictures at once
if (scene) visit();
