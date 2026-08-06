import test from "node:test";
import assert from "node:assert/strict";
import { formatCodeRange, normalizeCodeRange } from "../src/code-range.js";

test("normalizes one-based AST lines and clamps them to the file", () => {
  assert.deepEqual(normalizeCodeRange({ startLine: 12, endLine: 18 }, 15), {
    startLine: 12,
    endLine: 15,
  });
});

test("rejects missing and reversed line ranges", () => {
  assert.equal(normalizeCodeRange(null, 20), null);
  assert.equal(normalizeCodeRange({ startLine: 8, endLine: 4 }, 20), null);
});

test("formats the path and visible line range for a card", () => {
  assert.equal(
    formatCodeRange({ path: "0:src/main.py", range: { startLine: 12, endLine: 18 } }),
    "src/main.py · 12–18행",
  );
});
