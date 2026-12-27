// The Live page's art, curves and painter, from C5's accepted curtain (cloth/shot.html), day (day/)
// and painter (room.js). Run from the repository: node docs/plans/assets/live/make-live-art.mjs (Windows, Edge). It replaces site/assets/live/.
// Pictures are re-encoded as WebP by a headless Edge (no packages needed); what the light reads pixel by pixel is copied as it is.
// Also made here: still.webp, the whole painting with the curtain at rest, for a page without WebGL or script.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = new URL("../../../../", import.meta.url), OUT = new URL("site/assets/live/", ROOT), CLOTH = new URL("cloth/", import.meta.url), DAY = new URL("day/", import.meta.url);
const html = readFileSync(new URL("shot.html", CLOTH), "utf8");
const grab = (name) => JSON.parse(html.match(new RegExp(`const ${name}=(\\{.*?\\});`, "s"))[1]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9377;
const profile = mkdtempSync(join(tmpdir(), "live-art-profile-"));
// Edge may still hold a file for a moment after Browser.close; a folder that cannot be removed must not fail the run.
process.on("exit", () => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} });
spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, "--window-size=1672,1000", "--no-first-run", "--disable-extensions", "--disable-sync", "about:blank"], { stdio: "ignore" });
await wait(4000);
const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); };
const send = (method, params) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(new URL("day/flat/", OUT), { recursive: true });
let total = 0;
const save = (name, dataUrl) => {
  const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
  writeFileSync(new URL(name, OUT), bytes);
  total += bytes.length;
  console.log(name.padEnd(26), (bytes.length / 1024).toFixed(0).padStart(4), "KB");
};
const webp = async (name, uri) => save(name + ".webp", await evaluate(`(async () => { const i = new Image(); i.src = ${JSON.stringify(uri)}; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/webp", .9); })()`));
const png = (f) => "data:image/png;base64," + readFileSync(new URL(f, DAY)).toString("base64");

const LAYERS = ["side", "front", "inside", "spool", "tail", "leaf"];
const art = grab("ART");
for (const n of [...LAYERS, "shade"]) await webp(n, art[n]);
for (const n of ["sun-room", "asleep-sun", "asleep-flat", "nap-flat", "rain-window"]) await webp("day/" + n, png(n + ".png"));
for (const n of ["room", ...LAYERS]) await webp("day/flat/" + n, png(`flat/${n}.png`));
// read pixel by pixel, so they go out as they are
for (const f of ["day.json", "disc.png", "masks.png", "masks2.png", "lights.png", "clouds.png", "asleep-masks.png", "asleep-masks2.png"]) {
  copyFileSync(new URL(f, DAY), new URL("day/" + f, OUT));
  total += readFileSync(new URL(f, DAY)).length;
}
// the still painting: C5's own page held at rest, its layers put together
await send("Page.navigate", { url: new URL("shot.html?t=0", CLOTH).href });
await wait(5000);
save("still.webp", await evaluate(`(() => { const c = document.createElement("canvas"); c.width = 1672; c.height = 941; const g = c.getContext("2d"); for (const el of document.getElementById("s").children) { const f = (v, size) => (parseFloat(el.style[v]) / 100) * size; g.drawImage(el, f("left", 1672), f("top", 941), f("width", 1672), f("height", 941)); } return c.toDataURL("image/webp", .9); })()`));
writeFileSync(new URL("curves.json", OUT), JSON.stringify(grab("CURVES")));
// C5's painter as written
const painter = readFileSync(new URL("room.js", import.meta.url), "utf8").replaceAll("\r\n", "\n");
writeFileSync(new URL("site/live-light.js", ROOT), "// Made by docs/plans/assets/live/make-live-art.mjs from room.js beside it: change it there.\n" + painter);
console.log("art", (total / 1024).toFixed(0), "KB");
send("Browser.close", {});
await wait(1000);
process.exit(0);
