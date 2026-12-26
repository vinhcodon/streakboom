// The Live page (ADR-0209, proposed): C5's accepted curtain and day. Peak at the window; the light is
// that of the hour in Hanoi, from that date's sunrise and sunset; the curtain hangs, a gust fills it, and it falls again. When a gust comes
// is fixed by the date (live-day.js), and between gusts the hem, a small puff and a passing cloud (live-air.js), so everyone sees the same. Nothing to operate, and no word names a place or an hour. Peak sits by
// day, naps after noon and sleeps at night; someone watching sees the picture sink into the wall's blue and come back with the new pose. Rain and drizzle hang the curtain still; under cloud it
// still moves. Between gusts a picture is painted when the air says one is worth it; nothing while the page is hidden. Reduced motion: the hour, still. No WebGL, WebGL
// lost, no script or a picture that does not come: the still painting. Without WebGL none of the pictures is fetched.
// Everything painted is C5's one module (live-light.js, from docs/plans/assets/live/room.js); this file keeps the time, the weather and the pose.
import { airAt } from "./live-air.js";
import { GUST, gustAt, poseAt, roomTime, sunTimes } from "./live-day.js";
import { Room } from "./live-light.js";

const W = 1672, H = 941; // the painting
const FROM = 2, TO = 18.4, FRAME_MS = 32; // seconds of C5's round in which anything moves; 30 pictures a second at most
const STILL_MS = 10_000; // the pose and the weather move on in steps of this; with reduced motion it is also how often a picture is painted
const DIE_MS = 8_000; // when rain comes the air dies down within this
const FOCUS_X = 0.33, FOCUS_Y = 0.62; // what stays in view when the frame is narrower, and how much of a height crop comes off the top
const MAX_CROP = 0.75; // never show less than this share of the height: a very low window gets the wall's colour at the sides

const scene = document.getElementById("live-canvas");
// the sky over the room: wet 0 to 1 is rain, streaks 0 makes it drizzle, sun 0 is an overcast day. `goal` is what it is moving to
const sky = { wet: 0, streaks: 1, sun: 1 }, goal = { ...sky };
let offset = 0, moved = false; // the preview moves them (live-dev.js, ?at= and ?weather=)
let asked = false; // the preview asked for a weather: the record then does not overrule it
let wake = () => {};
// listening from the first moment: the preview asks before the pictures have loaded
scene?.addEventListener("live:control", ({ detail }) => {
  if (detail.at !== undefined) offset = detail.at - Date.now();
  for (const k of Object.keys(sky)) if (detail[k] !== undefined) (sky[k] = goal[k] = detail[k]), (asked = true);
  moved = true; // another moment altogether: the pose is chosen again
  wake();
});
/** Nothing will move here: the still painting, at once. */
const plain = () => (scene.classList.add("plain"), (scene.style.background = ""));
if (scene) start().catch(plain);

/** The wall's blue as it is painted at about this hour: what the frame holds until the picture comes (measured on the painting, ADR-0209). */
function wall(ms) {
  const minute = roomTime(ms).second / 60, { rise, set } = sunTimes(ms);
  if (minute < rise - 20 || minute > set + 40) return "#0d213c";
  return minute > rise + 60 && minute < set - 120 ? "#324e60" : "#21364a";
}

/** Cover the frame with the painting, keeping the window and the sun on the floor in view. */
function size(stage) {
  const fw = scene.clientWidth, fh = scene.clientHeight;
  const w = Math.max(Math.min(fw, (fh / MAX_CROP) * (W / H)), (fh * W) / H), h = (w * H) / W;
  const left = w > fw ? Math.min(0, Math.max(fw - w, fw / 2 - FOCUS_X * w)) : (fw - w) / 2;
  stage.style.cssText = `width:${w}px;height:${h}px;left:${left}px;top:${(fh - h) * FOCUS_Y}px`;
  stage.classList.toggle("banded", w < fw - 1);
}

async function start() {
  scene.style.background = wall(Date.now() + offset);
  const stage = scene.querySelector(".live-stage");
  size(stage);
  addEventListener("resize", () => size(stage));
  // ask for WebGL before a single picture is fetched
  const probe = document.createElement("canvas").getContext("webgl");
  if (!probe) return plain();
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let calm = motion.matches;

  const DIR = "/assets/live/";
  const load = (path) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = DIR + path; });
  // the pictures, by the names the painter knows them: each layer in late sun and, under flat/, in cloud light
  const layers = ["side", "front", "inside", "spool", "tail", "leaf"];
  const files = [
    ...layers.map((n) => [n, n + ".webp"]),
    ...["room", ...layers].map((n) => ["flat/" + n, "day/flat/" + n + ".webp"]),
    ["room", "day/sun-room.webp"], ["shade", "shade.webp"],
    ...["asleep-sun", "asleep-flat", "nap-flat", "rain-window"].map((n) => [n, "day/" + n + ".webp"]),
    ...["disc", "masks", "masks2", "asleep-masks", "asleep-masks2", "lights", "clouds"].map((n) => [n, "day/" + n + ".png"]),
  ];
  const [pics, day, curves] = await Promise.all([
    Promise.all(files.map(async ([n, path]) => [n, await load(path)])).then(Object.fromEntries),
    fetch(DIR + "day/day.json").then((r) => r.json()),
    fetch(DIR + "curves.json").then((r) => r.json()),
  ]);
  const room = Room(pics, day, curves);
  if (!room) return plain(); // no WebGL: the still picture

  const now = () => Date.now() + offset;
  const pose = { sleeping: false, nap: false };
  const seconds = () => (calm ? 100 : performance.now() / 1000); // what moves the drops; reduced motion holds them
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d"); };

  let air = null, damp = 1, eased = 0; // what airAt() last said, and how much of it the rain has left
  /** One picture: the curtain at second t of its round (0 = at rest, or in the air), in the light and weather of the moment. */
  function draw(t) {
    const at = now(), sun = sunTimes(at), minute = roomTime(at).second / 60;
    const clock = performance.now(), aim = goal.wet || sky.wet ? 0 : 1, step = (clock - eased) / DIE_MS;
    damp = eased ? damp + Math.max(-step, Math.min(step, aim - damp)) : aim;
    eased = clock;
    air = calm ? null : airAt(at, { minute, rise: sun.rise, set: sun.set, gust: t > 0, damp, sun: sky.sun });
    room.draw({ t, minute, rise: sun.rise, set: sun.set, ...sky, sec: seconds(), ...pose, air });
    scene.dataset.paints = Number(scene.dataset.paints || 0) + 1;
  }

  function repose(to = poseAt(now())) {
    Object.assign(pose, to);
    shown = null;
  }
  let veil = null, turning = 0;
  let gone = false; // after the one teardown
  const life = new AbortController(), { signal } = life; // every listener of the running picture
  /** Takes the wall's blue off the picture at once. */
  function lift() {
    clearTimeout(turning);
    veil?.remove();
    veil = null;
  }
  /**
   * The pose changes (only at the hours of sleep) while somebody may be looking: the whole picture sinks into the blue of the wall for
   * about two seconds and comes back with the new pose (C1 and C5). With reduced motion it simply changes.
   */
  function turn() {
    if (veil) return;
    const to = poseAt(now());
    if (to.sleeping === pose.sleeping && to.nap === pose.nap) return;
    if (calm) return repose(to);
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

  let raf = 0, timer = 0, soon = 0, began = 0, last = 0, shown = null;
  /** Weather comes and goes over two minutes, a step with each still picture (C5: over a few minutes, never at once). */
  const soak = () => { for (const k in sky) sky[k] = calm ? goal[k] : Math.min(1, Math.max(0, sky[k] + Math.max(-1 / 12, Math.min(1 / 12, goal[k] - sky[k])))); };
  /** Is anything falling, or about to? Then the pane is painted all the time. */
  const falling = () => (sky.wet > 0 || goal.wet > 0) && sky.streaks > 0;
  /** A picture of the curtain at rest: at most one for every ten seconds. */
  function atRest() {
    const slot = Math.floor(now() / STILL_MS);
    if (shown === slot) return;
    turn();
    soak();
    draw(0);
    shown = slot;
  }
  function stop() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    clearTimeout(soon);
    raf = timer = soon = 0;
  }
  /** The one way out: on a lost context, on an error and when the page is left for good. The still picture is what remains. */
  function end() {
    if (gone) return;
    gone = true;
    plain();
    stop();
    lift();
    wake = () => {};
    life.abort();
    for (const el of room.els) el.remove();
    try {
      room.dispose?.();
    } catch {
      // the context may be past giving anything back; the still picture is up
    }
    for (const k in pics) delete pics[k];
  }
  /** A step of the loop: anything it throws ends the running picture instead of repeating. */
  const safe = (step) => (...args) => {
    if (gone) return;
    try {
      step(...args);
    } catch (error) {
      end();
      throw error;
    }
  };
  /** A frame is asked of the screen only when the next picture is nearly due: asking every time costs as much as painting (C5). */
  const later = (step) => (soon = setTimeout(() => (raf = requestAnimationFrame(step)), 20));
  const frame = safe((time) => {
    const t = FROM + (now() - began) / 1000;
    if (t > TO) return wait();
    if (time - last < FRAME_MS) return (raf = requestAnimationFrame(frame));
    last = time;
    draw(t);
    shown = null;
    later(frame);
  });
  const pour = safe((time) => {
    if (time - last < FRAME_MS) return (raf = requestAnimationFrame(pour));
    last = time;
    if (Math.floor(now() / STILL_MS) === shown) draw(0); // only the drops
    else atRest();
    if (!falling()) return wait(); // the rain is over, or has turned to drizzle
    later(pour);
  });
  /** Between the gusts: a picture whenever the air says one is worth painting, and every ten seconds what a still picture does (pose, weather). */
  const breathe = safe(() => {
    // a gust is joined only when it is dry, as wait() does: otherwise the two would call each other on every frame
    if (falling() || (!sky.wet && !goal.wet && gustAt(now()).gust > 0)) return wait();
    if (Math.floor(now() / STILL_MS) === shown) draw(0);
    else atRest();
    soon = setTimeout(() => (raf = requestAnimationFrame(breathe)), Math.max(4, Math.min(air.every, gustAt(now()).left) - 12));
  });
  /** Join the gust that blows, or go on in the air until one does. In rain the curtain hangs still and only the drops move. With reduced motion, sleep. */
  const wait = safe(() => {
    stop();
    if (document.hidden) return;
    if (moved) {
      moved = false;
      repose();
    }
    if (falling() && !calm) {
      atRest();
      raf = requestAnimationFrame(pour);
      return;
    }
    const state = gustAt(now()), dry = !sky.wet && !goal.wet;
    const t = FROM + state.gust * GUST.length;
    if (!calm && dry && state.gust > 0 && t < TO) {
      began = now() - state.gust * GUST.length * 1000;
      raf = requestAnimationFrame(frame);
      return;
    }
    atRest();
    if (!calm) return (raf = requestAnimationFrame(breathe));
    timer = setTimeout(wait, Math.max(200, STILL_MS - (now() % STILL_MS) + 20));
  });

  // before anything is awaited: a context lost while the weather is on its way must find the teardown in place
  room.canvas.addEventListener("webglcontextlost", end, { signal });
  const lost = () => gone || room.canvas.getContext("webgl").isContextLost(); // the event itself may still be on its way

  if (scene.dataset.weather) { // off in the build until the weather is connected (ADR-0209)
    const { watch } = await import("./live-weather.js");
    if (lost()) return end();
    let first = true;
    await watch(scene.dataset.weather, (claim) => {
      if (asked) return;
      const drizzle = claim?.sky === "drizzle";
      Object.assign(goal, { wet: drizzle || claim?.sky === "rain" ? 1 : 0, streaks: drizzle ? 0 : 1, sun: claim?.sky === "cloudy" ? 0 : 1 });
      if (first) Object.assign(sky, goal); // the page opens in the weather there is
      else if (!sky.wet) sky.streaks = goal.streaks; // nothing falls yet: it starts as what it will be
      first = false;
      shown = null;
      wake();
    }, signal);
  }
  if (lost()) return end();
  // from here the picture runs: whatever throws, the one teardown leaves the still painting
  safe(() => {
  repose();
  atRest();
  for (const el of room.els) el.setAttribute("aria-hidden", "true");
  stage.append(...room.els); // over the still picture, which stays underneath
  room.fit(end); // painted at the size shown, on the screen's own pixels; it follows resizes itself and says if that fails
  // back from hidden, or out of the browser's back and forward cache: the hour as it is now, and one loop (wait stops whatever ran)
  const seen = () => {
    lift();
    if (document.hidden) return stop();
    repose(); // nobody saw the picture change
    wait();
  };
  document.addEventListener("visibilitychange", seen, { signal });
  addEventListener("pageshow", (e) => e.persisted && seen(), { signal });
  // left but kept (persisted): pause. Left for good: take everything down
  addEventListener("pagehide", (e) => (e.persisted ? (lift(), stop()) : end()), { signal });
  motion.addEventListener("change", () => {
    calm = motion.matches;
    lift();
    shown = null;
    wait();
  }, { signal });
  if (gone) return;
  wake = wait;
  wait();
  })();
}
