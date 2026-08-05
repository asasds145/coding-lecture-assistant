---
제목: 학생 전달 채널 — SSE인가 WebSocket인가
계층: Concept
상태: 모순
태그: [기술스택]
근거: [Source/live-code-broadcast_and_ai-assistant.md, Source/deepgram-stt-comparison.md, Source/planning-meeting-2-transcript.md, Source/live-code-broadcast-implementation-overview.md]
생성: 2026-08-05
갱신: 2026-08-05
---

# 학생 전달 채널 — SSE인가 WebSocket인가

수업 이벤트(코드·트리·실행 출력·전사)를 학생 브라우저로 흘려보내는 채널을 무엇으로
할 것인가. **같은 날(8/5) 들어온 두 Source 문서가 반대 결정을 기록하고 있어
`모순`이다.**

## 입장 1 — SSE (Server-Sent Events)

- 설계 문서 `Source/live-code-broadcast_and_ai-assistant.md` §3.3 (김태훈, commit
  `a5b60b8`, 8/5): "**WebSocket이 아니라 SSE.** 방송은 단방향이므로 SSE가 더
  맞습니다. 외부 의존성이 없고, 끊기면 브라우저가 알아서 재접속하며, 관리할
  상태가 적습니다." — '확정'으로 기록.
- 실제 구현이 이렇다: v0.5.1의 [[live-code-broadcast|방송 계층]]은 SSE로 돌아가고
  현재 네트워크에서 검증됐다(`Source/live-code-broadcast-implementation-overview.md`).
- 2차 기획 회의 발표(김태훈, 같은 커밋): "송출 방식은 기존 방식을 그대로 사용한다
  … SSE는 단방향으로만 통신하거든요. 나중에 학생들이 선생님한테 질문하도록 하고
  싶다 할 때 그러면 통신 규격을 다시 바꿔야 돼요" — 한계를 인지한 채 유지.

## 입장 2 — WebSocket 통일

- 비교 문서 `Source/deepgram-stt-comparison.md`의 "WebSocket 통신 결정" 절 (김한솔,
  commit `e84427f` "실시간 강의 전달을 WebSocket으로 통일", 8/5 18:04): "교사 측
  데이터 수집과 학생 측 수업 이벤트 수신을 **모두 WebSocket으로 통일한다.** 학생이
  서버에 질문이나 반응을 보내지 않더라도 이미 WebSocket 연결과 이벤트 처리 구조가
  있으므로, 학생 전달만을 위한 별도 단방향 연결을 추가하지 않는다."
- 근거 구조: 교사 VS Code → 수업 서버, 교사 마이크 → 수업 서버 → Deepgram이 이미
  WebSocket이므로 채널 종류를 하나로 줄인다. 유실 복구는 모든 이벤트에
  `sessionId`/`sequence`/`timestamp`를 넣고 재접속 시 `sequence` 이후분을 요청,
  차이가 크면 `file.snapshot` 재전송으로 해결.
- 이 커밋은 SSE로 적혀 있던 데이터 흐름을 **의도적으로 고쳐** WebSocket으로
  바꿨다(diff에서 "SSE로 학생에게 전달" → "기존 WebSocket으로 방송").

## 얽힌 전제 — 서버가 어디에 있는가

두 입장은 서버 위상부터 다르게 그린다. SSE 안은 **강사 노트북의 확장이 곧
서버**(LAN, 안 A)이고, WebSocket 안은 마이크 오디오를 Deepgram으로 중계하는
**수업 서버**를 상정한다. 어느 그림이 맞는지에 따라 채널 선택의 전제가 달라지므로,
전송 방식 합의는 서버 위상 합의와 함께 이루어져야 한다.

## 해소 조건

커밋 시각상 WebSocket 문서가 나중이지만 설계 문서는 갱신되지 않았고, 구현은 SSE다.
어느 한쪽 Source가 갱신되어 두 문서가 같은 결정을 가리키면 다음 빌드에서 이
페이지를 `합의됨`으로 되돌린다. 합의는 사람이 Source에서 한다.
