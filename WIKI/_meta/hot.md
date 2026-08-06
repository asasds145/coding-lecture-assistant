# 최근 맥락

- 기준 커밋: **commit 24** · `4fa0c81` · 2026-08-06 ("Merge pull request #3")
- 빌드: `build_24_4fa0c81` · 위키 페이지 42개 (활성 29 + 폐기 13)

파이프라인이 빌드마다 처음부터 다시 쓰는 스냅샷이다. 위키 전체를 읽기 전에 이
파일부터 읽으면 현재 상태를 가장 싸게 파악할 수 있다.

## 제품 한 줄

**[[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]]가 기획을 지나 구현
피드백 단계에 들어섰다.** SPEC_commit_17 구현물(수업 서버 + VS Code 확장 + 학생
웹)이 존재하고 8/6 첫 리허설을 거쳤다. 아키텍처의 큰 미결이 이번에 닫혔다:
실시간 채널은 WebSocket 통일, 수업 서버는 [[class-server-hosting|교사 컴퓨터의
프로세스]], LLM 호출은 학생 BYOK 직접 호출. AI 설명 패널("나만의 설명")도 학생
웹에서 동작하기 시작했다. 남은 큰 논쟁은 STT 도구 선택(Deepgram으로 기울었으나
미종결)과 설명 검증 범위 둘이다.

## 지도

**도메인**

- [[product-ideas|제품]] — 후보에서 확정까지 + 확정 제품의 주제 지도
- [[team-process|팀 운영과 지식 파이프라인]] — 작업 리듬, 구성원 4인

**주제 — 확정 제품**

- [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]] — 제품 허브, 기획
  5대 질문과 답 매핑
- [[live-code-broadcast|Live Code Broadcast]] — 방송 계층. SPEC_commit_17
  구현물, 첫 리허설 완료. 리허설 결함 2건([[reconnect-permanent-rejection|재연결
  정책]], [[session-id-lifecycle|세션 ID 수명]])과 구현 교훈 3건이 여기 매달린다
- [[ai-explanation-assistant|AI 설명 도우미]] — AI 패널. 구현 시작(나만의 설명
  패널), 호출 경로는 BYOK로 결정
- [[speech-to-text-toolchain|음성 전사 도구 선택]] — `모순`: 후보 3안 + 도입
  보류. 새 증거로 Deepgram 쪽으로 기울었으나 미종결
- [[explanation-validation|설명 검증]] — `모순`: 설명마다 전면 ↔ 세션 종료 시 1회

**주제 — 팀 운영**

- [[git-wiki-pipeline|Git WIKI 파이프라인]] — 3계층, 커밋 쌓아 일괄 merge 운용
- [[meeting-transcript-ingestion|회의 전사 수집]] — 기획 회의도 같은 방식으로 계속

## 미확정

**모순 (2) — 팀 합의 필요**

- `WIKI/Topic/speech-to-text-toolchain.md` — STT 후보 3안 공존(Deepgram ↔ Azure
  ↔ OpenAI) + 도입 보류. 8/5 서버 위치 결정이 Deepgram 중계를 아키텍처에
  포함했지만, 3안 비교의 종결인지 Source에서 닫히지 않았다.
- `WIKI/Topic/explanation-validation.md` — 검증 범위. 설명마다 전면 파이프라인
  (이지수) ↔ 세션 종료 시 1회 + "꼭 필요한가"(2차 회의).

**검토중 (2) — 파이프라인 제안 포함, 확인 필요**

- `WIKI/Concept/existing-service-overlap.md` — 빌드 4의 횡단 패턴. 팀 확인 안 됨.
- `WIKI/Concept/user-adoption-barrier.md` — 위와 같음. 확정 제품에도 유효한 질문.

## 최근 변화

- 구현 피드백 소스 4건(서버 위치 결정 1, 리허설·버그 기록 3) 반영. 페이지 37 →
  42(신규 5, 갱신 8).
- **모순 1건 해소**: 전송 방식 SSE ↔ WebSocket →
  [[broadcast-transport-choice|WebSocket 통일]] + 교사 컴퓨터 호스팅 절충으로
  `합의됨`.
- **미결 1건 종결**: [[llm-call-path-and-api-key|LLM 호출 경로]] — BYOK로 결정,
  빌드 16의 파이프라인 제안(단기 토큰)은 닫힘. `검토중` → `합의됨`.
- 첫 리허설 결함 2건(영구 거절 무한 재시도, 1회용 세션 ID × 고정 기본값)과 구현
  교훈 2건(fetch 수신자 바인딩, 그리드 레이아웃 붕괴)이 개념으로 들어옴.
- 빌드 16의 열린 질문 "자막 표시 여부"는 구현(자막 패널, 기본 꺼짐)이 사실상
  답했다 — 단 Source의 명시적 갱신은 아직 없다.

## 열린 질문

1. **STT 종결 여부** — Deepgram 채택이 3안 비교의 종결인가? 실측 비교(비교
   문서의 측정표)는 하는가? 도입 시점은?
2. **검증 범위 모순의 합의** — Source 갱신으로만 해소된다.
3. **세션 ID 정책** — 자동 생성 vs 사람 지정, 재사용 시 기록 분리. 세션
   아카이브("다시 보기") 요구와 얽혀 있고, 아카이브는 클라우드 전환 신호로
   보류된 상태라 순서 정리가 필요하다.
4. **재연결 예외 처리** — `INSTRUCTOR_EXISTS` 이어받기, `CLASS_FULL` 학생 화면.
5. **교사 컴퓨터 부하 실측** — 30명 방송 + 오디오 중계 + 저장 동시 감당 여부.
6. **헤드리스 브라우저 스모크 테스트 도입** — jsdom이 못 잡는 회귀 2종이 확인됨,
   대가는 CI 브라우저 의존.
7. **중고등학교 파이썬 수업 존재 여부** — 여전히 "피셜". 교사 인터뷰 미실행.
8. **강남구 가산점** — 확정 제품은 지역 연결이 약하다. 포기 여부 논의 기록 없음.
9. 전사 저장 규약의 계약 문서화 (빌드 4부터 이월).
