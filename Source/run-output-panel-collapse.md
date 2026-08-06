---
제목: 실행 출력 패널이 0px로 눌리는 문제와 리사이즈 가능한 분할선
작성자: 김태훈
종류: 설계
날짜: 2026-08-06
---

# 실행 출력 패널이 0px로 눌리는 문제와 리사이즈 가능한 분할선

## 증상

학생 웹 뷰에서 코드 뷰 아래 "실행 출력" 패널의 안내문("아직 실행 출력이 없습니다.")이
아래쪽이 잘린 채 그려진다. 오른쪽에 스크롤바가 생기고, 스크롤하면 잘린 글자를 볼 수
있다. 정작 그 패널 **아래에는 200px이 넘는 빈 공간**이 남아 있다.

발견 당시 화면 상태: 강사 파일을 따라가는 중(복귀 배너 숨김), 자막 off, 실행 전(대기).

첫눈에는 "칸은 한 줄 크기인데 글자가 그보다 넓어서 잘린다"처럼 보인다. 하지만 실제로는
**출력 칸의 내용 영역 높이가 0px**이고 padding 20px만 남아 있는 상태다. 즉 텍스트 문제가
아니라 레이아웃 붕괴다. 이 착시가 어디서 오는지는 아래 3절에 적었다.

## 원인

추측이 아니라 측정으로 확정했다 (측정 방법은 맨 아래 "재현 방법" 참고). 원인은 서로
독립적인 두 가지가 겹친 것이다.

### 1. `display: none` 패널은 그리드 아이템이 아니다 → 배치가 한 칸씩 밀린다

`.workspace-panel`은 5행 템플릿이다 (`web/styles.css:204`):

```css
grid-template-rows: auto auto minmax(0, 1fr) auto minmax(115px, 24vh);
/*                  ①툴바  ②복귀배너 ③코드뷰      ④자막  ⑤실행출력 */
```

자식 5개(`web/index.html:56, 64, 69, 80, 86`)와 1:1로 대응하도록 쓴 템플릿이다. 그런데
복귀 배너와 자막 패널은 `.hidden { display: none !important }`(`web/styles.css:46`)로
숨는다.

`display: none` 요소는 박스를 아예 만들지 않으므로 **그리드 아이템이 아니다**. 자리를
비워두는 게 아니라 목록에서 빠지고, 뒤 형제들이 앞 행으로 당겨진다. 그래서 항상 보이는
3개만 남으면 배치가 이렇게 밀린다:

| 복귀 배너 | 자막 | 코드 뷰가 들어가는 행 | 실행 출력이 들어가는 행 | ⑤행(설계상 실행 출력용) |
| --- | --- | --- | --- | --- |
| 숨김 | 숨김 | ② `auto` | ③ `minmax(0, 1fr)` | 빈칸 |
| 숨김 | 보임 | ② `auto` | ④ `auto` (자막이 ③으로) | 빈칸 |
| 보임 | 숨김 | ③ `1fr` | ④ `auto` | 빈칸 |
| 보임 | 보임 | ③ `1fr` | ⑤ `minmax(115px, 24vh)` | 실행 출력 |

즉 **둘 다 보일 때만** 의도한 배치가 나온다. 화면 아래에 남는 빈 공간의 정체가 바로 이
쓰이지 않은 ⑤행이다 — 아이템이 없어도 명시된 트랙은 최소 크기(여기선 `24vh`까지 자란
214.8px)를 차지한다.

### 2. `auto` 행이 `fr` 행보다 먼저 남은 공간을 가져간다 → 밀려 들어간 ③행이 0px

그리드 트랙 크기 결정 순서가 핵심이다:

1. 각 행의 base = min-content, growth limit = max-content
2. **maximize tracks** — 남은 공간을 growth limit까지 균등 분배 (`auto` 행이 여기서 큰다)
3. **expand flexible tracks** — 그러고 **남은** 공간을 `fr` 행에 나눠준다

코드 뷰가 밀려 들어간 ②행은 `auto`다. 코드 pre가 `flex: 1; min-height: 0`
(`web/styles.css:325`)이라서 코드 스테이지의 min-content는 31px(pane 헤더만)이지만
max-content는 코드 전체 높이(측정 1212px)다. 즉 "필요하면 0까지 작아지지만 공간이 있으면
끝까지 커지는" 행이다. 2단계에서 이 행이 남은 공간을 전부 흡수하고, 3단계에 도달했을 때
실행 출력이 들어간 ③ `minmax(0, 1fr)` 행에는 **0px**만 남는다.

측정치가 그대로 이 계산과 일치한다 (viewport 1512×895, 코드 60줄):
사용된 행 높이 = `48px / 574.203px / 0px / 0px / 214.797px`.
(수동 계산: base 합 48+31+0+0+115=194 → 남은 643을 ②와 ⑤에 균등 분배 → ⑤는 214.8에서
상한, 나머지 543.2가 ②로 → 574.2. 남은 공간 0 → ③은 0px.)

### 3. 0px 박스 안에서 벌어지는 일 — 왜 "글자 잘림"으로 보였나

③행이 0px이 되면 `.console-panel` 박스 높이는 테두리 1px뿐이다. 그런데 `overflow`가
visible이라 자식은 박스 밖에 그려져 눈에는 보인다. 그 안에서:

- 헤더는 `height: 28px`(`web/styles.css:377`)인데 `flex-shrink` 기본값이 1이라
  min-content인 **14px까지 눌린다**(측정값).
- `pre`는 `min-height: 0`이라 내용 높이 0 → 박스 높이 20px = `padding: 10px 12px`뿐.
- 여기에 `web/src/app.js:326`의 `elements.output.scrollTop = elements.output.scrollHeight`가
  조건 없이 실행되어 scrollTop이 17px로 밀린다. 한 줄짜리 안내문이 위로 끌려가 반쯤
  잘려 보이고, 내용(37px) > 상자(20px)이므로 스크롤바가 뜬다.

이 강제 스크롤이 원인을 **텍스트 문제로 위장했다.** 실제 고칠 곳은 텍스트가 아니라 행
높이다.

### 4. 같은 원인의 다른 얼굴들 (전부 측정 확인)

- **자막을 켜면 잘림이 자막 패널로 옮겨간다.** 자막이 ③(0px) 행으로 들어가고 실행 출력은
  ④ `auto`로 가서 정상으로 보인다. (자막 패널 clientH 18 < scrollH 35)
- **복귀 배너가 보이는 상태에서 출력이 40줄 쌓이면 코드 뷰가 사라진다.** 실행 출력이 ④
  `auto` 행이므로 max-content까지 자라고, 코드 뷰가 들어간 ③ `1fr`이 0px이 된다.
  측정: 행 = `48 / 33 / 0 / 541.2 / 214.8`, 코드 스테이지 높이 **0px**.
- 따라서 이건 "출력 패널 하나가 작다"가 아니라 **어느 패널이 눌릴지가 무관한 토글에 따라
  바뀌는** 문제다. 증상만 보고 패널 하나를 키우는 식으로 고치면 다른 조합에서 재발한다.

측정표 (viewport 1512×895, 코드 60줄, 출력은 안내문 한 줄):

| 복귀 배너 | 자막 | 사용된 행 높이 5개 | 실행 출력 `pre` | 판정 |
| --- | --- | --- | --- | --- |
| 숨김 | 숨김 | 48 / 574.2 / **0** / 0 / 214.8(빈칸) | h 20, 내용 0, scrollTop 17 | **잘림** (발견된 상황) |
| 숨김 | 보임 | 48 / 508.2 / **0** / 66 / 214.8(빈칸) | h 37 정상 | 대신 **자막이 잘림** |
| 보임 | 숨김 | 48 / 33 / 475.2 / 66 / 214.8(빈칸) | h 37 정상 | 출력 길어지면 **코드 뷰 0px** |
| 보임 | 보임 | 48 / 33 / 505.2 / 36 / 214.8 | h 185.8 정상 | 의도한 레이아웃 |

## 해결

방향: **사람이 높이를 정하게 한다** (드래그 분할선 + 접기). 강의 중에는 코드와 출력의
중요도가 순간마다 뒤집히므로 "몇 vh가 옳은가"에 고정 정답이 없다. 비율을 더 잘 고르는
대신 고르는 일을 학생에게 넘긴다.

### 1) 배치를 명시한다 — 이것만으로 잘림은 사라진다 (필수)

```css
.workspace-panel {
  --console-h: 220px;                /* 분할선이 갱신하는 단 하나의 값 */
  grid-template-rows: auto auto minmax(0, 1fr) auto var(--console-h);
}
/* Why explicit rows: a display:none panel is not a grid item, so auto-placement
   silently pulls later panels into the wrong row. Naming each row makes the
   layout independent of which optional panels happen to be visible. */
.code-toolbar  { grid-row: 1; }
#follow-banner { grid-row: 2; }
#code-stage    { grid-row: 3; }   /* 공간을 양보하는 쪽만 1fr */
#caption-panel { grid-row: 4; }
.console-panel { grid-row: 5; }

/* Why: the header carries the run status; it must never be the thing that
   shrinks when the row is tight. */
.console-panel header { flex: 0 0 auto; }
```

같은 조건에서 측정 검증: 행 = `48 / 0 / 569 / 0 / 220`, 헤더 28px(설계값 유지),
출력 `pre` 191px, `scrollHeight == clientHeight`, `scrollTop 0` → 잘림·스크롤바 없음.

대안으로 `grid-template-areas`에 행 이름을 붙이는 방법도 효과는 같다. 이름을 붙이면
"이 행은 무엇인가"가 CSS만 읽어도 드러나는 대신 5개 이름을 새로 만들고 유지해야 한다.
지금은 자식마다 `grid-row` 한 줄이 더 작은 변경이라 그쪽을 고른다 — 행 수가 늘거나
반응형으로 순서가 바뀌기 시작하면 areas로 옮기는 게 낫다.

### 2) 분할선 (드래그로 높이 조절)

- 콘솔 헤더 위 경계에 6px 높이의 핸들. `pointerdown → setPointerCapture → pointermove`로
  `--console-h`를 갱신한다. 포인터 캡처를 쓰는 이유: 드래그 중 커서가 코드 뷰나
  iframe 위로 벗어나도 이벤트를 계속 받는다.
- clamp 범위는 JS에서 계산한다: 최소 = 헤더 28px + 한 줄 37px, 최대 = 워크스페이스 높이 −
  코드 뷰 최소(예: 160px). CSS `clamp()`로 못 하는 이유는 최대값이 자막·배너 표시 여부에
  따라 달라지기 때문이다.
- 드래그 중에만 `user-select: none`을 걸고 끝나면 되돌린다. 코드 뷰는 학생이 텍스트를
  선택하는 영역이고, 그 선택 복원 로직(`selection-restore-across-rerenders.md`)과 얽히면
  안 된다.
- 마지막 높이는 localStorage에 저장한다. 학생마다 선호가 다르고 세션 재접속·새로고침이
  잦아서, 매번 다시 끌게 하면 기능이 없는 것과 비슷해진다.
- 접근성: 핸들에 `role="separator" aria-orientation="horizontal" tabindex="0"`,
  위/아래 방향키로 16px 단위 조절. 마우스만 되는 분할선은 키보드 사용자에게는 여전히
  고정 레이아웃이다.

### 3) 접기 / 펼치기

- 헤더 클릭(또는 헤더의 토글 버튼)으로 접는다. 접힘 = `--console-h: 28px` **그리고
  `pre`를 `display: none`**.
- `pre`를 남긴 채 행 높이만 줄이면 지금과 똑같은 "내용 높이 0 + padding 20px" 상태가 되어
  잘린 한 줄이 다시 보인다. 접기는 **높이 축소가 아니라 내용 제거**로 구현해야 한다 —
  이번 버그가 가르쳐 준 것과 정확히 같은 함정이다.
- 접힌 동안 새 출력이 오면 헤더에 배지(● 또는 "새 출력")를 띄운다. 안 그러면 학생이 실행
  결과가 나온 줄도 모른다.

### 4) 자동 스크롤을 조건부로 (`web/src/app.js:326`)

```js
// Why conditional: an unconditional scrollTop = scrollHeight yanks the view away
// from a student who scrolled up to read the first line of a traceback — and in a
// zero-height box it also fakes a "text is clipped" bug (see 원인 3).
const atBottom = el.scrollHeight - el.clientHeight - el.scrollTop < 4;
// ...render output...
if (atBottom) el.scrollTop = el.scrollHeight;
```

- 트레이스백에서 제일 중요한 건 **첫 줄**(에러 종류)인데 지금은 항상 끝으로 끌려간다.
- 4px 여유를 두는 이유: 행 높이가 214.797px처럼 소수라서 세 값이 정확히 맞아떨어지지
  않는다. 여유 없이 `=== 0`으로 판정하면 자동 스크롤이 간헐적으로 죽는다.

## 리스크

- **이 회귀는 지금의 유닛 테스트로 못 잡는다.** jsdom은 레이아웃을 계산하지 않아
  `clientHeight`가 항상 0이다 — 브라우저 없이는 "0px로 눌림"을 원리적으로 감지할 수 없다.
  헤드리스 브라우저 스모크 테스트가 필요하고, 그 대가로 CI에 브라우저 의존이 생긴다.
  판정식: 빈 상태에서 `#output-console`의 `scrollHeight === clientHeight && scrollTop === 0`,
  `.console-panel` 높이 ≥ 120px, **자막 on/off × 배너 on/off 4조합 전부**.
- 900px 이하 미디어쿼리에서는 `.app-grid`가 1열 세로 스택이고 `body`가 스크롤된다
  (`web/styles.css:540~`). 그 폭에서는 `--console-h`를 무시(`auto`)해야 한다. 안 그러면
  모바일에서 콘솔이 고정 높이로 굳는다.
- `--console-h`를 픽셀로 저장하므로 창을 크게 줄이면 코드 뷰가 최소 높이 아래로 밀릴 수
  있다 → `resize` 시 clamp를 다시 적용해야 한다.
- 이번 수정과 별개지만 인접한 지뢰: `.app-grid { height: calc(100vh - 58px) }`
  (`web/styles.css:105`)는 topbar 높이 58px(`web/styles.css:51`)을 숫자로 복제한 것이다.
  topbar를 손대는 순간 조용히 어긋난다.

## 열린 질문

- 기본 콘솔 높이 220px, 코드 뷰 최소 160px이 실제 수업 화면에서 적당한가? 실제 강의
  해상도로 한 번 확인이 필요하다.
- 접힘 상태를 세션 간 기억할까? 접힌 채로 새 수업을 시작하면 첫 실행 결과를 놓친다.
- 배너·자막이 동시에 뜰 때 코드 뷰에 얼마를 남길까? 자막을 코드 뷰 위 오버레이로 띄우는
  선택지도 있다 — 그러면 ④행이 사라져 배치 자체가 단순해진다.
- 강사 화면(VS Code 확장)에도 같은 문제가 있나? 확장은 VS Code 웹뷰 레이아웃을 따르므로
  별개로 확인이 필요하다.

## 재현 방법

실제 페이지는 세션과 WebSocket이 있어야 뜨므로, 마크업과 스타일시트는 그대로 두고
런타임만 정적 대역으로 교체해 측정했다 — 문제가 CSS 레이아웃이라 런타임을 그대로 살릴
필요가 없고, `app.js`가 DOM에 넣는 결과만 재현하면 된다.

1. `web/index.html`을 그대로 복사하고 `styles.css`·`vendor/theme.css` 경로만 상대경로로
   바꾼다. `app.js`(ES 모듈)는 제거한다.
2. 대신 인라인 스크립트로 `app.js`가 하는 일만 재현한다: `code-renderer.js:117` 형식의
   `.code-line` span 60줄을 `#teacher-code`에 넣고, `#output-console`에 안내문을 넣고,
   `app.js:326`의 강제 `scrollTop`을 실행한다.
3. `getComputedStyle(.workspace-panel).gridTemplateRows`(사용된 행 높이가 px로 나온다)와
   각 패널의 `getBoundingClientRect()` / `clientHeight` / `scrollHeight` / `scrollTop`을
   JSON으로 DOM에 써 넣는다.
4. `Google Chrome --headless=new --window-size=1512,982 --dump-dom file://…`로 그 JSON을
   꺼낸다. `.hidden` 클래스를 붙였다 떼며 4조합을 각각 측정한다.

`gridTemplateRows`의 계산된 값이 결정적 증거다 — 어느 행이 0px인지, 어느 행이 비어 있는지
한 줄로 보인다. 레이아웃 버그를 스크린샷으로 토론하기 전에 이 값을 먼저 보는 습관이 낫다.
