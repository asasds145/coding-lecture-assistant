---
제목: 데이터·이벤트 명세 — WebSocket 어휘·저장 스키마·sequence 규약
기준커밋: 53e222d
기준번호: 60
생성: 2026-08-06
---

# 데이터·이벤트 명세

근거 위키: `Concept/transcript-code-linking`(합의됨),
`Concept/transcript-sequence-recovery`(합의됨), `Concept/broadcast-transport-choice`
(합의됨), `Concept/session-id-lifecycle`(합의됨), `Topic/speech-to-text-toolchain`
(합의됨), `Concept/audio-no-storage-policy`(합의됨).

**이 문서는 위키에 이름이 적혀 있는 것만 모았다.** 필드 수준 스키마는 위키에
없으므로 지어내지 않았다 — 이름과 의미, 그리고 지켜야 할 규약만 정의한다. 필드
설계는 구현 몫이되, 아래 공통 필드와 규약은 계약이다.

## 1. 전송 채널

- **R-DAT-1** 모든 실시간 채널은 **WebSocket**이다. 학생 전달용 별도 단방향
  연결(SSE)을 추가하지 않는다.
- 접속 형태(구현물 확인됨): `ws://<host>:<port>/ws?role=instructor&sessionId=…`
- 역할: `instructor` / (학생). 권한 경계는 §4.

## 2. 이벤트 어휘

서버가 관리하는 것은 **개인화 이전의 공통 수업 원본**이다. 학생 화면이 여기에 자기
프로필을 더해 개인화한다.

### 2.1 코드·세션

| 이벤트 | 의미 |
| --- | --- |
| `code.patch` | 코드 변경. **MVP는 파일 전문 스냅샷을 유지**하고 델타 전환은 최적화 후보로만 남긴다 |
| `code.unit.completed` | 완성된 AST 문장·블록·함수 — 설명 단위와 맞물린다 |
| `file.snapshot` | 재접속·복구용 현재 코드 |
| `tree` | 파일 트리 (AI 컨텍스트의 "프로젝트 지도" 재료) |
| `active` | 활성 파일 전문 + 변경 범위 |
| `runStart` / `output` / `runEnd` | 파이썬 실행 방송. 동시에 AI 컨텍스트 재료 |
| `session.ended` | 세션 종료 |
| `session.resume` | 재접속 시 `lastSequence` 이후분 요청 |

### 2.2 전사

| 이벤트 | 의미 |
| --- | --- |
| `transcript.partial` | 수정될 수 있는 중간 자막. **저장하지 않는다** |
| `transcript.final` | 확정 발화. **저장 후에만 방송**, LLM 트리거 대상 |
| `transcript.updated` | 교사의 자막 수정. **새 sequence를 받는다** |
| `transcript.deleted` | 교사의 자막 삭제. **새 sequence를 받는다** |
| `transcript.snapshot` | `lastSequence`가 없거나 유효하지 않을 때 세션 전체 |
| `stt.*` | STT 상태 계열 (연결·마이크·무음 카운트 등) |

`transcript.updated`/`deleted`에 새 sequence를 주는 이유는 **재접속 복구 스트림에
자연히 포함되게** 하기 위해서다. 이걸 sequence 없는 사이드밴드로 만들면 끊겼던
학생이 수정 전 자막을 보게 된다.

### 2.3 공통 필드

- **R-DAT-2** 모든 수업 이벤트는 `sessionId` / `sequence` / `timestamp`를 갖는다.

## 3. sequence 규약

- **R-DAT-3** `sequence`는 세션 안에서 **단조 증가**한다.
- **R-DAT-4** `sequence`는 **DB 트랜잭션 안에서만** 증가시킨다. 메모리 값으로
  관리하지 않는다 — 서버 재시작 시 DB에서 복구되어야 한다.
- **R-DAT-5** 확정 전사는 **저장(+ `last_sequence` 갱신) 트랜잭션 성공 후에만**
  방송한다. 저장 실패분은 방송하지 않고 교사에게 알린다.
- **R-DAT-6** 수신 측 규칙: 이미 처리한 sequence **이하는 무시**, `+1`이면 정상
  처리, **건너뛰면 누락 복구 요청**.
- **R-DAT-7** 동일 `utteranceId`는 중복 표시하지 않는다.
- **R-DAT-8** 발화 이벤트는 도착 순서가 보장되지 않는다. `item_id`와 자체
  `sequence`로 순서를 관리한다.

### 3.1 미해결 — sequence 공간이 하나인가 둘인가

위키가 명시적으로 열어 둔 질문이다. 명세는 sequence를 "수업 이벤트의 순서"라고
정의했는데, **코드 방송 이벤트와 전사 이벤트가 같은 sequence 공간을 쓰는지 별도
공간인지는 확정되지 않았고 구현물과의 대조가 필요하다.**

- 하나면 재접속 복구가 단일 스트림으로 단순해지지만, 코드 방송이 초당 여러 번
  증가시키는 값에 전사가 얹힌다.
- 둘이면 각각 독립적으로 복구되지만 학생 화면에서 두 스트림의 상대 순서가 흐려진다.

**임의로 정하지 말고 사람에게 확인한다.** 어느 쪽이든 §3의 나머지 규약은 그대로다.

### 3.2 미해결 — 저장 실패 후 재시도

"공백·중복을 피하려면 트랜잭션 성공 시점에 확정하는 것을 권장한다"까지가 위키에
있는 전부다. 재시도 시 **새 번호인지 예약 번호인지는 구현 몫**으로 남았다.

## 4. 권한 경계

- **R-DAT-9** 학생은 **수신 권한만** 갖는다. 학생이 보낼 수 없는 이벤트 목록이 STT
  UI 명세에 정의돼 있고, 구현은 서버에서 역할별로 거부해야 한다 — 클라이언트에서
  버튼을 숨기는 것으로 충족되지 않는다.
- **R-DAT-10** 수업별 참가 토큰을 둔다. **참가 코드는 인증이 아니다** — 실수 접속을
  줄이는 장치일 뿐이라는 사실을 UI 문구에서도 오해하게 만들지 않는다.
- **R-DAT-11** 연결 수와 메시지 크기에 상한을 둔다.
- **R-DAT-12** 정원 기본 30명. 초과는 `4429 CLASS_FULL`.

### 4.1 close code

| code | 이름 | 재시도 |
| --- | --- | --- |
| 4409 | `SESSION_ENDED` | **금지** |
| 4409 | `INSTRUCTOR_EXISTS` | **금지** |
| 4429 | `CLASS_FULL` | **금지** |
| 그 외 | — | 무조건 재시도 (지수 백오프) |

상세는 `broadcast-layer-spec.md` §3.

## 5. 저장 스키마

### 5.1 위키에 이름이 있는 테이블

**전사-코드 연결 설계의 4테이블**

| 테이블 | 위키에 적힌 내용 |
| --- | --- |
| `classes` | 수업 |
| `code_versions` | 코드 버전 |
| `transcripts` | `class_id` · `item_id` · `sequence` · 경과시간 · 코드버전 FK |
| `ai_explanations` | 학생에게 나간 AI 설명 |

**세션 테이블** — `sessions`(`last_sequence`, `status`). STT 저장도 같은 구조에
얹힌다.

> **불일치 주의**: 위키는 `classes`(전사-코드 연결 문서)와 `sessions`(STT 명세·세션
> ID 문서)를 각각 다른 문서에서 가져왔다. **같은 것을 두 이름으로 부르는지, 다른
> 테이블인지는 위키에 답이 없다.** 구현 전에 구현물(`Product/SPEC_commit_17/`)의
> 실제 스키마와 대조하고, 하나로 정한 뒤 그 결정을 Source에 기록한다. 이 명세는
> 임의로 통합하지 않는다.

### 5.2 저장 원칙

- **R-DAT-13** **확정 결과만 영구 저장한다.** 중간 전사(`is_final=false`)는 저장
  대상이 아니다.
- **R-DAT-14** 확정 발화는 **발화 확정 시점의 코드 버전과 묶어** 저장한다.
- **R-DAT-15** 원본 음성·녹음 파일·전송 완료된 오디오 청크·API 키는 **저장하지
  않는다**(`stt-layer-spec.md` §7).
- **R-DAT-16** 확정 전사의 **기본 보존 기간은 7일**(설정 가능)이고, 지나면 자동
  삭제한다.
- **R-DAT-17** 세션 `status`는 파일 DB에 남아 서버 재시작에도 유지된다 — 이 성질이
  세션 ID 결함의 원인이었으므로(`broadcast-layer-spec.md` §4), 성질을 없애지 말고
  **ID 생성 정책으로 푼다.**

### 5.3 학생 로컬 저장

서버가 아니라 브라우저에 사는 데이터. 목록은 `student-web-spec.md` §6.

**R-DAT-18** 학생 브라우저는 `{sessionId, lastSequence}`만 복구용으로 저장한다.

## 6. 데이터 흐름 요약

```text
[강사 VS Code]
   코드 편집 ──▶ code.patch / file.snapshot ──▶ code_versions 저장 ──▶ 학생 방송
   Run      ──▶ runStart/output/runEnd      ──────────────────────▶ 학생 방송 + AI 컨텍스트
   AST 완성 ──▶ code.unit.completed         ──────────────────────▶ AI 트리거

[강사 마이크]
   오디오 ──▶ 수업 서버 ──▶ Deepgram ──▶ is_final 누적
                                        └─ 확정 조건 4종 중 먼저 오는 것
                                             ──▶ ① SQLite 트랜잭션 저장
                                                 ② last_sequence 갱신
                                                 ③ 성공 후에만 transcript.final 방송

[학생 브라우저]
   방송 수신 ──▶ 화면 갱신 + {sessionId, lastSequence} 저장
             └─▶ 프롬프트 조립(7계층) ──▶ ExplainClient ──▶ 설명 카드

[수업 종료]
   체크포인트·실행결과·AST·나간 설명·질문 ──▶ 압축 ──▶ 검증 LLM 1회 ──▶ 리뷰 JSON
                                                                    └─▶ 강사 확인·수정 ──▶ 학생 공개
```
