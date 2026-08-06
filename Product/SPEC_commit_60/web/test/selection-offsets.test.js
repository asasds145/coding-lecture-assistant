import test from "node:test";
import assert from "node:assert/strict";

import { clampSelectionOffsets } from "../src/selection-offsets.js";

test("selection offsets survive rerender length changes by clamping", () => {
  assert.deepEqual(clampSelectionOffsets({ start: 3, end: 14 }, 8), { start: 3, end: 8 });
  assert.deepEqual(clampSelectionOffsets({ start: 8, end: 2 }, 10), { start: 2, end: 8 });
  assert.deepEqual(clampSelectionOffsets({ start: -5, end: 4 }, 10), { start: 0, end: 4 });
  assert.equal(clampSelectionOffsets({ start: "bad", end: 4 }, 10), null);
});
