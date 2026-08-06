---
제목: 학생 전달 채널 — WebSocket 통일로 합의
계층: Concept
상태: 합의됨
태그: [기술스택]
근거: [Source/teacher-hosted-class-server.md, Source/live-code-broadcast_and_ai-assistant.md, Source/deepgram-stt-comparison.md, Source/planning-meeting-2-transcript.md, Source/live-code-broadcast-implementation-overview.md, Source/instructor-reconnect-and-session-lifecycle.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 학생 전달 채널 — WebSocket 통일로 합의

수업 이벤트(코드·트리·실행 출력·전사)를 학생 브라우저로 흘려보내는 채널을
무엇으로 할 것인가. 같은 날(8/5) 들어온 두 Source가 반대 결정(SSE ↔ WebSocket)을
기록해 `모순`이었으나, **서버 위치 결정 문서(김태훈, 8/5, commit `1466619`)가
WebSocket 통일을 채택한 채 main에 merge되어 해소됐다.**

## 합의된 결정

- **실시간 채널은 WebSocket으로 통일한다** — 김한솔 안 그대로. 모든 이벤트에
  `sessionId`/`sequence`/`timestamp`를 넣고, 재접속 시 `sequence` 이후분을
  재전송하며, 차이가 크면 `file.snapshot`으로 복구하는 규약도 그대로 채택.
- 모순의 뿌리로 지목됐던 **서버 위상도 함께 정해졌다** — 논리적으로는 별도
  "수업 서버"(김한솔 안), 물리적으로는 교사 컴퓨터의 프로세스(김태훈 안의 LAN
  직결). 상세는 [[class-server-hosting|수업 서버 호스팅]].
- 구현도 넘어갔다 — 첫 리허설의 확장·서버는 실제로
  `ws://…/ws?role=instructor&sessionId=…`로 접속한다
  ([[reconnect-permanent-rejection|재연결 정책]]의 진단 로그).

## 이력 — 무엇이 갈라졌었나

### 입장 1 — SSE (Server-Sent Events)

- 설계 문서 `Source/live-code-broadcast_and_ai-assistant.md` §3.3 (김태훈, commit
  `a5b60b8`, 8/5): "방송은 단방향이므로 SSE가 더 맞습니다. 외부 의존성이 없고,
  끊기면 브라우저가 알아서 재접속하며, 관리할 상태가 적습니다." — '확정'으로
  기록. v0.5.1 구현이 실제로 SSE였다.
- 2차 기획 회의에서도 SSE의 단방향 한계("나중에 학생들이 질문하도록 하고 싶다
  할 때 통신 규격을 다시 바꿔야")를 인지한 채 유지했다.

### 입장 2 — WebSocket 통일

- 비교 문서 `Source/deepgram-stt-comparison.md`의 "WebSocket 통신 결정" 절
  (김한솔, commit `e84427f`, 8/5): 교사 측 데이터 수집과 학생 측 수신을 모두
  WebSocket으로 통일한다 — 교사 VS Code → 수업 서버, 교사 마이크 → 수업 서버 →
  Deepgram이 이미 WebSocket이므로 채널 종류를 하나로 줄인다. 이 커밋은 SSE로
  적혀 있던 데이터 흐름을 의도적으로 WebSocket으로 고쳤다.

### 해소 경위

SPEC_commit_17이 결정 전제 #1로 김한솔 안(WebSocket 통일 + 별도 수업 서버)을
채택하되 호스팅 위치는 미정으로 남겼고, 이어진 서버 위치 결정 문서가 그 미정을
"교사 컴퓨터"로 닫으면서 WebSocket 통일을 재확인했다. 결과적으로 **서버의 논리적
역할은 김한솔 안을, 물리적 위치는 김태훈 안을** 따르는 절충으로 두 문서의 대립이
함께 정리됐다.
