---
제목: fetch가 수신자를 잃어 AI 연결이 실패한 문제 (Can only call Window.fetch on instances of Window)
작성자: 김태훈
종류: 자료
날짜: 2026-08-06
---

# fetch가 수신자를 잃어 AI 연결이 실패한 문제

> 학생 웹 뷰의 "나만의 설명" 패널에서 발생한 버그의 진단·수정 기록이다.
> 증상이 "AI 연결 실패"였지만 네트워크와는 아무 관련이 없었고, 원인은
> JavaScript의 `this` 바인딩이었다. 브라우저 내장 API를 감싸는 어댑터를
> 만들 때 반복해서 밟게 되는 함정이라 남긴다.

## 증상

학생 뷰의 LLM 설정에서 API 키를 정상적으로 입력했는데도, 코드 블록마다
생성되는 설명 카드가 전부 같은 문구로 실패했다.

```
AI 연결 실패: Can only call Window.fetch on instances of Window
코드 방송과 자막은 계속 이용할 수 있습니다.
```

블록을 옮기든 함수 맥락으로 확장하든 결과가 같았다. 코드 방송과 자막은
정상 동작했으므로 WebSocket 경로는 멀쩡했고, 실패는 LLM 호출 경로에만
국한됐다.

**중요한 관찰: 이건 키 문제도, 네트워크 문제도 아니었다.** 요청이 브라우저
밖으로 나가기 전에 예외가 터졌다. 그래서 401도 CORS 오류도 아닌, 자바스크립트
런타임 자체의 예외 메시지가 UI에 그대로 노출된 것이다.

## 원인: 메서드를 값으로 꺼내면 수신자를 잃는다

문제 코드는 `web/src/llm-adapter.js`의 어댑터였다.

```js
export class OpenAICompatibleAdapter {
  constructor({ endpoint, model, getApiKey, fetchImpl = globalThis.fetch }) {
    this.fetchImpl = fetchImpl;              // 함수를 "값"으로 꺼내 속성에 담음
  }

  async stream(messages, ...) {
    const response = await this.fetchImpl(this.endpoint, { ... });  // 여기서 예외
  }
}
```

JavaScript에서 함수 안의 `this` — 정확히는 **수신자(receiver)** — 는 함수가
정의된 위치가 아니라 **호출된 형태**로 결정된다. `a.b()`로 부르면 `b` 안의
`this`는 점 앞의 `a`가 된다.

따라서 위 코드의 호출 형태는 다음과 같이 해석된다.

| 코드 | fetch가 보는 수신자 | 결과 |
| --- | --- | --- |
| `fetch(url)` / `window.fetch(url)` | `Window` | 정상 |
| `this.fetchImpl(url)` | `OpenAICompatibleAdapter` 인스턴스 | **예외** |

`fetch`는 브라우저가 Web IDL 규격에 따라 `Window` 인터페이스에 심어 놓은
내장 함수다. 이런 내장 메서드에는 "나는 반드시 지정된 인터페이스의 인스턴스
위에서 호출되어야 한다"는 브랜드 검사(brand check)가 들어 있다. 어댑터
인스턴스를 수신자로 받은 `fetch`는 그 검사에서 즉시 예외를 던졌고, 그
예외가 `web/src/app.js`의 `failCard()`까지 흘러가 설명 카드의 실패 문구가
됐다.

같은 버그인데 브라우저마다 문구가 다르다는 점도 기록해 둔다. 팀원이 서로
다른 브라우저에서 같은 현상을 겪고도 다른 버그로 오해하기 쉽다.

| 브라우저 엔진 | 메시지 |
| --- | --- |
| WebKit (Safari, macOS WKWebView) | `Can only call Window.fetch on instances of Window` |
| Chromium (Chrome, Edge) | `Illegal invocation` |
| Gecko (Firefox) | `'fetch' called on an object that does not implement interface Window.` |

## 왜 테스트는 통과하고 있었나

어댑터 테스트는 이미 있었고 전부 초록불이었다. 이유는 단순하다 — 테스트
3개가 **모두 `fetchImpl`을 직접 주입**하고 있었다.

```js
const adapter = new OpenAICompatibleAdapter({
  ...,
  fetchImpl: async (url, options) => { /* mock */ },
});
```

주입된 mock은 평범한 사용자 정의 함수라 수신자를 따지지 않는다. 그 결과
**기본값 경로(`fetchImpl = globalThis.fetch`)는 테스트에서 단 한 번도 실행된
적이 없었다.**

여기서 얻은 일반 원칙: **의존성 주입은 기본값을 테스트 사각지대로 만든다.**
주입 가능한 협력자(collaborator)를 둘 때, 테스트는 자연스럽게 항상 주입하는
쪽만 검증하게 된다. 그런데 운영 환경에서 실제로 실행되는 것은 아무도
주입하지 않은 기본값 쪽이다. 기본값이 단순한 상수가 아니라 **동작을 가진
객체**라면, 기본값 자체를 검증하는 테스트가 따로 하나 필요하다.

## 해결

기본값을 참조가 아니라 **래퍼 함수**로 바꿨다.

```js
constructor({ endpoint, model, getApiKey, fetchImpl = (...args) => globalThis.fetch(...args) }) {
```

이제 실제 호출이 `globalThis.fetch(...)` 형태로 일어나므로 수신자가 `Window`로
유지된다. 주입된 `fetchImpl`이 있으면 기본값 표현식은 평가조차 되지 않으므로,
테스트의 mock 주입 방식은 그대로 둔 채 기본값만 고칠 수 있었다.

함께 회귀 테스트를 추가했다. 전역 `fetch`를 스텁으로 교체하고 **수신자가
`globalThis`인지**를 단언한다.

```js
globalThis.fetch = function stubFetch() {
  receiver = this;                    // 화살표 함수는 this를 안 잡으므로 일반 함수여야 한다
  return new Response("data: [DONE]\n\n", { status: 200 });
};
// ... 기본값 경로로 adapter.stream() 실행 후
assert.equal(receiver, globalThis);
```

이 테스트가 실제로 버그를 잡는지 확인하려고 수정 전 코드로 되돌려 한 번
돌려봤고, 예상대로 `actual`이 `OpenAICompatibleAdapter { ... }`로 나오며
실패했다. 수정본에서는 다시 통과한다.

## 트레이드오프: 래퍼 대 bind

수신자를 고정하는 방법은 두 가지였다.

| 방식 | 동작 | 성격 |
| --- | --- | --- |
| `globalThis.fetch.bind(globalThis)` | 생성자 실행 시점의 `fetch`를 **한 번 고정** | 호출마다 조회가 없어 아주 미세하게 빠름 |
| `(...args) => globalThis.fetch(...args)` | 호출 시점에 `globalThis.fetch`를 **매번 조회** | 이후 교체된 `fetch`를 따라감 |

래퍼를 택했다. 테스트에서 전역 `fetch`를 스텁으로 갈아끼우거나, 폴리필·계측
도구가 모듈 로드 이후에 `fetch`를 감싸는 상황에서 `bind` 방식은 **낡은 참조를
계속 붙들고 있게** 된다. 인스턴스마다 클로저가 하나 생기는 비용은 네트워크
왕복 앞에서 무시할 수준이므로, 늦은 바인딩(late binding)의 유연함을 샀다.

## 일반화 — 같은 함정을 밟는 다른 API

내장 객체의 메서드를 변수나 속성에 담아 두는 모든 코드가 같은 위험을 갖는다.
특히 "테스트하기 쉽게 만들려고" 감싸는 과정에서 자주 나온다.

```js
const { getItem } = localStorage;      // 이후 getItem(k) 호출 시 예외
const t = window.setTimeout;           // 브라우저에 따라 예외
this.observe = IntersectionObserver.prototype.observe;   // 예외
```

경험칙: **브라우저가 준 함수는 원래 붙어 있던 객체에서 떼어내지 않는다.**
꼭 떼어내야 하면 `bind`하거나 래퍼로 감싼다. 반대로 우리가 직접 만든 평범한
함수는 이 문제가 없기 때문에, mock으로만 테스트하면 차이가 드러나지 않는다.

## 관련 문서

- `Source/live-code-broadcast-implementation-overview.md` — 이 버그가 발생한
  학생 웹 뷰의 전체 구조
- `Source/selection-restore-across-rerenders.md` — 같은 뷰어에서 나온 다른
  브라우저 API 함정 사례
