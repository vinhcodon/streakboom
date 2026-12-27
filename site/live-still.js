// Which still painting fits a moment, for a page where the picture cannot run. Pure. The pose is the live page's own (poseAt), the light goes by that day's sunrise and sunset in the room.
import { poseAt, roomTime, sunTimes } from "./live-day.js";

/** The file in /assets/live/ for a moment in UTC milliseconds. */
export function stillAt(ms) {
  const { sleeping, nap } = poseAt(ms), { rise, set } = sunTimes(ms), minute = roomTime(ms).second / 60;
  if (nap) return "still-nap.webp";
  if (sleeping) return "still-night.webp";
  if (minute < rise - 20 || minute >= set + 27) return "still-dark.webp";
  if (minute < rise + 60 || minute >= set - 3) return "still-twilight.webp";
  return minute >= set - 72 ? "still.webp" : "still-day.webp"; // still.webp: the late sun
}
