// Is the guard of the Paws real-model trial (app/src-tauri/src/trial.rs) in a finished build? It must be in the trial build and in no other: not in Stable, Preview,
// or an ordinary test build. Reads the exe's bytes and the page's files; starts nothing.
//   node scripts/trial-build-check.mjs ordinary|trial <exe or -> <app/build or ->
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const RUST = ["streakboom-trial-guard", "trial-trace.jsonl", "STREAKBOOM_TRIAL_RUN", "STREAKBOOM_TRIAL_MODE", "trial_presented", "\"T-M02b\""]; // the marker, the trace, the run's name, a command, the list
const PAGE = ["trial_send", "trial_input", "trial_line", "trial_presented"];
const [kind, exe, build] = process.argv.slice(2);
if (!["ordinary", "trial"].includes(kind) || !exe || !build || (exe === "-" && build === "-")) { console.error("usage: trial-build-check.mjs ordinary|trial <exe or -> <app/build or ->"); process.exit(2); }
const bad = [];
function look(what, text, words) {
  const found = words.filter((w) => text.includes(w));
  console.log(`${what}: ${found.length} of ${words.length} marks of the trial`);
  if (kind === "trial" && found.length !== words.length) bad.push(`${what} lacks ${words.filter((w) => !found.includes(w)).join(", ")}`);
  if (kind === "ordinary" && found.length) bad.push(`${what} holds ${found.join(", ")}`);
}
if (exe !== "-") {
  const bytes = existsSync(exe) ? readFileSync(exe).toString("latin1") : "";
  // a file that is not the program would pass as "ordinary": it must hold a command every build has
  if (!bytes.includes("duo_test_build")) bad.push(`${exe} is not a Streakboom program`); else look("the program", bytes, RUST);
}
if (build !== "-") {
  const js = existsSync(build) ? readdirSync(build, { recursive: true }).map(String).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(build, f), "utf8")).join("\n") : "";
  if (!js.includes("duo_test_build")) bad.push(`${build} is not the built page`); else look("the page", js, PAGE);
}
for (const b of bad) console.error(`FAIL ${b}`);
process.exit(bad.length ? 1 : 0);
