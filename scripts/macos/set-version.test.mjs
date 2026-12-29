import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withVersion } from "./set-version.mjs";

const read = (f) => readFileSync(join(import.meta.dirname, "../..", f), "utf8");

test("only the version line of the four real files changes", () => {
  const next = withVersion(read, "9.13.7");
  assert.equal(next.length, 4);
  for (const [file, text] of next) {
    const a = read(file).split("\n"), b = text.split("\n");
    assert.equal(a.length, b.length, file);
    const changed = b.filter((l, i) => l !== a[i]);
    assert.equal(changed.length, 1, file);
    assert.match(changed[0], /version.*"9\.13\.7"/);
  }
});

test("a bad version, or one file without its field, gives nothing to write", () => {
  for (const v of ["", "v0.13.0", "0.13", "0.13.0-rc.1"]) assert.throws(() => withVersion(read, v), /major\.minor\.patch/);
  assert.throws(() => withVersion((f) => (f.endsWith("Cargo.lock") ? "nothing here\n" : read(f)), "0.13.0"), /Cargo\.lock/);
});
