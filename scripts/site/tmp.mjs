// Temporary folders for the site tests, removed when the test process ends, whether the tests passed or not.
// Each test file runs in its own process under `node --test`, so a folder shared by a file's tests stays until the last one.
// A process that is killed (a timeout, Ctrl+C) leaves its folders behind.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const made = [];
process.on("exit", () => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

export function tmpDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  made.push(dir);
  return dir;
}
