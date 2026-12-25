// The chat's own words the release check looks for, read from the build's own commit (C1 c1-c3-live-85): Peak's network line (ui.ts err.network), and the
// chat field's two placeholders (chatbox-ui.ts say and noBrain), per language.
//   node chat-texts.mjs <repo> <commit>   the files as they are at that commit (git show, read as UTF-8 here)
//   node chat-texts.mjs <repo> -          the files of the checkout (the dry suite)
// Prints JSON with every non-ASCII character as \uXXXX: Windows PowerShell 5.1 decodes a program's output with the console code page, so only ASCII may
// cross that pipe (C2's finding on 1fdf87f: the English placeholder's ellipsis arrived as three other characters and no placeholder ever matched).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [repo, commit] = process.argv.slice(2);
if (!repo || !commit) { console.error("usage: node chat-texts.mjs <repo> <commit|->"); process.exit(2); }
const FILES = ["ui.ts", "chatbox-ui.ts"]; // their imports of other files are type-only, so these two load on their own
const dir = mkdtempSync(path.join(tmpdir(), "chat-texts-"));
try {
  for (const f of FILES) {
    const rel = `app/src/lib/${f}`;
    const text = commit === "-"
      ? readFileSync(path.join(repo, rel), "utf8")
      : execFileSync("git", ["-C", repo, "show", `${commit}:${rel}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    writeFileSync(path.join(dir, f), text, "utf8");
  }
  const { UI } = await import(pathToFileURL(path.join(dir, "ui.ts")).href);
  const { BOX_UI } = await import(pathToFileURL(path.join(dir, "chatbox-ui.ts")).href);
  const out = {};
  for (const lang of Object.keys(BOX_UI)) {
    if (!UI[lang]) continue;
    out[lang] = { network: UI[lang].err.network, say: BOX_UI[lang].say, noBrain: BOX_UI[lang].noBrain };
  }
  console.log(JSON.stringify(out).replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))); // [check:ascii-json]
} finally {
  rmSync(dir, { recursive: true, force: true });
}
