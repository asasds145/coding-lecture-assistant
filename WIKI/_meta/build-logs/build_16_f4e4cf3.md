# 빌드 로그 — build_16_f4e4cf3

- 기준 커밋: commit 16 · `f4e4cf3` · 2026-08-05 ("Merge pull request #2")
- 처리 범위: `d508fad..f4e4cf3` (빌드 4 이후 전부)
- 반영한 Source 문서 11건 (+ 이름만 바뀐 전사 1건)

## 처리한 커밋 범위

| 커밋 | 내용 | 들어온 문서 |
|---|---|---|
| `430bdda` | 전사 `.txt`→`.md` 이전 (위키 커밋) | `ideation-meeting-1-transcript.md` — frontmatter만 추가, 내용 동일이라 재반영 없음 |
| `a52145c`→`5abe9ea` | 코드 단위 문서 (한솔 브랜치 merge) | `code-unit.md` |
| `89896f5`·`066cd8f` | 검증 설계 초안 | `skill.md`, `val.md` |
| `c1843da` | 음성 인식 비교 | `deepgram-stt-comparison.md` (+ 흐름도 SVG/PNG) |
| `a5b60b8` | 설계 문서·기획 회의록·볼트 이관 | 설계 2건, 기획 회의 전사 2건, `selection-restore-across-rerenders.md` |
| `e84427f` | **실시간 강의 전달을 WebSocket으로 통일** | `deepgram-stt-comparison.md` 수정 — 모순 1의 한쪽 |
| `128e361`·`455d00b` | 검증 문서·질문을 Source로 | `llm_ast_code_explanation_validation.md`, `Question.md` |
| `f4e4cf3` | PR #2 merge (heesung/skii) | — |

## 페이지 변화 (28 → 37)

**새 주제 3 + 승격 1**

- `Topic/live-code-broadcast.md` — 방송 계층. v0.5.1 구현 현황과 아키텍처 결정.
- `Topic/ai-explanation-assistant.md` — AI 패널 계층. 역할·트리거·컨텍스트·비용.
- `Topic/explanation-validation.md` — 검증 층 (`모순`).
- `Concept/speech-to-text-toolchain.md` → **Topic으로 승격** — 조사 2건과 회의
  토론이 쌓여 서브시스템 허브가 됨 (`모순`).

**새 개념 6**

- `personalized-explanation` — 개인화 = 궁극 목표. 프로필, tier 버킷화.
- `lecture-session-context` — 세션 하나·타임라인 피드·롤링 요약·종료 액션.
- `llm-call-path-and-api-key` — 최우선 미결. BYOK ↔ 중계 (`검토중` — 파이프라인
  제안 포함).
- `broadcast-transport-choice` — SSE ↔ WebSocket (`모순`).
- `selection-restore-pattern` — 재렌더링 선택 복원 구현 교훈.
- `transcript-code-linking` — 발화-코드 시점 연결과 이벤트·저장 구조.

**갱신 10** — `live-coding-lecture-assistant`(제품 허브로 재구성, 확정 반영),
`code-block-level-explanation`(code-unit 문서로 대폭 보강),
`product-ideas`(확정+폐기 반영, 검토중→합의됨),
`team-process`(기획 리듬·황희성 합류, 검토중→합의됨),
`realtime-annotation-vs-prompting`(역할 3+지연 허용),
`two-day-hackathon-scope`(질문을 닫는 기준),
`lecture-target-audience`(커리큘럼 가드레일),
`git-wiki-pipeline`(일괄 merge 운용), `meeting-transcript-ingestion`(기획 전사
계속), `Index.md`.

**폐기 13** — 주제 확정으로 후보 4개 Topic(welfare-blindspot-detection,
waste-sorting-guide, space-safety-review, lost-item-matching)과 그 전속 개념
9개(child-eye-view-safety, multi-persona-space-review, lost-pet-matching,
physical-ai-waste-sorter, waste-policy-inconsistency, synthetic-data-for-welfare,
welfare-priority-ranking, administrative-reality-gap, personal-data-risk)를
`폐기`로 전환. **이로써 빌드 4의 모순 5건(후보 내부 대립)은 무효화됐다.**

## 모순 (신규 2건 — 팀 합의 필요)

1. **학생 전달 채널: SSE ↔ WebSocket** — `Concept/broadcast-transport-choice.md`
   - SSE 확정 주장: 설계 문서 §3.3 (김태훈, commit `a5b60b8`, 8/5,
     `Source/live-code-broadcast_and_ai-assistant.md`) + v0.5.1 구현 + 2차 회의 발표
   - WebSocket 통일 주장: 비교 문서 "WebSocket 통신 결정" 절 (김한솔, commit
     `e84427f` 8/5 18:04, `Source/deepgram-stt-comparison.md`) — SSE 표기를
     의도적으로 고친 커밋
   - 서버 위상 차이(확장 내장 LAN 서버 ↔ 별도 수업 서버)와 얽혀 있음
2. **검증 범위: 설명마다 전면 ↔ 세션 종료 시 1회** — `Topic/explanation-validation.md`
   - 전면 파이프라인: 검증 설계 문서 (이지수, commit `128e361`, 8/5,
     `Source/llm_ast_code_explanation_validation.md`)
   - 종료 시 1회로 축소(+"검증이 꼭 필요한가" 회의론): 2차 기획 회의 (commit
     `a5b60b8`, 8/5, `Source/planning-meeting-2-transcript.md`)

**모순은 아니지만 결정 보류로 기록된 것**: STT 1차 후보가 3안 공존(Deepgram —
김한솔 문서 ↔ Azure — 황희성 발표 ↔ OpenAI Realtime — 황희성 구현 가이드) +
도입 자체 보류(2차 회의). `Topic/speech-to-text-toolchain.md`를 `모순`으로 표시.

## 인사이트

- **주제 확정이 문서로는 선언되지 않았다.** "이미 저희가 선택을 했으니까"(1차
  기획 회의)가 유일한 근거다. 왜 이 안이 이겼는지, 최고 호평이던 복지 안이 왜
  접혔는지 기록이 없어 이력이 추정으로만 남는다.
- **서버 위상이 문서마다 다르다.** 김태훈 계열(설계·구현)은 강사 노트북의 확장이
  곧 서버(LAN), 김한솔·황희성 계열(비교·가이드)은 별도 "수업 서버/백엔드+DB"를
  전제한다. 전송 방식 모순(위 1번)의 뿌리가 여기 있을 가능성이 높다.
- **skill.md의 단기 토큰(client secret) 패턴이 §5.1 미결(API 키 처리)의 세 번째
  선택지가 될 수 있다** — `llm-call-path-and-api-key`에 파이프라인 제안으로 명시
  (`검토중`). LLM 제공사의 지원 여부 확인 필요.
- **황희성의 입장 변화가 문서로 남았다**: 회의에선 OpenAI 60분 한도를 위험으로
  꼽아 Azure를 추천했으나, 이후 그 한도를 세션 교체로 운영하는 OpenAI 구현
  가이드를 작성했다. 두 문서 다 유효한 Source라 STT 후보가 갈라진 채다.
- **양 STT 문서가 독립적으로 같은 결론에 도달한 지점**: 강사 음성 1회 전사(학생 수
  비례 금지), 확정 발화 시점에만 LLM 호출, 임시/확정 자막 구분. 이 부분은 후보와
  무관하게 합의로 간주 가능하다.
- 1차 아이디어 회의의 열린 질문 "강사 음성과 코드를 어떻게 정렬하는가"(빌드 4
  기록)는 이번에 `transcript-code-linking`으로 답이 들어왔다 — 위키의 열린 질문이
  실제로 다음 커밋에서 닫힌 첫 사례.

## 열린 질문

1. 모순 2건 — 전송 방식(SSE↔WebSocket, 서버 위상 포함)과 검증 범위. Source에서
   합의 필요.
2. STT — 후보 확정 실험(비교 문서의 측정표)을 언제 하는가, MVP는 전사 없이
   나가는가.
3. LLM 호출 경로와 API 키(§5.1 최우선 미결) — BYOK / 중계 / (제안) 단기 토큰.
4. 학생 화면에 자막을 표시하는가 — 1차 기획 회의(불필요)와 이후 문서 2건(표시)이
   조용히 갈라져 있다.
5. 중고등학교 파이썬 수업 존재 여부 — 여전히 "피셜". 교사 인터뷰 미실행.
6. 강남구 가산점 — 확정 제품은 지역 연결이 약하다. 포기인지, 연결 논리를 만들
   것인지 논의 기록 없음.
7. 전사 저장 규약(파일명·frontmatter 꼴)의 계약 문서화 — 빌드 4부터 이월.

## 미해결 린트

없음.

## 린트 결과

- Source Lint: 통과 (문서 13개)
- AGENTS 동기화: 통과
- Ingestion Lint: **1회차 통과** (페이지 37개)
