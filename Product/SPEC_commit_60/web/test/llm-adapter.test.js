import test from "node:test";
import assert from "node:assert/strict";

import {
  loadApiKey,
  OpenAICompatibleAdapter,
  saveApiKey,
} from "../src/llm-adapter.js";
import { MemoryStorage } from "./test-helpers.js";

test("API key defaults to sessionStorage and only persists by opt-in", () => {
  const sessionStorageRef = new MemoryStorage();
  const localStorageRef = new MemoryStorage();
  const stores = { sessionStorageRef, localStorageRef };

  saveApiKey(stores, "session-secret", false);
  assert.equal(loadApiKey(stores), "session-secret");
  assert.equal(localStorageRef.values.size, 0);

  saveApiKey(stores, "remembered-secret", true);
  assert.equal(loadApiKey(stores), "remembered-secret");
  assert.equal(sessionStorageRef.values.size, 0);
});

test("OpenAI-compatible adapter parses chunked SSE streams", async () => {
  const encoder = new TextEncoder();
  const streamText = [
    'data: {"choices":[{"delta":{"content":"안녕"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"하세요"}}]}\n\n',
    "data: [DONE]\n\n",
  ].join("");
  const pieces = [streamText.slice(0, 19), streamText.slice(19, 67), streamText.slice(67)];
  let request;
  const adapter = new OpenAICompatibleAdapter({
    endpoint: "https://llm.example/v1/chat/completions",
    model: "lecture-model",
    getApiKey: () => "student-key",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(new ReadableStream({
        start(controller) {
          pieces.forEach((piece) => controller.enqueue(encoder.encode(piece)));
          controller.close();
        },
      }), { status: 200, headers: { "Content-Type": "text/event-stream" } });
    },
  });
  const tokens = [];
  const result = await adapter.stream([{ role: "user", content: "설명" }], {
    onToken: (token) => tokens.push(token),
  });

  assert.equal(result, "안녕하세요");
  assert.deepEqual(tokens, ["안녕", "하세요"]);
  assert.equal(request.url, "https://llm.example/v1/chat/completions");
  assert.equal(request.options.headers.Authorization, "Bearer student-key");
  assert.deepEqual(JSON.parse(request.options.body), {
    model: "lecture-model",
    messages: [{ role: "user", content: "설명" }],
    stream: true,
  });
});

// Every other adapter test injects fetchImpl, so none of them exercise the default.
// A bare `globalThis.fetch` default used to leak the adapter instance in as fetch's
// receiver, which browsers reject at runtime while Node's tests stayed green.
test("default fetchImpl keeps the global receiver", async () => {
  const originalFetch = globalThis.fetch;
  let receiver = null;
  globalThis.fetch = function stubFetch() {
    receiver = this;
    return new Response("data: [DONE]\n\n", { status: 200 });
  };
  try {
    const adapter = new OpenAICompatibleAdapter({
      endpoint: "https://llm.example/v1/chat/completions",
      model: "lecture-model",
      getApiKey: () => "student-key",
    });
    await adapter.stream([{ role: "user", content: "설명" }]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(receiver, globalThis);
});

test("missing API key does not start a network call", async () => {
  let calls = 0;
  const adapter = new OpenAICompatibleAdapter({
    endpoint: "https://llm.example",
    model: "model",
    getApiKey: () => "",
    fetchImpl: async () => { calls += 1; },
  });
  await assert.rejects(() => adapter.stream([]), /API 키/);
  assert.equal(calls, 0);
});
