---
제목: innerHTML 재렌더링에서 브라우저 선택 복원하기 (뷰어 구현 교훈)
작성자: 김태훈
종류: 자료
날짜: 2026-08-05
---

# innerHTML 재렌더링에서 브라우저 선택 복원하기

> 출처: 지식 볼트에 기록된 `Stream_Lecture` 개발 교훈(2026-07-07 발견)을
> 이관한 문서다. Live Code Broadcast 학생 뷰어를 만들며 겪은 문제와 해결
> 패턴으로, 뷰어 계열 기능을 구현할 때 그대로 재적용할 수 있다.

## 문제

사용자의 드래그 선택(`window.getSelection()`)은 특정 텍스트 **노드**에
고정된 DOM `Range`다. 그 노드를 교체하는 모든 연산 — `innerHTML`이나
`textContent` 대입 — 은 브라우저가 선택을 **조용히** 버리게 만든다. 에러도,
이벤트도, 잡을 수 있는 신호도 없다.

Live Code Broadcast 뷰어에서 실제로 발생했다: 동기화 모델이 델타가 아니라
파일 전문 스냅샷을 보내므로, 학생 화면은 갱신마다
`el.innerHTML = hljs.highlight(...)`로 코드 블록 전체를 다시 그린다. 그
결과 강사가 키 하나를 칠 때마다 **학생 자신의 드래그 선택이 사라졌다.**
반면 **강사의 선택 영역**은 매 메시지의 (줄, 칸) 데이터로 다시 그리는
절대 위치 오버레이 div라서 멀쩡했다.

여기서 얻은 일반 원칙: **"DOM 상태로서의 선택"은 깨지기 쉽고, "데이터로서의
선택"은 튼튼하다.** 매 갱신마다 데이터에서 다시 그리는 것은 재렌더링을
공짜로 견딘다 — 이전 노드에 의존한 적이 없기 때문이다. 컨테이너를 통째로
다시 그리는 UI(전문 스냅샷 동기화, 단순 템플릿, `el.innerHTML =
render(state)`)는 사용자가 그 안에서 텍스트를 선택하는 순간 이 문제를 만난다.

## 해결: 선택을 문자 오프셋으로 저장했다가 복원한다

**저장 (DOM 교체 전)** — 선택의 양 끝점을 컨테이너 내 문자 오프셋으로
변환한다:

```js
// Why this trick: measuring "length of a Range from the start of root to the
// boundary" handles boundaries that sit on ELEMENT nodes (e.g. triple-click
// line selection sets the boundary on an element, not a text node) — a pure
// text-node TreeWalker would miss those.
const range = document.createRange();
range.selectNodeContents(root);
range.setEnd(boundaryNode, boundaryOffset);
const charOffset = range.toString().length;
```

**복원 (DOM 교체 후)**:

1. 새 텍스트 노드를 순회하며 길이를 누적해, 저장한 오프셋을 다시
   `(노드, 로컬 오프셋)` 쌍으로 매핑한다.
2. 먼저 오프셋을 새 전체 텍스트 길이로 **클램프**한다 — 선택 이후 내용이
   짧아졌을 수 있다.
3. 두 쌍으로 `Range`를 만들고 `sel.removeAllRanges(); sel.addRange(range);`.

## 트레이드오프: 오프셋 표류(drift)

저장된 오프셋은 **이전** 텍스트 기준 위치다. 선택 영역 *위쪽*에서 편집이
일어나면, 복원된 선택은 삽입/삭제된 길이만큼 밀린다. 정확히 다시 고정하려면
텍스트 diff로 이전 오프셋을 새 오프셋으로 번역해야 한다. 이는 스냅샷 기반
동기화(전체 상태 전송 + 전부 재렌더링)와 협업 편집기가 쓰는 diff/OT(운영
변환) 기반 동기화 사이의 전형적인 단순함-정밀함 트레이드오프다: 스냅샷은
구현이 단순하고 자명하게 올바르지만, 그 위에 얹은 위치 상태는 근사치일
수밖에 없다.

Live Code Broadcast에서는 오프셋 저장/복원 패턴 적용으로 학생 선택이
재렌더링을 견디게 됐고, 강사가 선택 위쪽을 편집할 때의 잔여 표류는
"따라 읽기용 뷰어"에는 허용 가능한 수준으로 판단해 수용했다.
