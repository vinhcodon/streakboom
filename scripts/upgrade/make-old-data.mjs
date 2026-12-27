// The upgrade check (ADR-0205, C1 c1-c3-live-67): synthetic pet.json and memory.json shaped exactly as 0.10.0 and 0.11.11 wrote them, made by those
// versions' own code (their app/src/lib taken from the tag into a temporary folder), never from a person's files. Every value the old build knew is set
// away from its default where it can be, so a field that the new build drops or resets shows in the test. Run from the repo root:
//   node scripts/upgrade/make-old-data.mjs            writes app/src/lib/fixtures/upgrade/<version>/{pet,memory}.json and source.json
// The fixtures are committed, so the test does not need git or the tags.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const VERSIONS = ["v0.10.0", "v0.11.11"];
export const NOW = Date.UTC(2026, 11, 20, 9, 30); // a fixed day, so the files do not change from run to run

/** The old build's own data, filled through its own functions where they exist, then set by hand where the field has no setter. */
export async function makeOld(lib, now = NOW) {
  const st = await import(pathToFileURL(path.join(lib, "state.ts")).href);
  const me = await import(pathToFileURL(path.join(lib, "memory.ts")).href);
  let d = st.defaultData(now - 40 * 86_400_000);
  for (let i = 0; i < 59; i++) d = st.recordAi(d, "chat", now); // 59 chats today: one under the cap of 60
  d = st.recordAi(d, "proactive", now);
  d = st.recordConsentAsk(st.recordConsentAsk(d));
  d = { ...d, mood: 71, closeness: 46, lastSeen: now - 3_600_000 };
  d.settings = { ...d.settings, lang: "vi", gentle: true };
  if ("updates" in d.settings) d.settings.updates = "off"; // the three modes are "auto", "ask" (the default) and "off"
  let m = me.parseMemory(null);
  m = me.setName(m, "petName", "Mochi test");
  m = me.setName(m, "callMe", "Tester");
  for (let i = 0; i < 6; i++) m = me.recordSession(m, now - i * 86_400_000);
  return { pet: JSON.stringify(d, null, 2), memory: JSON.stringify(m, null, 2) };
}

function extract(tag, into) {
  const tar = execFileSync("git", ["archive", "--format=tar", tag, "app/src/lib"], { maxBuffer: 64 << 20 });
  fs.mkdirSync(into, { recursive: true });
  const f = path.join(into, "lib.tar");
  fs.writeFileSync(f, tar);
  execFileSync("tar", ["-xf", "lib.tar"], { cwd: into });
  return path.join(into, "app", "src", "lib");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = path.join("app", "src", "lib", "fixtures", "upgrade");
  for (const tag of VERSIONS) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sb-upgrade-"));
    const dir = path.join(out, tag.slice(1));
    try {
      const lib = extract(tag, tmp);
      const { pet, memory } = await makeOld(lib);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "pet.json"), pet + "\n");
      fs.writeFileSync(path.join(dir, "memory.json"), memory + "\n");
      const sha = execFileSync("git", ["rev-list", "-n", "1", tag]).toString().trim();
      fs.writeFileSync(path.join(dir, "source.json"), JSON.stringify({ tag, commit: sha, made: "scripts/upgrade/make-old-data.mjs", now: new Date(NOW).toISOString(), synthetic: true }, null, 2) + "\n");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    console.log(`${tag}: ${dir}`);
  }
}
