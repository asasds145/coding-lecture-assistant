import test from "node:test";
import assert from "node:assert/strict";

import { consoleExpansionTransition } from "../src/console-state.js";

test("console auto-expands only when output first appears", () => {
  assert.equal(consoleExpansionTransition(false, false), null);
  assert.equal(consoleExpansionTransition(false, true), true);
  assert.equal(consoleExpansionTransition(true, true), null);
});

test("console auto-collapses when output is cleared", () => {
  assert.equal(consoleExpansionTransition(true, false), false);
});
