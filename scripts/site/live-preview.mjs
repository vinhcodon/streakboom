// The Live page on this machine only: builds the site, adds site/live-dev.js (?at=17:45) to the Live pages of that build,
// and serves it on 127.0.0.1. `--no-serve` only prepares _site/. The normal build never carries it.
import { createServer } from "node:http";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT } from "./facts.mjs";
import { OUT, build } from "../build-site.mjs";

build(process.argv.includes("--weather") ? { weather: true } : {}); // --weather: as with the weather switch on, in this preview only
copyFileSync(join(ROOT, "site", "live-dev.js"), join(OUT, "live-dev.js"));
for (const dir of ["live", "vi/live", "ja/live"]) {
  const file = join(OUT, dir, "index.html");
  writeFileSync(file, readFileSync(file, "utf8").replace("</body>", '  <script type="module" src="/live-dev.js"></script>\n</body>'));
}

// our own looks must never count as visits: no page of this build loads the Cloudflare beacon or Clarity
for (const name of readdirSync(OUT, { recursive: true }).filter((n) => String(n).endsWith(".html"))) {
  const file = join(OUT, String(name));
  const html = readFileSync(file, "utf8").replace(/[ \t]*<script[^>]*static\.cloudflareinsights\.com[^>]*><\/script>\r?\n?/g, "").replace(/[ \t]*<script id="clarity-loader">[\s\S]*?<\/script>\r?\n?/g, "");
  if (/cloudflareinsights|clarity\.ms/.test(html)) throw new Error(`analytics left in ${name}`);
  writeFileSync(file, html);
}

// C5's self-contained shots, served as they are for comparison: shot2 is curtain version 1, shot3 version 2, shot7 the accepted one
for (const [name, file] of [["shot2", ["layers-06", "shot.v1.html"]], ["shot3", ["look", "shot6b", "shot.html"]], ["shot7", ["look", "shot7", "shot.html"]]]) {
  const from = join(ROOT, "sketches-live", ...file);
  if (!existsSync(from)) continue;
  mkdirSync(join(OUT, "vi", "live", name), { recursive: true });
  copyFileSync(from, join(OUT, "vi", "live", name, "index.html"));
}

// the one moving shot under study (sketches-live/shot), as /vi/live/shot/ in this preview only
const SHOT = join(ROOT, "sketches-live", "shot");
if (existsSync(join(SHOT, "live-shot.js"))) {
  copyFileSync(join(SHOT, "live-shot.js"), join(OUT, "live-shot.js"));
  cpSync(join(SHOT, "art"), join(OUT, "shot-art"), { recursive: true });
  const html = readFileSync(join(OUT, "vi", "live", "index.html"), "utf8").replace(/[ \t]*<script[^>]*live(-dev)?\.js[^"]*"><\/script>\r?\n?/g, "").replace("</body>", '  <script type="module" src="/live-shot.js"></script>\n</body>');
  mkdirSync(join(OUT, "vi", "live", "shot"), { recursive: true });
  writeFileSync(join(OUT, "vi", "live", "shot", "index.html"), html);
}
if (!process.argv.includes("--no-serve")) {
  const port = Number(process.env.PORT) || 4182;
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };
  createServer((req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([\\/.])+/, "");
    try {
      let file = join(OUT, path);
      if (statSync(file).isDirectory()) file = join(file, "index.html");
      res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  }).listen(port, "127.0.0.1", () => console.log(`Live preview: http://127.0.0.1:${port}/vi/live/`));
}
