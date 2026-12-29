// Local preview only (scripts/site/live-preview.mjs adds it; the build never copies it): ?at=17:45 shows that moment of the room's day.
// Nothing is added to the page. ?weather=rain, drizzle, cloudy or fog shows it (&wet=0.5: rain half come);
// no weather service is asked.
const query = new URLSearchParams(location.search);
const send = (detail) => document.getElementById("live-canvas").dispatchEvent(new CustomEvent("live:control", { detail }));
const sky = { rain: { wet: 1, much: 0.5, drops: 0.7 }, drizzle: { wet: 1, much: 0.12, drops: 0.36 }, cloudy: { sun: 0, cloud: 1 }, fog: { sun: 0, fog: 0.7 } }[query.get("weather")];
if (sky) send(query.has("wet") ? { ...sky, wet: Number(query.get("wet")) } : sky);
const at = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(query.get("at") || "");
if (at) {
  const OFFSET = 7 * 3600 * 1000; // the room is UTC+7
  const midnight = Math.floor((Date.now() + OFFSET) / 86400000) * 86400000 - OFFSET;
  const second = Number(at[1]) * 3600 + Number(at[2]) * 60 + Number(at[3] || 0);
  send({ at: midnight + second * 1000 });
}
