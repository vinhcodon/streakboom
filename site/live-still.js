// Which still painting fits a moment, for a page before the running picture is up, and where it cannot run. Pure. The pose is the live page's own (poseAt), the light goes by that day's sunrise and sunset in the room.
import { poseAt, roomTime, sunTimes } from "./live-day.js";

// What the running picture is painted from, in /assets/live/: the pictures by the names the painter knows them (each layer in late sun and, under
// flat/, in cloud light), and its data. One list: live.js loads them, and the page asks for them from its first moment (pages.mjs).
const LAYERS = ["side", "front", "inside", "spool", "tail", "leaf"];
export const ROOM_PICTURES = [
  ...LAYERS.map((n) => [n, n + ".webp"]),
  ...["room", ...LAYERS].map((n) => ["flat/" + n, "day/flat/" + n + ".webp"]),
  ["room", "day/sun-room.webp"], ["shade", "shade.webp"],
  ...["asleep-sun", "asleep-flat", "nap-flat", "rain-window"].map((n) => [n, "day/" + n + ".webp"]),
  ...["disc", "masks", "masks2", "asleep-masks", "asleep-masks2", "lights", "clouds"].map((n) => [n, "day/" + n + ".png"]),
  ["moon", "day/moon.png"], // the moon's face (the artist's picture B)
];
export const ROOM_DATA = ["day/day.json", "curves.json"];

/**
 * The file in /assets/live/ for a moment in UTC milliseconds. `dull`: the sky is known to be cloudy or wet. The dawn and dusk paintings differ,
 * and under cloud there are paintings of their own; the late sun needs a clear sky. At night and in the dark there is one for any weather.
 */
export function stillAt(ms, dull = false) {
  const { sleeping, nap } = poseAt(ms), { rise, set } = sunTimes(ms), minute = roomTime(ms).second / 60, cloud = dull ? "cloudy-" : "";
  if (nap) return `still-${cloud}nap.webp`;
  if (sleeping) return "still-night.webp";
  if (minute < rise - 20 || minute >= set + 27) return "still-dark.webp";
  if (minute >= set - (dull ? 3 : 5)) return `still-${cloud}dusk.webp`;
  if (minute < rise + 60) return dull ? "still-cloudy-dawn.webp" : "still-twilight.webp";
  if (dull) return minute >= set - 72 ? "still-cloudy-late.webp" : "still-cloudy-day.webp";
  // clear: still.webp is the late sun while its disc and full gold stand; the light coming up and going down have a painting each
  if (minute >= set - 12) return "still-late-end.webp";
  if (minute >= set - 55) return "still.webp";
  return minute >= set - 84 ? "still-late-early.webp" : "still-day.webp";
}
