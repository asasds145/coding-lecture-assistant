import test from "node:test";
import assert from "node:assert/strict";

import { ExplanationCoordinator } from "../src/explanation-coordinator.js";

test("automatic LLM calls are gated exclusively by code.unit.completed", async () => {
  let calls = 0;
  let cards = 0;
  const context = {
    buildMessages: ({ unit }) => [{ role: "user", content: unit.path }],
    recordCard: () => { cards += 1; },
  };
  const coordinator = new ExplanationCoordinator({
    adapter: {
      async stream(_messages, { onToken }) {
        calls += 1;
        onToken("설명");
        return "설명";
      },
    },
    context,
    hasApiKey: () => true,
  });

  assert.equal(coordinator.handleEvent({ type: "file.snapshot", path: "0:a.py" }), false);
  assert.equal(coordinator.handleEvent({ type: "transcript.final", text: "설명" }), false);
  assert.equal(coordinator.handleEvent({ type: "code.unit.completed", path: "0:a.py" }), true);
  await coordinator.queue;
  assert.equal(calls, 1);
  assert.equal(cards, 1);
});

test("no key means no automatic request", async () => {
  let calls = 0;
  let error;
  const coordinator = new ExplanationCoordinator({
    adapter: { stream: async () => { calls += 1; } },
    context: { buildMessages: () => [], recordCard: () => {} },
    hasApiKey: () => false,
    onError: (_card, value) => { error = value; },
  });
  assert.equal(coordinator.handleEvent({ type: "code.unit.completed" }), false);
  await coordinator.queue;
  assert.equal(calls, 0);
  assert.match(error.message, /API 키/);
});

test("the same code unit updates its existing card instead of adding a new one", async () => {
  let starts = 0;
  let reuses = 0;
  const card = {};
  const recorded = [];
  const coordinator = new ExplanationCoordinator({
    adapter: { stream: async () => "updated" },
    context: {
      buildMessages: () => [],
      recordCard: (value) => recorded.push(value),
    },
    hasApiKey: () => true,
    onStart: () => { starts += 1; return card; },
    onReuse: (value) => { assert.equal(value, card); reuses += 1; },
  });
  const unit = { type: "code.unit.completed", path: "0:main.py", unitKind: "statement", range: { start: 1, end: 2 } };
  coordinator.handleEvent({ ...unit, content: "x = 1" });
  coordinator.handleEvent({ ...unit, content: "x = 2" });
  await coordinator.queue;
  assert.equal(starts, 1);
  assert.equal(reuses, 1);
  assert.equal(recorded[0].unitKey, recorded[1].unitKey);
});
