import test from "node:test";
import assert from "node:assert/strict";

import { PromptContextStore } from "../src/prompt-context.js";

test("explanation prompt contains every required context layer", () => {
  const context = new PromptContextStore({ level: "고급", preference: "개념 중심" });
  context.recordTree({ roots: [{ path: "0:", children: [{ path: "0:main.py" }] }] });
  context.recordActive({
    path: "0:main.py",
    content: "raise RuntimeError('boom')",
    changeRange: { start: 0, end: 5 },
    version: 9,
  });
  context.recordOutput("Traceback: RuntimeError: boom");
  context.recordFinalTranscript("이 예외가 왜 발생하는지 봅시다.");
  for (let index = 1; index <= 5; index += 1) {
    context.recordCard({ path: "0:main.py", content: `설명 ${index}` });
  }

  const text = context.buildMessages({ unit: { range: { start: 1, end: 4 } } })[1].content;
  assert.match(text, /수준=고급; 선호=개념 중심/);
  assert.match(text, /0:main\.py/);
  assert.match(text, /롤링 요약 약 200자/);
  assert.match(text, /설명 3/);
  assert.doesNotMatch(text, /설명 1\n설명 2\n설명 3/);
  assert.match(text, /raise RuntimeError/);
  assert.match(text, /"start":1/);
  assert.match(text, /Traceback/);
  assert.match(text, /이 예외가 왜 발생/);
  assert.ok(context.rollingSummary.length <= 200);
});

test("rolling summary refreshes only on each fifth card", () => {
  const context = new PromptContextStore();
  for (let index = 0; index < 4; index += 1) context.recordCard({ content: `card-${index}` });
  assert.equal(context.rollingSummary, "");
  context.recordCard({ content: "card-4" });
  const first = context.rollingSummary;
  context.recordCard({ content: "card-5" });
  assert.equal(context.rollingSummary, first);
});

test("a queued code unit keeps its own full source instead of a later active snapshot", () => {
  const context = new PromptContextStore();
  context.recordActive({ path: "0:later.py", content: "later = True" });
  const text = context.buildMessages({
    unit: { path: "0:first.py", content: "first = True", range: { start: 0, end: 5 }, sourceSequence: 7 },
  })[1].content;
  assert.match(text, /경로: 0:first\.py/);
  assert.match(text, /first = True/);
  assert.doesNotMatch(text, /later = True/);
});

test("local closing fallback is available without an API", () => {
  const context = new PromptContextStore({ level: "초급", preference: "예제 중심" });
  context.recordCard({ content: "반복문은 같은 작업을 여러 번 실행합니다." });
  const fallback = context.localClosingFallback();
  assert.match(fallback, /오늘 배운 내용/);
  assert.match(fallback, /수준 적합성 및 따라오기 점검/);
  assert.match(fallback, /자동 검증을 실행하지 못했습니다/);
});
