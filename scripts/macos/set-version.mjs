// Writes a Preview's version into the version files of a CI build folder, as Set-WorkspaceVersion does for Windows (ADR-0090: main keeps the
// last Stable's version, nothing is committed). Usage: node scripts/macos/set-version.mjs 0.13.0 [root]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const FILES = [
  ["app/src-tauri/tauri.conf.json", /^(\s*"version"\s*:\s*")[^"]+(")/m],
  ["app/src-tauri/Cargo.toml", /^(version\s*=\s*")[^"]+(")/m],
  ["app/package.json", /^(\s*"version"\s*:\s*")[^"]+(")/m],
  ["app/src-tauri/Cargo.lock", /(name = "streakboom"\r?\nversion = ")[^"]+(")/],
];

/** The new text of each file; throws before anything is written if a file has no version field. `read` takes a path under the root. */
export function withVersion(read, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`"${version}" is not major.minor.patch`);
  return FILES.map(([file, field]) => {
    const text = read(file);
    if (!field.test(text)) throw new Error(`no version field in ${file}`);
    return [file, text.replace(field, (_, a, b) => a + version + b)];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[3] ?? ".";
  for (const [file, text] of withVersion((f) => readFileSync(join(root, f), "utf8"), process.argv[2] ?? "")) writeFileSync(join(root, file), text);
}
