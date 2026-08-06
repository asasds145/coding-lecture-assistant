---
제목: 전사-코드 연결 — 발화와 코드를 시점으로 묶는다
계층: Concept
상태: 합의됨
태그: [데이터, 기술스택]
근거: [Source/deepgram-stt-comparison.md, Source/skill.md, Source/planning-meeting-1-transcript.md, Source/stt-tooling-meeting-transcript.md, Source/deepgram_guide.md, Source/deepgram_ui.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 전사-코드 연결 — 발화와 코드를 시점으로 묶는다

[[speech-to-text-toolchain|음성 전사]]가 만든 텍스트를 "그때 화면에 있던 코드"와
묶는 메커니즘. 전사의 존재 이유가 여기 있다 — 1차 기획 회의에서 정리됐듯 전사는
자막 표시가 아니라 **AI에게 맥락을 전달하기 위한 것**이고, 맥락이 되려면 발화가
어느 코드에 대한 말인지 알아야 한다.

```text
12.1초  강사가 if 블록 작성 완료
12.3초  "여기서는 점수가 80 이상인지 확인합니다"
→ 이 발화를 방금 완성된 if 블록과 연결
```

## 두 문서가 그리는 같은 구조

- **비교 문서(김한솔)**: 단어별 시작·종료 시간과 신뢰도를 받아 발화와 코드 변경을
  같은 수업 타임라인에서 비교한다. 발화 종료(`speech_final`) 시점에만 완결된
  발화로 학생에게 보내고 개인 LLM을 호출한다.
- **구현 가이드(skill.md, 황희성)**: 발화 완료(`completed`) 이벤트가 오면 현재
  `code_version_id`를 확인해 전사문과 연결하고 DB에 저장한 뒤 학생에게 전송한다.
  단어 단위 타임스탬프가 없는 모델에서는 이 발화 단위 연결이 대안이다.

정밀도는 다르지만(단어 단위 vs 발화 단위) "발화 확정 시점에 코드 버전과 묶는다"는
뼈대는 일치한다. 어느 정밀도가 필요한지가 STT 후보 선택(모순 상태)의 쟁점 중
하나다.

## 공통 수업 원본의 이벤트 어휘 (비교 문서)

서버가 관리하는 것은 개인화 이전의 **공통 수업 원본**이다:
`transcript.partial`(수정될 수 있는 자막) · `transcript.final`(확정 발화) ·
`code.patch`(코드 변경) · `code.unit.completed`(완성된 AST 문장·블록·함수 —
[[code-block-level-explanation|설명 단위]]와 맞물린다) · `file.snapshot`(재접속용
현재 코드) · `session.ended`. 학생 화면이 여기에 자기 프로필을 더해
[[personalized-explanation|개인화된 설명]]을 만든다.

## 저장 구조 (구현 가이드)

`classes` / `code_versions` / `transcripts`(class_id·item_id·sequence·경과시간·
코드버전 FK) / `ai_explanations`의 4테이블. 발화 이벤트는 도착 순서가 보장되지
않으므로 `item_id`와 자체 `sequence`로 순서를 관리하고, 확정 결과만 영구 저장한다.
재접속 복구도 이 `sequence`에 기댄다.

## AI 호출 트리거와의 관계

임시 자막(`delta`/`partial`)마다 AI 설명을 호출하지 않는다 — 화면 자막만 갱신하고,
**확정 발화 + 코드 변경 확정**이 겹칠 때만 설명을 생성한다. 이 규칙이
[[ai-explanation-assistant|AI 설명 도우미]]의 의미 단위 트리거와 비용 통제를
전사 쪽에서 받쳐준다.

8/6 STT 회의(`Source/stt-tooling-meeting-transcript.md`)가 남은 축을 닫았다:
설계상 발화와 코드가 이미 섞여 LLM으로 가므로 **강사의 말도 호출 컨텍스트에
포함**하고, 코드 변경 없이 말만 이어지는 구간은 **침묵 5초를 경계로 발화
청크를 잘라** 그 단위로 호출한다(분·30초 단위 기계적 절단 대신 말의 단위 —
황희성 제안). 침묵이 계속되면 호출하지 않는다.

## 해소된 질문 (8/6)

- ~~학생 화면에 자막을 표시하는가~~ — 표시한다. STT 회의가 "말만 해도 학생
  화면에 자막이 계속 가야 한다"로 정리했고, UI 명세(`Source/deepgram_ui.md`)가
  학생 자막 화면을 명세했다([[speech-to-text-toolchain|음성 전사]]).
- ~~발화가 코드 변경 없이 이어질 때 무엇과 연결하는가~~ — 침묵 5초 경계의 발화
  청크 단위로 호출한다(위 절).
