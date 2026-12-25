// The chat's own words the release check looks for, read from the build's own commit (C1 c1-c3-live-85): Peak's network line (ui.ts err.network), and the
// chat field's two placeholders (chatbox-ui.ts say and noBrain), per language. Prints JSON.
//   node chat-texts.mjs <folder holding ui.ts and chatbox-ui.ts taken from the build's commit>
import path from "node:path";
import { pathToFileURL } from "node:url";
const dir = process.argv[2];
const { UI } = await import(pathToFileURL(path.join(dir, "ui.ts")).href);
const { BOX_UI } = await import(pathToFileURL(path.join(dir, "chatbox-ui.ts")).href);
const out = {};
for (const lang of Object.keys(BOX_UI)) {
  if (!UI[lang]) continue;
  out[lang] = { network: UI[lang].err.network, say: BOX_UI[lang].say, noBrain: BOX_UI[lang].noBrain };
}
console.log(JSON.stringify(out));
