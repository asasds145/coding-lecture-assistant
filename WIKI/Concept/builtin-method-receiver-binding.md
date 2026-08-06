---
제목: 내장 메서드 수신자 바인딩 — 브라우저 함수는 떼어내지 않는다
계층: Concept
상태: 합의됨
태그: [기술스택]
근거: [Source/fetch-receiver-binding-failure.md]
생성: 2026-08-06
갱신: 2026-08-06
---

# 내장 메서드 수신자 바인딩 — 브라우저 함수는 떼어내지 않는다

학생 웹 뷰 "나만의 설명" 패널에서 설명 카드가 전부 `AI 연결 실패: Can only call
Window.fetch on instances of Window`로 실패한 버그(8/6)의 진단·수정 기록. 증상은
"AI 연결 실패"였지만 키도 네트워크도 문제가 아니었다 — 요청이 브라우저 밖으로
나가기도 전에 JavaScript 런타임 예외가 터졌고, 그 메시지가 UI에 그대로 노출된
것이다.

## 원인 — 메서드를 값으로 꺼내면 수신자를 잃는다

LLM 어댑터가 `fetchImpl = globalThis.fetch`처럼 내장 함수를 **값으로 꺼내**
속성에 담았다. JS에서 함수 안의 `this`(수신자)는 정의된 위치가 아니라 **호출된
형태**로 정해지므로, `this.fetchImpl(url)`로 부르면 수신자는 어댑터 인스턴스가
된다. `fetch` 같은 브라우저 내장 메서드에는 "반드시 지정된 인터페이스의 인스턴스
위에서 호출돼야 한다"는 브랜드 검사가 들어 있어 즉시 예외를 던진다.

같은 버그인데 브라우저 엔진마다 문구가 다르다 — WebKit은 "Can only call
Window.fetch on instances of Window", Chromium은 "Illegal invocation", Gecko는
"'fetch' called on an object that does not implement interface Window." 팀원이
서로 다른 브라우저에서 같은 현상을 겪고도 다른 버그로 오해하기 쉽다.

## 왜 테스트는 통과하고 있었나 — DI 기본값은 사각지대

어댑터 테스트 3개가 **모두 mock `fetchImpl`을 주입**하고 있어서, 운영에서 실제로
실행되는 기본값 경로는 테스트에서 단 한 번도 실행된 적이 없었다. 일반 원칙:
**의존성 주입은 기본값을 테스트 사각지대로 만든다.** 기본값이 단순한 상수가
아니라 동작을 가진 객체라면, 기본값 자체를 검증하는 테스트가 따로 하나 필요하다.
추가된 회귀 테스트는 전역 fetch를 스텁으로 갈아끼우고 **수신자가 `globalThis`
인지**를 단언하며, 수정 전 코드로 되돌려 실제로 실패하는 것까지 확인했다.

## 수정 — bind가 아니라 래퍼, 늦은 바인딩을 산다

기본값을 래퍼 함수 `(...args) => globalThis.fetch(...args)`로 바꿨다. 실제
호출이 `globalThis.fetch(...)` 형태가 되어 수신자가 유지되고, 주입 경로는 건드리지
않는다. `globalThis.fetch.bind(globalThis)` 대안은 생성자 시점의 fetch를 한 번
고정해 아주 미세하게 빠르지만, 테스트 스텁·폴리필·계측 도구가 모듈 로드 후
fetch를 교체하면 **낡은 참조를 계속 붙든다**. 클로저 하나의 비용은 네트워크 왕복
앞에서 무시 수준이므로 호출 시점 조회(늦은 바인딩)의 유연함을 택했다.

## 일반화 — 같은 함정을 밟는 다른 API

`const { getItem } = localStorage`, `const t = window.setTimeout`,
`IntersectionObserver.prototype.observe`를 속성에 담기 등 — 내장 객체의 메서드를
변수나 속성에 담아 두는 모든 코드가 같은 위험이다. 특히 "테스트하기 쉽게
만들려고" 감싸는 과정에서 자주 나온다. 경험칙: **브라우저가 준 함수는 원래 붙어
있던 객체에서 떼어내지 않는다.** 꼭 떼어내야 하면 bind하거나 래퍼로 감싼다.

같은 뷰어에서 나온 다른 브라우저 API 함정은
[[selection-restore-pattern|재렌더링 선택 복원 패턴]] 참고. 이 어댑터는
[[llm-call-path-and-api-key|BYOK 호출 경로]]의 구현 지점이다.
