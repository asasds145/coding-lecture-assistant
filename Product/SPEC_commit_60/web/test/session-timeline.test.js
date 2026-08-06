import test from "node:test";
import assert from "node:assert/strict";

import { createTransitionEntry } from "../src/session-timeline.js";

test("main to utils to main marks the last transition as a return", () => {
  const visited = new Set();
  const first = createTransitionEntry(visited, { from: "0:main.py", to: "0:utils.py" }, 1);
  const second = createTransitionEntry(visited, { from: "0:utils.py", to: "0:main.py" }, 2);
  assert.equal(first.returning, false);
  assert.equal(second.returning, true);
  assert.equal(second.to, "0:main.py");
});
