# AI Code Range Marker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI 설명 카드와 강사 코드의 시작·끝 행을 카드 라벨과 코드 우측 범위 표시로 연결한다.

**Architecture:** 기존 `code.unit.completed`의 `path`와 `range`를 정규화하는 작은 웹 유틸리티를 추가한다. 카드 hover/click 상태는 `app.js`에서 관리하고, 이미 렌더링된 `.code-line`에 범위 클래스를 적용해 서버나 코드 렌더링 프로토콜을 바꾸지 않는다.

**Tech Stack:** Browser ES modules, DOM API, CSS, Node.js built-in test runner

## Global Constraints

- 기존 `code.unit.completed` 이벤트만 사용하고 서버와 강사용 확장을 수정하지 않는다.
- 동시에 표시하는 코드 범위는 하나뿐이다.
- 범위가 없거나 현재 강사 파일과 경로가 다른 카드는 코드 화면을 강조하지 않는다.
- 모바일 레이아웃을 추가하거나 변경하지 않는다.

---

### Task 1: 코드 범위 정규화와 라벨 생성

**Files:**
- Create: `Product/SPEC_commit_17/web/src/code-range.js`
- Create: `Product/SPEC_commit_17/web/test/code-range.test.js`

**Interfaces:**
- Consumes: `unit.range` 또는 `unit.changeRange`의 `startLine`, `endLine`
- Produces: `normalizeCodeRange(range, lineCount) -> { startLine, endLine } | null`, `formatCodeRange(unit, lineCount?) -> string`

- [ ] **Step 1: 범위 정규화와 라벨 테스트를 작성한다**

```js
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
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: `npm --workspace web test -- --test-name-pattern="range|formats"`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/code-range.js`.

- [ ] **Step 3: 최소 범위 유틸리티를 구현한다**

```js
function displayPath(path) {
  return String(path || "").replace(/^\d+:/, "") || "파일 없음";
}

export function normalizeCodeRange(range, lineCount = Number.POSITIVE_INFINITY) {
  if (!range) return null;
  const startLine = Number(range.startLine ?? range.start?.line);
  const endLine = Number(range.endLine ?? range.end?.line);
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine) return null;
  const safeEnd = Math.min(endLine, Math.max(1, Number(lineCount) || 1));
  if (startLine > safeEnd) return null;
  return { startLine, endLine: safeEnd };
}

export function formatCodeRange(unit, lineCount) {
  const range = normalizeCodeRange(unit?.range ?? unit?.changeRange, lineCount);
  if (!range) return displayPath(unit?.path);
  return `${displayPath(unit?.path)} · ${range.startLine}–${range.endLine}행`;
}
```

- [ ] **Step 4: 범위 테스트를 통과시킨다**

Run: `npm --workspace web test -- --test-name-pattern="range|formats"`

Expected: 3 tests PASS.

- [ ] **Step 5: 유틸리티를 커밋한다**

```bash
git add Product/SPEC_commit_17/web/src/code-range.js Product/SPEC_commit_17/web/test/code-range.test.js
git commit -m "AI 설명 코드 범위 유틸리티 추가"
```

### Task 2: 설명 카드와 강사 코드 범위 연결

**Files:**
- Modify: `Product/SPEC_commit_17/web/src/app.js:22-205, 300-330, 560-590`
- Modify: `Product/SPEC_commit_17/web/styles.css:320-360, 430-490`
- Modify: `Product/SPEC_commit_17/tests/e2e/student-page-contract.test.js`

**Interfaces:**
- Consumes: Task 1의 `formatCodeRange(unit, lineCount)`와 `normalizeCodeRange(range, lineCount)`
- Produces: `applyExplanationRange(unit)`, 카드 hover/click 선택, `.ai-explanation-range`, `.ai-explanation-range-start`, `.range-selected`

- [ ] **Step 1: 화면 계약 테스트에 카드와 코드 범위 클래스 요구사항을 추가한다**

```js
test('AI cards expose code ranges and the teacher pane has range marker styles', () => {
  const app = read('web/src/app.js');
  const css = read('web/styles.css');
  assert.match(app, /formatCodeRange/);
  assert.match(app, /ai-explanation-range/);
  assert.match(app, /pointerenter/);
  assert.match(app, /pointerleave/);
  assert.match(css, /\.code-line\.ai-explanation-range/);
  assert.match(css, /data-explanation-label/);
});
```

- [ ] **Step 2: 화면 계약 테스트가 실패하는지 확인한다**

Run: `npm run test:e2e`

Expected: FAIL because `app.js` and `styles.css` do not contain the range bindings.

- [ ] **Step 3: 카드 범위 라벨과 단일 선택 상태를 `app.js`에 추가한다**

```js
import { formatCodeRange, normalizeCodeRange } from "./code-range.js";

let hoveredExplanationCard = null;
let selectedExplanationCard = null;

function cardUnit(card) {
  return cardMetadata.get(card)?.unit ?? null;
}

function applyExplanationRange(unit) {
  const lines = [...elements.teacherCode.querySelectorAll(".code-line")];
  lines.forEach((line) => {
    line.classList.remove("ai-explanation-range", "ai-explanation-range-start");
    line.removeAttribute("data-explanation-label");
  });
  if (!unit || unit.path !== state.teacherPath) return;
  const range = normalizeCodeRange(unit.range ?? unit.changeRange, lines.length);
  if (!range) return;
  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    if (lineNumber < range.startLine || lineNumber > range.endLine) return;
    line.classList.add("ai-explanation-range");
    if (lineNumber === range.startLine) {
      line.classList.add("ai-explanation-range-start");
      line.dataset.explanationLabel = `AI 설명 범위 ${range.startLine}–${range.endLine}`;
    }
  });
}

function refreshExplanationRange() {
  document.querySelectorAll(".explanation-card.range-selected").forEach((card) => card.classList.remove("range-selected"));
  const activeCard = hoveredExplanationCard || selectedExplanationCard;
  if (selectedExplanationCard) selectedExplanationCard.classList.add("range-selected");
  applyExplanationRange(activeCard ? cardUnit(activeCard) : null);
}
```

`createCard()`에서 카드 경로를 다음처럼 설정하고 범위가 있는 카드에만 상호작용을 연결한다.

```js
const unitRange = normalizeCodeRange(unit?.range ?? unit?.changeRange);
card.querySelector(".card-path").textContent = options.pathLabel || formatCodeRange(unit || { path: state.teacherPath });
if (unitRange) {
  card.addEventListener("pointerenter", () => {
    hoveredExplanationCard = card;
    refreshExplanationRange();
  });
  card.addEventListener("pointerleave", () => {
    if (hoveredExplanationCard === card) hoveredExplanationCard = null;
    refreshExplanationRange();
  });
  card.addEventListener("click", () => {
    selectedExplanationCard = selectedExplanationCard === card ? null : card;
    refreshExplanationRange();
  });
}
```

`onReuse`에서 `.card-path`를 `formatCodeRange(unit)`로 갱신하고, `renderCodeLayout()`에서 `renderCode(elements.teacherCode, ...)` 직후 `refreshExplanationRange()`를 호출한다. 문서 클릭 시 `.explanation-card` 밖이면 선택을 해제한다.

```js
document.addEventListener("click", (event) => {
  if (event.target.closest?.(".explanation-card")) return;
  selectedExplanationCard = null;
  refreshExplanationRange();
});
```

- [ ] **Step 4: 코드 우측 브래킷과 카드 선택 CSS를 추가한다**

```css
.code-line { position: relative; display: block; padding-right: 132px; }

.code-line.ai-explanation-range {
  background: rgba(121, 168, 255, .07);
  box-shadow: inset -2px 0 rgba(121, 168, 255, .72);
}

.code-line.ai-explanation-range-start::after {
  content: attr(data-explanation-label);
  position: absolute;
  top: 2px;
  right: 10px;
  color: var(--blue);
  font: 9px/1.4 var(--mono);
  white-space: nowrap;
}

.explanation-card.range-selected {
  border-color: rgba(121, 168, 255, .65);
}
```

- [ ] **Step 5: 다른 파일과 범위 없는 질문 카드 예외를 확인한다**

Run: `npm --workspace web test && npm run test:e2e`

Expected: web tests and all E2E contract tests PASS. A card whose `path !== state.teacherPath` retains its `파일 · 행` label but applies zero `.ai-explanation-range` classes.

- [ ] **Step 6: 브라우저에서 한 번 확인한다**

Run the existing 3100 server, open `http://localhost:3100/?sessionId=classroom3`, create one explanation card, then verify:

- Hover shows one right-side `AI 설명 범위` marker.
- Pointer leave restores the clicked card or clears the marker.
- Clicking a second card removes the first range.
- Clicking outside all cards clears the range.

- [ ] **Step 7: UI 연결을 커밋한다**

```bash
git add Product/SPEC_commit_17/web/src/app.js Product/SPEC_commit_17/web/styles.css Product/SPEC_commit_17/tests/e2e/student-page-contract.test.js
git commit -m "AI 설명 카드에 코드 범위 표시 연결"
```
