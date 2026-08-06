import test from "node:test";
import assert from "node:assert/strict";

import {
  activeExplanationCard,
  createExplanationRangeState,
  reduceExplanationRangeState,
} from "../src/explanation-range-state.js";

test("range-less hover suppresses a selected marker and leave restores it", () => {
  const ranged = { id: "ranged" };
  const question = { id: "question" };
  let state = createExplanationRangeState();
  state = reduceExplanationRangeState(state, { type: "activate", card: ranged, selectable: true });
  assert.equal(activeExplanationCard(state), ranged);

  state = reduceExplanationRangeState(state, { type: "enter", card: question });
  assert.equal(activeExplanationCard(state), question);
  assert.equal(state.selected, ranged);

  state = reduceExplanationRangeState(state, { type: "leave", card: question });
  assert.equal(activeExplanationCard(state), ranged);
});

test("clicking a range-less or invalid-range card clears selection", () => {
  const ranged = { id: "ranged" };
  const invalid = { id: "invalid" };
  let state = reduceExplanationRangeState(
    createExplanationRangeState(),
    { type: "activate", card: ranged, selectable: true },
  );

  state = reduceExplanationRangeState(state, { type: "activate", card: invalid, selectable: false });
  assert.equal(state.selected, null);
  assert.equal(activeExplanationCard(state), null);
});

test("a valid range card toggles and outside activation clears it", () => {
  const ranged = { id: "ranged" };
  let state = createExplanationRangeState();
  state = reduceExplanationRangeState(state, { type: "activate", card: ranged, selectable: true });
  assert.equal(state.selected, ranged);
  state = reduceExplanationRangeState(state, { type: "enter", card: ranged });
  state = reduceExplanationRangeState(state, { type: "activate", card: ranged, selectable: true });
  assert.equal(state.selected, null);
  assert.equal(activeExplanationCard(state), null, "a second click hides the marker immediately");

  state = reduceExplanationRangeState(state, { type: "activate", card: ranged, selectable: true });
  state = reduceExplanationRangeState(state, { type: "enter", card: ranged });
  state = reduceExplanationRangeState(state, { type: "clear" });
  assert.equal(state.selected, null);
  assert.equal(activeExplanationCard(state), null, "an outside click clears hover and selection");
});
