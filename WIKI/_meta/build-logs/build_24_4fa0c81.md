# build_24_4fa0c81 — 구현 피드백 반영 (2026-08-06)

## 처리한 커밋 범위

`f4e4cf3..4fa0c81` (commit 16 → 24). Source 변경 4건, 전부 신규(A):

| Source | 종류 | 작성자 | 커밋 |
| --- | --- | --- | --- |
| `teacher-hosted-class-server.md` | 설계 | 김태훈 | `1466619` (8/5) |
| `instructor-reconnect-and-session-lifecycle.md` | 설계 | 김태훈 | `36df681` (8/6) |
| `run-output-panel-collapse.md` | 설계 | 김태훈 | `36df681` (8/6) |
| `fetch-receiver-binding-failure.md` | 자료 | 김태훈 | `36df681` (8/6) |

이번 소스들의 공통 성격: **구현이 설계로 피드백되는 첫 사이클.** SPEC_commit_17
구현물을 실제로 설치·리허설하며 나온 결정·결함·교훈이다.

## 만든 페이지 (5)

- `Concept/class-server-hosting` — 수업 서버는 교사 컴퓨터의 프로세스.
  SPEC_commit_17의 미해결 항목 1(호스팅 위치)을 닫은 결정.
- `Concept/reconnect-permanent-rejection` — 영구 거절(4409/4429)은 재시도하지
  않는다. 리허설 결함 1.
- `Concept/session-id-lifecycle` — 1회용 세션 ID와 고정 기본값의 충돌. 리허설
  결함 2.
- `Concept/run-output-panel-layout` — 그리드 붕괴 진단과 분할선·접기 설계.
- `Concept/builtin-method-receiver-binding` — fetch 수신자 바인딩 버그와 DI
  기본값 사각지대 교훈.

## 고친 페이지 (8 + 색인)

- `Concept/broadcast-transport-choice` — **`모순` → `합의됨`.** 아래 "모순" 참고.
- `Concept/llm-call-path-and-api-key` — **`검토중` → `합의됨`.** BYOK로 결정
  (SPEC_commit_17 전제 #3, 서버 위치 결정 문서가 Source에서 확인, 구현 존재).
  빌드 16의 파이프라인 제안(단기 토큰)은 이 결정으로 닫혀 본문에서 제거했다.
- `Topic/live-code-broadcast` — 아키텍처를 "확장이 곧 서버"에서 "교사 컴퓨터의
  수업 서버 프로세스"로 갱신, SSE 하위 결정을 대체 표기, 리허설 결함 절과 구현
  교훈 2건 추가.
- `Topic/speech-to-text-toolchain` — `모순` 유지, "새 증거" 절 추가(서버 위치
  결정이 Deepgram 중계를 아키텍처에 포함).
- `Topic/ai-explanation-assistant` — "미착수" → "구현 시작"(나만의 설명 패널),
  호출 경로 결정 반영, tier 버킷화 닫힘 반영.
- `Topic/live-coding-lecture-assistant` — 두 층 상태 갱신, 5대 질문 중 #2 해소
  반영.
- `Domain/product-ideas` — 주제 상태 문구 갱신.
- `WIKI/Index.md` — 주제 설명·최근 빌드 갱신.

## 모순

- **해소 1건**: `broadcast-transport-choice` (SSE ↔ WebSocket). SSE 확정(설계
  문서 `a5b60b8`, 8/5, 김태훈) ↔ WebSocket 통일(비교 문서 `e84427f`, 8/5,
  김한솔)이던 것을, `Source/teacher-hosted-class-server.md`(`1466619`, 8/5,
  김태훈)가 WebSocket 통일 + 교사 컴퓨터 호스팅 절충으로 닫았다. 리허설 문서의
  접속 로그(ws://)로 구현 전환도 확인됨. → `합의됨`으로 되돌림.
- **유지 1건**: `speech-to-text-toolchain`. 후보 3안 공존 — Deepgram(김한솔 비교
  문서 `e84427f`, 8/5) ↔ Azure(황희성 발표, 2차 회의 `a5b60b8`, 8/5) ↔ OpenAI
  구현 가이드(황희성 skill.md `066cd8f`, 8/5) — 에 도입 보류(2차 회의 "MVP
  먼저")가 겹친 상태. 새 증거: 서버 위치 결정(`1466619`, 8/5,
  `Source/teacher-hosted-class-server.md`)이 Deepgram 중계를 확정 아키텍처에
  포함했고 구현물에 transcripts 테이블·자막 패널이 존재한다. 그러나 이 문서는
  Azure·OpenAI 후보, 실측 비교, 도입 시점을 언급하지 않아 종결로 읽지 않았다.
  **Deepgram 채택이 3안 비교의 종결인지 Source에서 명시하면 다음 빌드에서
  정리된다.**
- **유지 1건**: `explanation-validation` (범위 논쟁) — 이번 소스들이 건드리지
  않아 변화 없음.

## 인사이트

- **테스트 환경이 실환경 경로를 원리적으로 실행하지 못한다는 같은 교훈이 두
  문서에서 독립적으로 나왔다.** fetch 문서의 "DI 기본값은 mock 주입 때문에 한
  번도 실행되지 않는다"와 레이아웃 문서의 "jsdom은 레이아웃을 계산하지 않아
  0px 붕괴를 못 잡는다". 테스트 전략 페이지로 묶을 재료가 쌓이는 중 — 다음
  소스가 하나 더 나오면 승격 검토.
- **리허설 결함 2건은 수정 UI를 공유한다.** 영구 거절 알림 자리에 "새 ID로
  시작" 버튼이 놓인다 — 구현 시 한 덩어리로 다뤄야 한다.
- **빌드 16의 열린 질문 "자막 표시 여부"에 구현이 사실상 답했다.** 학생 웹에
  자막 패널이 존재하고 기본 꺼짐이다(SPEC 전제 #5와 일치). 다만 1차 회의의
  "표시 불필요" 발언을 갱신하는 Source는 여전히 없다 — 조용한 갈라짐이 구현
  기정사실로 닫히는 모양새라, 팀이 인지하고 있는지 확인할 가치가 있다.
- **세션 아카이브("지난주 수업 다시 보기")가 두 곳에서 당기고 있다.** 호스팅
  결정은 아카이브 요구를 클라우드 전환 신호로 보류했는데, 세션 ID 기록 분리
  논의는 정확히 그 요구를 전제로 한다. 아카이브가 정말 나중 문제인지 곧 필요한
  것인지가 세션 ID 정책 결정에 먼저 걸린다.

## 열린 질문 (이번 소스에서 새로 나온 것)

- 세션 ID: 사람이 정하는가 확장이 만드는가 / 재사용 허용 시 기록을 어떻게
  가르는가.
- `INSTRUCTOR_EXISTS` 이어받기 허용 여부 / `CLASS_FULL`일 때 학생 화면.
- 교사 컴퓨터가 30명 방송 + 오디오 중계 + 저장을 감당하는지 실측.
- 헤드리스 브라우저 스모크 테스트 도입 여부 — CI 브라우저 의존이라는 대가.
- 분할선 기본값(콘솔 220px, 코드 최소 160px)의 실강의 해상도 검증 / 접힘 상태의
  세션 간 기억 / 자막 오버레이 전환 / 강사 쪽 웹뷰 동일 문제 여부.
- Deepgram 키 입력 UX(설정 화면 vs 최초 실행 프롬프트).

## 린트 결과

- Source Lint: 통과 (문서 17개) · AGENTS 동기화: 통과 · Codex 자산 동기화: 통과.
- Ingestion Lint: **1회차 통과** (페이지 42개). 미해결 린트 없음.
