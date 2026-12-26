// The switch of the Live page's weather (ADR-0209): off until the Worker runs and the privacy words and the credit are written.
import { readFileSync } from "node:fs";

/** { on, address }. The address is always our own: the page never asks a weather service. */
export function loadWeather() {
  const w = JSON.parse(readFileSync(new URL("./catalog/weather.json", import.meta.url), "utf8"));
  if (w.address !== "/weather.json") throw new Error("weather.json: the address is /weather.json on our own site, nothing else");
  return { on: w.on === true, address: w.address };
}
