---
제목: 실시간 코딩 강의 보조 AI
계층: Topic
상태: 합의됨
태그: [아이디어, 기능, AI에이전트, 사용자]
근거: [Source/ideation-meeting-1-transcript.md, Source/planning-meeting-1-transcript.md, Source/planning-meeting-2-transcript.md, Source/live-code-broadcast_and_ai-assistant.md, Source/Question.md, Source/teacher-hosted-class-server.md, Source/fetch-receiver-binding-failure.md, Source/stt-tooling-meeting-transcript.md, Source/explanation-validation-meeting-transcript.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 실시간 코딩 강의 보조 AI

김태훈이 낸 원안이자 이 저장소 이름(`Coding_Lecture_Assistant`)의 출처. 코딩
수업을 듣는 학습자 옆에서 **AI가 강의 중인 코드에 실시간으로 설명을 달아주는**
도구다.

**팀의 주제로 확정됐다.** 명시적 선언문은 없지만 1차 기획 회의의 발언이 이를
전제한다 — "이틀 안에 개발 가능한가"라는 질문을 두고 김태훈: "**이미 저희가
선택을 했으니까** 가능한지 안 가능한지는 더 이상 따질 필요 없이 밀고 나가는 게."
이후 기획 회의 2회와 설계 문서 5건이 전부 이 제품을 전제로 진행됐다. 함께
경쟁하던 후보 4개는 `폐기`됐다 — [[product-ideas|제품 도메인]] 참고.

## 무엇을 푸는가

수업에서 이해하지 못한 지점이 생기면 질문하느라 진도를 놓치거나, 놓친 채로
흘려보내거나다. 옆에서 주석이 계속 달리면 강의를 못 따라가도 뒤에 나온 설명을
보고 따라잡을 수 있다. 이지수의 정식화 — "있으면 프롬프트를 칠 필요가 없어요."
— 는 [[realtime-annotation-vs-prompting|실시간 주석과 프롬프트 질의의 차이]]에
있고, 여전히 이 제품의 정체성이다.

## 제품 형태

- 강사: VS Code 확장. 학생: **웹 브라우저** — 설치·로그인 불필요. 앱은 제약이
  커서 웹 서비스로 정했다(1차 기획 회의).
- 학생이 여기서 코드를 **편집하지 않는다.** 코딩은 각자 자기 편집기에서 하고, 이
  서비스는 방송을 보고 설명을 듣는 데 집중한다. 기존 에이전트(Codex 등)와 칸을
  나누는 문제는 이렇게 해소됐다 — 이 제품은 편집기 확장이 아니라 별도 화면이다.
- 설명은 학생마다 다르다 — [[personalized-explanation|개인화]]가 궁극 목표다.

## 두 개의 층

| 층 | 상태 | 페이지 |
|---|---|---|
| 코드 방송 (LAN, 읽기 전용) | **SPEC_commit_17 구현물, 첫 리허설(8/6)** | [[live-code-broadcast|Live Code Broadcast]] |
| AI 설명 패널 | 구현 시작 — 학생 웹 "나만의 설명" 패널 동작 | [[ai-explanation-assistant|AI 설명 도우미]] |

여기에 지원 시스템들이 붙는다: [[speech-to-text-toolchain|음성 전사]](8/6
**Deepgram으로 확정**, 상세 명세 존재), [[explanation-validation|설명 검증]](8/6
**수업 종료 시 1회 리뷰로 합의**), 그리고 그 리뷰를 다음 수업의 개인화 재료로
쓰는 [[student-learning-memory|학생 학습 메모리]](`모순` — 저장 위치·호출 경로).

## 1차 기획 회의의 5대 질문과 현재 답

Trello로 질문을 카테고리화해([[team-process|팀 운영]] 참고) 다섯로 압축했고,
각자 분담 조사해 답을 문서로 만들었다.

1. **어떤 기술로 강사의 말을 전사하는가** → [[speech-to-text-toolchain|음성
   전사]] — Deepgram으로 확정됐다(8/6).
2. **강사의 편집기를 어떻게 송출하는가** → [[live-code-broadcast|방송 계층]] —
   채널은 [[broadcast-transport-choice|WebSocket 통일]]로 합의됐고, 서버는
   [[class-server-hosting|교사 컴퓨터의 프로세스]]로 정해졌다.
3. **코드 해석 범위를 어디로 두는가** → [[code-block-level-explanation|코드 블록
   단위 설명]] — 완성된 문장 또는 작은 블록.
4. **여러 파일을 오갈 때 맥락 유지** → [[lecture-session-context|수업 세션
   맥락]] — 세션 하나, 타임라인 피드.
5. **가드레일과 답변 검증** → [[explanation-validation|설명 검증]] — 수업 종료
   시 1회 리뷰로 합의됐다(8/6).

## 핵심 개념

- [[realtime-annotation-vs-prompting|실시간 주석과 프롬프트 질의의 차이]] — 살아남은
  이유. 설계 문서에서 AI의 역할 3가지로 구체화됐다.
- [[personalized-explanation|개인화된 설명]] — "왜 각자 화면인가"의 답이자 목표.
- [[code-block-level-explanation|코드 블록 단위 설명]] — 설명의 단위.
- [[lecture-target-audience|타깃 학습자]] — 중고등 수업 존재 여부는 여전히 "피셜".
- [[llm-call-path-and-api-key|LLM 호출 경로와 API 키]] — BYOK로 결정됐다.
- [[transcript-code-linking|전사-코드 연결]] — 발화와 코드를 시점으로 묶는 뼈대.

## 아이디어 회의에서 받은 공격과 방어 (이력)

김한솔이 예고한 공격 — 이미 Codex·Claude Code가 있는데 왜 또 만드는가 — 을
[[realtime-annotation-vs-prompting|실시간성]]으로 방어했다. "실시간으로 물어보는
거랑 실시간으로 이미 알려주는 거랑은 차이가 크죠"(김태훈). 이 방어가 후보 중
유일하게 성공했고, 주제 확정의 배경이 됐다.

## 열린 질문

- 실시간 설명이 강의 집중을 방해하지 않는가 — 여전히 미논의. code-unit 문서의
  실측 검증 항목(설명 빈도·클릭률·수업 방해 정도)이 이를 다룰 예정이다.
- 왜 이 안이 채택됐는지의 **비교·탈락 사유가 Source에 없다.** 최고 호평이던 복지
  안이 어떻게 정리됐는지 기록이 없어, 이력이 위키에만 추정으로 남아 있다.
