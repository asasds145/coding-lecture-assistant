---
제목: 학생 웹 디자인 템플릿 — 색과 폰트만 바꾸는 4종 선택제
작성자: EHoon
종류: 설계
날짜: 2026-08-06
---

# 학생 웹 디자인 템플릿

## 왜 이걸 정하는가

학생 웹의 현재 배색에 세 가지 불만이 있었다. 강조색 하나가 화면 전체에 과하게
쓰이고, 배경이 너무 어둡고 차가우며, 3분할이 답답하다는 것이다.

그런데 배색 취향은 사람마다 갈린다. 하나를 골라 강제하면 나머지 사람이 같은
불만을 갖는다. 그래서 **하나로 정하지 않고 학생이 고르게 한다.** 수업을 한 시간
넘게 들여다보는 화면이므로, 눈에 맞는 배색을 고를 수 있는 편익이 크다.

동시에 **레이아웃은 건드리지 않는다.** 3분할 구조는 첫 리허설을 통과한 검증된
구조이고, 레이아웃을 템플릿마다 다르게 하면 테스트 대상이 4배가 된다. 답답함은
이미 있는 패널 너비 조절 기능으로 학생이 직접 푼다.

## 무엇을 정했는가

디자인 템플릿 4종을 두고, 학생이 설정에서 고른다. 기본값은 현재 디자인이다.

| ID | 표시 이름 | 성격 | 기본 |
| --- | --- | --- | --- |
| `classroom-dark` | 클래스룸 다크 | 현재 디자인. 편집기 계열 다크, 정보 밀도 높음 | **기본값** |
| `reading-room` | 리딩룸 | 종이빛 웜 라이트. 설명 본문만 세리프 | |
| `warm-dark` | 웜 다크 | 따뜻한 다크. 파란기 제거, 앰버 강조색 1개 | |
| `notebook` | 노트북 | 쿨 라이트 + 바이올렛. 학습 플랫폼 계열 | |

**템플릿이 바꾸는 것은 셋뿐이다:** 색 토큰, 폰트 스택, 신택스 하이라이팅 배색.

**템플릿이 바꾸지 않는 것:** grid 정의, 패널 너비, 여백, 글자 크기, 요소 위치,
DOM 구조. 즉 CSS 변수 값만 갈아끼우고 규칙(selector)은 추가하지 않는다. 이
제약이 지켜지는지는 "템플릿 정의 블록에 `width`/`height`/`padding`/`margin`/
`grid`/`flex`/`position` 속성이 없다"로 기계 검사할 수 있다.

## 선행 작업 — 토큰 계약 정리 (구현 전 필수)

현재 `Product/SPEC_commit_17/web/styles.css` 는 이 기능을 바로 받을 수 없다.
세 가지를 먼저 정리해야 한다.

**1. `:root` 가 두 번 선언돼 있다.** 1–18행(민트/네이비)과 629–646행(편집기 계열)이
같은 16개 토큰을 모두 정의한다. 뒤가 이기므로 **1–18행은 죽은 코드다.** 파일을
읽는 사람은 민트색이 현재 배색이라고 오해하게 된다. 하나로 합친다.

**2. 하드코딩된 색이 136줄에 있다.** `:root` 두 블록을 뺀 나머지에서
`#252526`, `#d4d4d4`, `rgba(255,255,255,.05)` 같은 값이 직접 박혀 있다. 전부
다크 전용이라 `:root` 만 바꾸면 라이트 템플릿에서 깨진다. 특히 흰색 반투명
오버레이(`rgba(255,255,255,...)`)는 밝은 배경에서 아예 보이지 않는다.

**3. 신택스 배색이 `vendor/theme.css` 에 고정돼 있다.** Atom One Dark 값이
하드코딩돼 있어 라이트 템플릿에서 코드 영역만 어둡게 남는다. 토큰으로 승격하고
템플릿마다 짝이 되는 배색을 정의한다.

정리 방식은 **기존 규칙을 고치지 않고 뒤에 얹는 층**을 권한다. `styles.css` 는
그대로 두고 `templates.css` 를 새로 만들어 뒤에 로드하면, 레이아웃이 물리적으로
바뀔 수 없어 "레이아웃 무변경"이 기계적으로 보장된다.

## 토큰 계약

기존 16개(`--bg` `--panel` `--panel-raised` `--line` `--line-strong` `--text`
`--muted` `--accent` `--accent-strong` `--accent-wash` `--blue` `--warning`
`--danger` `--radius` `--mono` `--sans`)에 아래를 더한다.

| 토큰 | 용도 | 현재 하드코딩 값 |
| --- | --- | --- |
| `--text-strong` | `--text` 보다 한 단 밝은 강조 (브랜드명, 활성 파일, 자막) | `#f1f1f1` |
| `--chrome` | 툴바·패널 헤더 배경 | `#252526` |
| `--surface-card` | 설명 카드·알림·콘솔 헤더 배경 | `#252526` |
| `--hover` | 행 hover 오버레이 | `rgba(255,255,255,.05)` |
| `--select-bg` | 선택된 파일 행, 뱃지 배경 | `#37373d` / `#2d2d2d` |
| `--control-bg` / `--control-bg-hover` | 버튼·인풋 배경 | `#333` / `#444` |
| `--control-line` / `--control-line-hover` | 버튼·인풋 테두리 | `#454545` / `#666` |
| `--on-accent` | accent 배경 위 글자색 | `#fff` |
| `--accent-hover` | accent 버튼 hover | `#1687cf` |
| `--code-text` | 코드 본문 색 | `#d4d4d4` |
| `--gutter` / `--gutter-current` | 줄 번호 / 현재 줄 번호 | `#858585` / `#c6c6c6` |
| `--line-highlight` | 현재 줄 배경 | `rgba(255,255,255,.045)` |
| `--caption-bg` / `--caption-text` / `--caption-partial` | 자막 오버레이 | `rgba(0,0,0,.85)` / `#fff` / `#bcbcbc` |
| `--icon-file` | 파일·언어 아이콘 | `#519aba` |
| `--switch-track` / `--switch-knob` / `--switch-knob-on` | 토글 스위치 | `#444` / `#aaa` / `#fff` |
| `--scroll-thumb` / `--scroll-thumb-hover` | 스크롤바 | `#4b4b4b` / `#626262` |
| `--font-read` | **AI 설명 본문 전용 폰트** | (신규) |
| `--hl-bg` `--hl-text` `--hl-comment` `--hl-keyword` `--hl-string` `--hl-number` `--hl-func` `--hl-type` `--hl-attr` | 신택스 배색 | `vendor/theme.css` |

`--font-read` 를 `--sans` 와 분리한 이유: AI 설명은 긴 한국어 산문이라 조밀한
UI 크롬(13px 이하)과 요구가 다르다. 리딩룸 템플릿은 설명 본문만 세리프를 쓰고
툴바는 산세리프로 남긴다. 툴바까지 세리프면 읽기 어려워진다.

## 템플릿 4종의 값

`classroom-dark` 는 현재 `styles.css` 629–646행의 값을 그대로 옮긴 것이다.
값을 바꾸지 않았으므로 기본값으로 두면 지금 화면과 완전히 동일하다.

### 핵심 색

| 토큰 | classroom-dark | reading-room | warm-dark | notebook |
| --- | --- | --- | --- | --- |
| `--bg` | `#121212` | `#e9e4da` | `#191618` | `#e4e7ee` |
| `--panel` | `#1e1e1e` | `#f5f1e9` | `#211d20` | `#f1f3f7` |
| `--panel-raised` | `#252526` | `#efe9de` | `#282326` | `#e9ecf2` |
| `--line` | `#333333` | `#ddd5c6` | `#332d31` | `#d7dce5` |
| `--line-strong` | `#454545` | `#c6bba7` | `#4a4247` | `#bcc3d0` |
| `--text` | `#cccccc` | `#2b2723` | `#e6e0db` | `#1c1f28` |
| `--muted` | `#858585` | `#7b7266` | `#8d847f` | `#6d7482` |
| `--accent` | `#007acc` | `#2f5d8c` | `#e8955c` | `#5b45e0` |
| `--accent-strong` | `#007acc` | `#24486d` | `#d97f42` | `#4634c4` |
| `--accent-wash` | `rgba(0,122,204,.12)` | `rgba(47,93,140,.10)` | `rgba(232,149,92,.13)` | `rgba(91,69,224,.10)` |
| `--blue` | `#3794ff` | `#2f5d8c` | `#9fb6d4` | `#5b45e0` |
| `--warning` | `#d7ba7d` | `#8a6512` | `#e0b880` | `#96650f` |
| `--danger` | `#f14c4c` | `#a63a3a` | `#e07a7a` | `#c0392b` |
| `--radius` | `4px` | `6px` | `8px` | `10px` |
| `color-scheme` | `dark` | `light` | `dark` | `light` |

### 확장 토큰

| 토큰 | classroom-dark | reading-room | warm-dark | notebook |
| --- | --- | --- | --- | --- |
| `--text-strong` | `#f1f1f1` | `#14110e` | `#f6f1ec` | `#0e1016` |
| `--chrome` | `#252526` | `#efe9de` | `#211d20` | `#e9ecf2` |
| `--surface-card` | `#252526` | `#fffdf8` | `#262124` | `#ffffff` |
| `--hover` | `rgba(255,255,255,.05)` | `rgba(43,39,35,.05)` | `rgba(255,255,255,.045)` | `rgba(28,31,40,.05)` |
| `--select-bg` | `#37373d` | `#ded4c2` | `#332c30` | `#dcdff0` |
| `--control-bg` | `#333333` | `#fffdf8` | `#2e282c` | `#ffffff` |
| `--control-bg-hover` | `#444444` | `#f2ece1` | `#3a3338` | `#f2f4f9` |
| `--control-line` | `#454545` | `#cfc5b3` | `#3d3639` | `#ccd2de` |
| `--control-line-hover` | `#666666` | `#a89c86` | `#574d52` | `#a3abbc` |
| `--on-accent` | `#ffffff` | `#ffffff` | `#241a12` | `#ffffff` |
| `--accent-hover` | `#1687cf` | `#24486d` | `#f0a76f` | `#4634c4` |
| `--code-text` | `#d4d4d4` | `#2b2723` | `#ddd6d0` | `#1c1f28` |
| `--gutter` | `#858585` | `#a1988a` | `#6b6165` | `#9aa2b2` |
| `--gutter-current` | `#c6c6c6` | `#6d6459` | `#b9afaa` | `#5b6270` |
| `--line-highlight` | `rgba(255,255,255,.045)` | `rgba(47,93,140,.07)` | `rgba(232,149,92,.07)` | `rgba(91,69,224,.06)` |
| `--caption-bg` | `rgba(0,0,0,.85)` | `rgba(255,253,248,.95)` | `rgba(16,13,15,.9)` | `rgba(255,255,255,.95)` |
| `--caption-text` | `#ffffff` | `#14110e` | `#f6f1ec` | `#0e1016` |
| `--caption-partial` | `#bcbcbc` | `#7b7266` | `#8d847f` | `#6d7482` |
| `--icon-file` | `#519aba` | `#2f5d8c` | `#d9a06d` | `#5b45e0` |
| `--switch-track` | `#444444` | `#cfc5b3` | `#3d3639` | `#ccd2de` |
| `--switch-knob` | `#aaaaaa` | `#fffdf8` | `#8d847f` | `#ffffff` |
| `--switch-knob-on` | `#ffffff` | `#ffffff` | `#241a12` | `#ffffff` |
| `--scroll-thumb` | `#4b4b4b` | `#c6bba7` | `#453d41` | `#bcc3d0` |
| `--scroll-thumb-hover` | `#626262` | `#a89c86` | `#5c5257` | `#9aa2b2` |

`warm-dark` 의 `--on-accent` 만 어두운 색(`#241a12`)인 이유: 앰버는 밝은 색이라
그 위에 흰 글자를 올리면 대비가 2:1 아래로 떨어져 읽히지 않는다.

### 신택스 배색

| 토큰 | classroom-dark | reading-room | warm-dark | notebook |
| --- | --- | --- | --- | --- |
| `--hl-bg` | `#1e1e1e` | `#fbf8f2` | `#1d1a1c` | `#fafbfe` |
| `--hl-text` | `#d4d4d4` | `#383a42` | `#ddd6d0` | `#1c1f28` |
| `--hl-comment` | `#6a9955` | `#9c9488` | `#6b6165` | `#9aa2b2` |
| `--hl-keyword` | `#569cd6` | `#9a3f8f` | `#d99a76` | `#8b3fd4` |
| `--hl-string` | `#ce9178` | `#4a7d3f` | `#a8b98f` | `#2f8f5b` |
| `--hl-number` | `#b5cea8` | `#8a6512` | `#e0b880` | `#a35d0a` |
| `--hl-func` | `#dcdcaa` | `#2f5d8c` | `#e8c88c` | `#3b5ce0` |
| `--hl-type` | `#4ec9b0` | `#96651a` | `#c9a8d8` | `#a35d0a` |
| `--hl-attr` | `#9cdcfe` | `#8a6512` | `#d9a06d` | `#a35d0a` |

### 폰트

| 템플릿 | `--sans` (UI) | `--font-read` (설명 본문) | `--mono` (코드) |
| --- | --- | --- | --- |
| `classroom-dark` | `"Segoe UI", Pretendard, system-ui, sans-serif` | `--sans` 와 동일 | `Consolas, "Noto Sans KR", "Malgun Gothic", "DejaVu Sans Mono", monospace` |
| `reading-room` | `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", sans-serif` | `Georgia, "Apple SD Gothic Neo", "Noto Serif KR", serif` | `"SFMono-Regular", ui-monospace, Menlo, Consolas, monospace` |
| `warm-dark` | `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", sans-serif` | `--sans` 와 동일 | `"SFMono-Regular", ui-monospace, Menlo, Consolas, monospace` |
| `notebook` | `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", sans-serif` | `--sans` 와 동일 | `"SFMono-Regular", ui-monospace, Menlo, Consolas, monospace` |

## 설정 UI

설정 대화상자(`#settings-dialog`)를 탭 3개로 나눈다. 지금은 섹션 2개가 세로로
쌓여 있다.

1. **디자인 템플릿** — 첫 번째 탭. 템플릿 카드 4개를 2×2 격자로 놓고 클릭하면
   즉시 적용된다. 저장 버튼을 누를 필요가 없다 (되돌리기가 클릭 한 번이므로
   확인 단계가 마찰만 된다).
2. **내 학습 프로필** — 기존 내용 그대로
3. **AI 연결** — 기존 내용 그대로

디자인 템플릿을 첫 탭에 둔 이유: 학생이 수업 중 가장 자주 건드릴 설정이고,
API 키 입력보다 진입 장벽이 낮다.

각 카드에는 **미니 프리뷰**를 넣는다. 3분할 구조를 축소해 그리고 그 템플릿의
색으로 칠한다. 두 가지를 동시에 전달하기 위해서다 — 이 템플릿이 무슨 색인지,
그리고 레이아웃은 어느 템플릿이든 같다는 것.

프리뷰는 **현재 적용된 템플릿과 무관하게 자기 색으로** 그려야 한다. 고르기
전에 비교가 되어야 고를 수 있다.

## 적용과 저장

- 적용: `<html data-template="...">` 속성 한 개만 바꾼다. CSS 변수가 나머지를
  처리하므로 리렌더나 컴포넌트 재구성이 필요 없다.
- 저장: `localStorage` 에만 둔다. 키는 `lecture.designTemplate`.
- **수업 서버로 보내지 않는다.** 서버는 학생 취향을 알 필요가 없고, 알면
  개인정보 표면만 넓어진다. 기존 학습 프로필 정책과 같다.
- 알 수 없는 값이 저장돼 있으면 기본값으로 되돌린다 (템플릿을 나중에 제거해도
  화면이 깨지지 않게).
- `color-scheme` 을 템플릿마다 선언한다. 라이트 템플릿에서 네이티브 폼 컨트롤과
  스크롤바가 다크로 남는 문제를 막는다. 지금 `index.html` 의
  `<meta name="color-scheme" content="dark">` 는 고정값이라 함께 정리한다.

## 미결 — 팀 결정 필요

**1. AI 패널의 개별 Light 토글과 겹친다.** `#ai-theme-toggle` 은 AI 패널만
라이트로 바꾸는 버튼이다(커밋 b108cb7). 전역 템플릿이 생기면 역할이 겹친다.
셋 중 하나를 골라야 한다:

- (a) 패널 토글을 없애고 전역 템플릿으로 일원화
- (b) 둘 다 남기고 패널 토글은 "이 패널만 반전"으로 재정의
- (c) 패널 토글을 템플릿 안의 변형으로 흡수

**2. 템플릿 표시 이름.** 위 표는 임시안이다. 학생에게 보이는 이름이므로
개발자 용어가 아닌 편이 좋다.

**3. 대비 기준.** 라이트 템플릿 2종의 본문 대비를 어디까지 맞출지. WCAG AA
(4.5:1)를 기준으로 삼을지, 눈 피로를 이유로 의도적으로 낮출지.

## 근거

- 이 문서의 값만으로 구현이 가능하다. 위 표 4개가 템플릿 정의의 전부다.
- 검증용 프로토타입을 만들어 4종 전환과 렌더링을 확인했다. 실제 `styles.css` 를
  수정 없이 그대로 쓰고 `templates.css` 만 뒤에 얹는 방식이었고, 활성 시각
  레이어의 하드코딩 색이 모두 토큰화됐는지 스크립트로 점검했다. 프로토타입
  자체는 작성자 머신에만 있으므로 이 문서가 유일한 근거 문서다.
- 초기에는 레이아웃까지 바꾼 시안 3종을 검토했으나, 검증된 3분할 구조를
  유지하기로 하고 색·폰트만 템플릿으로 흡수했다.
