import test from "node:test";
import assert from "node:assert/strict";

import { SessionCloseCoordinator } from "../src/session-close.js";
import { MemoryStorage } from "./test-helpers.js";

test("duplicate session.ended runs summary and profile validation exactly once", async () => {
  let calls = 0;
  const storage = new MemoryStorage();
  const adapter = {
    async stream(_messages, { onToken }) {
      calls += 1;
      onToken("오늘 배운 내용\n");
      onToken("수준 적합성 및 따라오기 점검");
      return "오늘 배운 내용\n수준 적합성 및 따라오기 점검";
    },
  };
  const context = {
    buildClosingMessages: () => [{ role: "user", content: "close" }],
    localClosingFallback: () => "fallback",
  };
  const coordinator = new SessionCloseCoordinator({ sessionId: "s", storage, adapter, context });
  const [first, duplicate] = await Promise.all([coordinator.handle(), coordinator.handle()]);
  const afterReload = await new SessionCloseCoordinator({ sessionId: "s", storage, adapter, context }).handle();

  assert.equal(calls, 1);
  assert.equal(first.text, duplicate.text);
  assert.equal(afterReload.called, false);
  assert.match(afterReload.text, /오늘 배운 내용/);
});

test("network failure still returns a local closing screen", async () => {
  const coordinator = new SessionCloseCoordinator({
    sessionId: "offline",
    storage: new MemoryStorage(),
    adapter: { stream: async () => { throw new Error("offline"); } },
    context: {
      buildClosingMessages: () => [],
      localClosingFallback: () => "로컬 마무리",
    },
  });
  const result = await coordinator.handle();
  assert.equal(result.fallback, true);
  assert.equal(result.text, "로컬 마무리");
});
