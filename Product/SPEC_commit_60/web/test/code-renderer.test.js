import test from "node:test";
import assert from "node:assert/strict";

import {
  languageFor,
  normalizeTeacherSelection,
  offsetFromPosition,
} from "../src/code-renderer.js";

test("VS Code zero-based positions map to character offsets", () => {
  const content = "alpha\nbeta\ngamma";
  assert.equal(offsetFromPosition(content, 1, 2), 8);
  assert.deepEqual(
    normalizeTeacherSelection({ startLine: 0, startChar: 2, endLine: 1, endChar: 2 }, content),
    { start: 2, end: 8 },
  );
});

test("language falls back from file extension", () => {
  assert.equal(languageFor("0:main.py"), "python");
  assert.equal(languageFor("0:app.ts", "typescript"), "typescript");
  assert.equal(languageFor("0:LICENSE"), "plaintext");
});
