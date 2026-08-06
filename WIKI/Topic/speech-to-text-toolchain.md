---
제목: 음성 전사 도구 선택 — Deepgram으로 확정
계층: Topic
상태: 합의됨
태그: [기술스택, 데이터, 운영]
근거: [Source/ideation-meeting-1-transcript.md, Source/deepgram-stt-comparison.md, Source/skill.md, Source/planning-meeting-2-transcript.md, Source/planning-meeting-1-transcript.md, Source/teacher-hosted-class-server.md, Source/stt-tooling-meeting-transcript.md, Source/deepgram_guide.md, Source/deepgram_ui.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 음성 전사 도구 선택 — Deepgram으로 확정

말을 텍스트로 바꾸는 층. [[meeting-transcript-ingestion|회의 전사 수집]](팀 도구)과
[[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]](제품)가 이 층을
공유한다. **후보 3안 공존 + 도입 보류의 `모순`이 해소됐다** — STT 회의(8/6,
`Source/stt-tooling-meeting-transcript.md`, commit `fdb072f`)가 Deepgram 직결을
전제로 진행됐고, 회의 중 황희성이 착수한 상세 명세 2건(`Source/deepgram_guide.md`
commit `500f510`, `Source/deepgram_ui.md` commit `3d2d72b`)이 main에 merge되며
**Deepgram Nova-3 채택이 Source에서 닫혔다.** 2차 회의의 "MVP 보고 그다음에"
보류도 이 회의로 사실상 뒤집혔다 — 도입은 확정이고 구현 명세까지 존재한다.

단, 비교 문서가 설계했던 실측 비교(CER/WER·코드 용어·지연·비용)는 **실행되지
않은 채** 수렴으로 종결됐다. 한국어 정확도 검증은 이제 선정 조건이 아니라 실전
리허설의 몫이다.

## 전사의 목적 — 자막이면서 맥락

1차 기획 회의의 답은 "표시가 목적이 아니라 AI에게 맥락 전달"이었다. 8/6 회의가
이를 둘로 정리했다: **자막은 실시간으로 계속 학생에게 방송**하고(코드를 안 치고
말만 해도 학생 화면이 산다), **AI 설명 호출은 발화를 5초 침묵 기준 청크로 잘라**
코드와 함께 보낸다. 발화-코드 연결 구조는
[[transcript-code-linking|전사-코드 연결]]에, 호출 트리거는
[[ai-explanation-assistant|AI 설명 도우미]]에 있다.

## 확정 설계 요약 (deepgram_guide)

- **연결**: 로컬 수업 서버([[class-server-hosting|교사 컴퓨터의 프로세스]])가
  마이크 오디오를 Deepgram Streaming WebSocket으로 중계. `model=nova-3`,
  `language=ko`, `interim_results` + `endpointing=800` + `utterance_end_ms=5000`.
- **확정 규칙**: `is_final=true` 구간을 발화 버퍼에 누적하고, `speech_final` /
  5초 무음(`UtteranceEnd`) / 교사 수동 확정 / 수업 종료 중 먼저 오는 조건으로
  하나의 확정 발화를 만든다. 중복 확정 방지 상태기(COLLECTING→FINALIZING→
  FINALIZED)와 `utteranceId` 유일 저장을 명세했다. 교실 소음에서 무음 감지가
  늦어질 수 있어 **수동 확정 버튼**이 안전판이다.
- **저장·방송·복구**: 확정 발화만 SQLite에 저장하고, 저장 성공 후에만 방송한다.
  재접속 복구는 [[transcript-sequence-recovery|sequence 설계]] 참고.
- **개인정보**: 원본 음성은 로컬에 저장하지 않는다 —
  [[audio-no-storage-policy|비저장 정책]] 참고. API 키는 교사 컴퓨터
  SecretStorage에만, 학생·로그·DB 노출 금지.
- **장애 격리**: Deepgram이 죽어도 코드 방송·학생 연결·기존 전사 복구는
  계속 동작해야 한다(지수 백오프 재연결 최대 5회, KeepAlive 4초 간격).

## UI 연동 (deepgram_ui)

교사 UI: 서버 상태·접속 주소·참가 코드 / API 키 입력(마스킹, 연결 테스트, 재표시
금지) / 마이크 선택·음량 테스트 / 무음 카운트 표시(`3 / 5초`)와 수동 확정 /
중간 전사 미리보기 / 확정 자막 목록의 **수정·삭제**(학생 화면·복구 데이터에도
반영) / 마이크·Deepgram·DB·방송 4개 상태 배지(색만으로 구분 금지). 학생 UI:
자막 목록(sequence 오름차순, 중복 무시), 재접속 복구 진행 표시. 이벤트 계약
(`stt.*`, `transcript.*`, `session.*`)과 구현 우선순위 3단계(필수→안정성→편의)가
명세에 있고, 학생이 보낼 수 없는 이벤트 목록(권한 경계)도 정의됐다.

## 채택 이력 — 세 후보가 어떻게 좁혀졌나

- **Deepgram Nova-3** (김한솔 비교 문서, 8/5) — 추천 근거는 한국어 정확도가
  아니라 설계 맞음새: 단어별 시간·신뢰도, `is_final`/`speech_final` 구분,
  WebSocket 중계 용이, 낮은 초기 비용.
- **Azure Speech** (황희성 조사 발표, 8/5) — "가장 안전한" 안. 클로바(5분 재접속
  한계)·OpenAI(60분 세션 한도) 탈락 근거와 함께.
- **OpenAI Realtime** (황희성 구현 가이드, 8/5) — 60분 한도를 운영 전략으로
  푸는 상세 설계까지 갔던 안.

8/5 서버 위치 결정이 Deepgram 중계를 아키텍처에 포함하며 기울었고, 8/6 회의와
명세가 종결했다. 비교 문서가 남긴 유산은 도구 선택보다 구조다: **강사 음성은
1회만 전사해 서버가 전체에 방송한다**(STT 비용이 학생 수에 비례하지 않게),
확정만 저장한다, 임시 자막마다 LLM을 호출하지 않는다 — 전부 확정 명세에
승계됐다. faster-whisper는 음성을 외부로 못 보내는 환경용 후속 후보로 남는다.

## 회의 전사 도구 (팀 쪽, 아이디어 회의 시점의 기록)

역할 분담 원칙 "음성은 Plaud나 클로바, 텍스트는 LLM"(이지수), Plaud 하드웨어
소개(김한솔), 실제 회의는 아이폰 녹음기 처리 — 이력으로 유지.
[[meeting-transcript-ingestion|회의 전사 수집]] 참고.

## 열린 질문

- **교실 소음 실측** — Endpointing이 소음에서 침묵을 못 잡을 수 있다는 주의가
  명세에 있다(§12.7). 실제 교실에서 마이크·무음 기준 검증 필요.
- Deepgram 측 데이터 처리 — `mip_opt_out` 등 옵션 검토가 도입 전 과제로 남았다.
- 마이크 장비 요구 목록("쓸 거면 설치하라고 해야지") 문서화는 여전히 안 됐다.
- 한국어+영어 혼용·코드 용어 인식률은 이제 리허설에서 확인한다 — 실측 비교표
  없이 채택했으므로, 품질 문제가 나오면 되돌아올 지점이 여기다.
