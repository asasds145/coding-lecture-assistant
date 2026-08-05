# Code Explanation Scope Presentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한솔의 4번 조사 결과만 3~5분 안에 발표할 수 있는 오프라인 단일 HTML 슬라이드 덱을 만든다.

**Architecture:** `presentation/index.html` 하나에 4장의 마크업, 발표용 스타일, 슬라이드 상태 관리 JavaScript를 포함한다. `scripts/validate_presentation.py`는 Python 표준 라이브러리만 사용해 슬라이드 수, 필수 문구, 외부 의존성 부재, 조작 요소와 반응형 규칙을 검증한다.

**Tech Stack:** HTML5, CSS3, vanilla JavaScript, Python 3 표준 라이브러리

## Global Constraints

- 발표 범위는 “코드 해석 범위를 한 줄·문장·블록 중 어디에 둘 것인가?”의 4번 조사 결과만 포함한다.
- 슬라이드는 정확히 4장이다.
- 결과물은 외부 라이브러리와 네트워크 연결 없이 `presentation/index.html`만 열어 실행한다.
- 좌우 방향키, Space, 화면 버튼으로 이동할 수 있어야 한다.
- 16:9 발표 화면과 작은 모바일 화면에서 내용이 잘리지 않아야 한다.
- 기존 `Source/`, `WIKI/`, `SPEC/` 파일은 수정하지 않는다.

---

## File Structure

- Create: `presentation/index.html` — 공유 가능한 단일 HTML 발표 자료
- Create: `scripts/validate_presentation.py` — 콘텐츠와 구조를 검사하는 의존성 없는 검증 스크립트

### Task 1: 4장 콘텐츠와 발표 화면

**Files:**
- Create: `scripts/validate_presentation.py`
- Create: `presentation/index.html`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-08-05-code-explanation-scope-presentation-design.md`의 4장 구성과 문구
- Produces: `.slide` 요소 4개, `data-slide="1"`부터 `data-slide="4"`, 첫 장의 `.is-active` 상태

- [ ] **Step 1: 정적 구조 검증을 먼저 작성한다**

`scripts/validate_presentation.py`를 다음 검사로 만든다.

```python
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PRESENTATION = ROOT / "presentation" / "index.html"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def main() -> None:
    require(PRESENTATION.exists(), "presentation/index.html이 없습니다.")
    html = PRESENTATION.read_text(encoding="utf-8")

    require(html.count('class="slide') == 4, "슬라이드는 정확히 4장이어야 합니다.")
    for number in range(1, 5):
        require(f'data-slide="{number}"' in html, f"{number}장 식별자가 없습니다.")

    required_copy = (
        "코드 설명의 범위는 어디까지?",
        "왜 한 줄 기준이 아닌가",
        "문장 → 블록 → 함수 → 파일",
        "작게 시작하고, 필요할 때 깊게",
        "const message =",
        "let width = 10; let height = 20;",
        "score >= 80",
    )
    for text in required_copy:
        require(text in html, f"필수 문구가 없습니다: {text}")

    require("<link " not in html, "외부 스타일시트를 사용하면 안 됩니다.")
    require("<script src=" not in html, "외부 스크립트를 사용하면 안 됩니다.")
    print("presentation validation: PASS")


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: 검증을 실행해 실패를 확인한다**

Run: `python3 scripts/validate_presentation.py`

Expected: FAIL with `presentation/index.html이 없습니다.`

- [ ] **Step 3: 4장 HTML과 기본 스타일을 구현한다**

`presentation/index.html`에 다음 내용을 정확히 포함한다.

- 1장: 질문 `코드 설명의 범위는 어디까지?`, 결론 `완성된 문장 또는 작은 블록부터 설명한다.`
- 2장: `const message =` 다음 줄에 `name + "님, 안녕하세요";`가 이어지는 두 줄 한 문장, 한 줄 두 문장 `let width = 10; let height = 20;`, AST의 쉬운 정의
- 3장: `문장 → 블록 → 함수 → 파일` 단계, `score >= 80` 조건문, 기본 AI 카드와 클릭 후 상세 카드
- 4장: 완성 단위 감지, 미완성 코드 대기, 기존 카드 갱신, 교사 발화 우선, 학생 행동에 따른 확장

HTML은 `<!doctype html>`과 `lang="ko"`로 시작한다. `<head>`에는 UTF-8, viewport, 제목, 인라인 `<style>`만 둔다. `<body>`에는 `main.deck` 안의 `section.slide` 4개, 하단 `nav.controls`, 마지막 인라인 `<script>` 순서로 배치한다. 첫 번째 section만 `is-active` 클래스를 가지며, 각 section에는 `data-slide="1"`부터 `data-slide="4"`까지 부여한다.

CSS는 다음 디자인 토큰을 사용한다.

```css
:root {
  --ink: #f4f1e8;
  --muted: #9da9b8;
  --navy: #08111f;
  --panel: #101d2d;
  --cyan: #5eead4;
  --amber: #f6c453;
  --line: rgba(255, 255, 255, 0.12);
}
```

각 슬라이드는 `min-height: 100svh`를 사용하고, `.slide:not(.is-active)`는 `display: none`으로 숨긴다. 코드와 AI 카드가 함께 나오는 3장은 2열 그리드, 모바일에서는 1열로 전환한다.

- [ ] **Step 4: 정적 검증을 통과시킨다**

Run: `python3 scripts/validate_presentation.py`

Expected: `presentation validation: PASS`

- [ ] **Step 5: 첫 구현을 커밋한다**

```bash
git add presentation/index.html scripts/validate_presentation.py
git commit -m "코드 해석 범위 발표 자료 추가"
```

### Task 2: 발표 조작과 반응형 검증

**Files:**
- Modify: `scripts/validate_presentation.py`
- Modify: `presentation/index.html`

**Interfaces:**
- Consumes: Task 1의 `.slide`, `data-slide`, `.is-active`
- Produces: `showSlide(index)`, `moveSlide(delta)`, `toggleFullscreen()`, `currentIndex`, 이전·다음·전체화면 버튼, 진행 막대

- [ ] **Step 1: 상호작용 검증을 추가한다**

`main()`의 마지막 출력 전에 다음 검사를 추가한다.

```python
    interaction_fragments = (
        'id="prev-slide"',
        'id="next-slide"',
        'id="fullscreen"',
        'id="progress-bar"',
        'id="slide-counter"',
        "function showSlide(index)",
        "function moveSlide(delta)",
        "function toggleFullscreen()",
        'event.key === "ArrowRight"',
        'event.key === "ArrowLeft"',
        'event.key === " "',
        "@media (max-width: 760px)",
        "prefers-reduced-motion: reduce",
    )
    for fragment in interaction_fragments:
        require(fragment in html, f"발표 동작 요소가 없습니다: {fragment}")
```

- [ ] **Step 2: 검증을 실행해 실패를 확인한다**

Run: `python3 scripts/validate_presentation.py`

Expected: FAIL with the first missing interaction fragment.

- [ ] **Step 3: 내비게이션 JavaScript를 구현한다**

`presentation/index.html`의 인라인 스크립트에 다음 상태와 함수를 구현한다.

```js
const slides = [...document.querySelectorAll(".slide")];
const previousButton = document.querySelector("#prev-slide");
const nextButton = document.querySelector("#next-slide");
const fullscreenButton = document.querySelector("#fullscreen");
const counter = document.querySelector("#slide-counter");
const progressBar = document.querySelector("#progress-bar");
let currentIndex = 0;

function showSlide(index) {
  currentIndex = Math.max(0, Math.min(index, slides.length - 1));
  slides.forEach((slide, slideIndex) => {
    const active = slideIndex === currentIndex;
    slide.classList.toggle("is-active", active);
    slide.setAttribute("aria-hidden", String(!active));
  });
  previousButton.disabled = currentIndex === 0;
  nextButton.disabled = currentIndex === slides.length - 1;
  counter.textContent = `${currentIndex + 1} / ${slides.length}`;
  progressBar.style.width = `${((currentIndex + 1) / slides.length) * 100}%`;
}

function moveSlide(delta) {
  showSlide(currentIndex + delta);
}

async function toggleFullscreen() {
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    await document.documentElement.requestFullscreen();
  } else if (document.exitFullscreen) {
    await document.exitFullscreen();
  }
}

previousButton.addEventListener("click", () => moveSlide(-1));
nextButton.addEventListener("click", () => moveSlide(1));
fullscreenButton.addEventListener("click", toggleFullscreen);
document.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === " ") {
    event.preventDefault();
    moveSlide(1);
  }
  if (event.key === "ArrowLeft") {
    moveSlide(-1);
  }
});
showSlide(0);
```

버튼에는 `id="prev-slide"`, `id="next-slide"`, `id="fullscreen"`을 부여한다. 하단에는 `id="slide-counter"`와 내부 진행 요소 `id="progress-bar"`를 둔다.

- [ ] **Step 4: 접근성과 반응형 스타일을 완성한다**

```css
@media (max-width: 760px) {
  .slide { padding: 5rem 1.25rem 6rem; overflow-y: auto; }
  .split, .explanation-grid { grid-template-columns: 1fr; }
  .display-title { font-size: clamp(2.4rem, 12vw, 4rem); }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

비활성 슬라이드는 `aria-hidden="true"`, 활성 슬라이드는 `aria-hidden="false"`가 되도록 초기 마크업과 `showSlide()`를 맞춘다.

- [ ] **Step 5: 전체 검증을 통과시킨다**

Run: `python3 scripts/validate_presentation.py`

Expected: `presentation validation: PASS`

Run: `git diff --check`

Expected: no output and exit code 0.

- [ ] **Step 6: 브라우저에서 발표 동작을 확인한다**

Run: `python3 -m http.server 4173 --directory presentation`

Open: `http://127.0.0.1:4173`

Verify:

- 첫 화면에 1장 결론이 보인다.
- 오른쪽/Space 키로 4장까지 이동한다.
- 왼쪽 키로 이전 장으로 이동한다.
- 첫 장의 이전 버튼과 마지막 장의 다음 버튼이 비활성화된다.
- 진행 번호와 막대가 `1 / 4`부터 `4 / 4`까지 바뀐다.
- 1920×1080과 390×844에서 콘텐츠가 겹치거나 잘리지 않는다.

- [ ] **Step 7: 상호작용과 QA 수정을 커밋한다**

```bash
git add presentation/index.html scripts/validate_presentation.py
git commit -m "발표 내비게이션과 반응형 동작 추가"
```

### Task 3: 최종 인계 확인

**Files:**
- Verify: `presentation/index.html`
- Verify: `scripts/validate_presentation.py`

**Interfaces:**
- Consumes: Task 1~2의 완성된 발표 파일과 검증 스크립트
- Produces: 팀원에게 공유 가능한 단일 HTML 파일

- [ ] **Step 1: 최종 자동 검증을 실행한다**

Run: `python3 scripts/validate_presentation.py`

Expected: `presentation validation: PASS`

- [ ] **Step 2: 저장소 상태를 확인한다**

Run: `git status --short --branch`

Expected: 현재 브랜치가 `hansol/code-scope-presentation`이고 작업 트리가 깨끗하다.

- [ ] **Step 3: 공유 방법을 인계한다**

팀원에게 `presentation/index.html` 파일 하나를 전달하거나, 저장소에서 해당 파일을 내려받아 브라우저로 열도록 안내한다. 발표 조작은 `←`, `→`, `Space`, 화면 하단 버튼을 사용한다.
