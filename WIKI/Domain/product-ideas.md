---
제목: 제품 — 아이디어 후보에서 확정까지
계층: Domain
상태: 합의됨
태그: [아이디어, 강남구]
근거: [Source/ideation-meeting-1-transcript.md, Source/planning-meeting-1-transcript.md, Source/planning-meeting-2-transcript.md, Source/teacher-hosted-class-server.md, Source/fetch-receiver-binding-failure.md, Source/stt-tooling-meeting-transcript.md, Source/explanation-validation-meeting-transcript.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 제품 — 아이디어 후보에서 확정까지

강남구 해커톤에 낼 제품의 지도. 1차 아이디어 회의(2026-08-05)에서 후보 다섯이
나왔고, **주제는 [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]]로
확정됐다.** 명시적 선언 문서는 없지만 1차 기획 회의의 "이미 저희가 선택을
했으니까 … 밀고 나가는 게"(김태훈)가 결정을 전제하며, 이후 모든 Source(기획 회의
2건, 설계·조사 문서 6건)가 이 제품에 대한 것이다.

## 확정 제품과 그 주제들

- [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]] — 제품 허브. 형태,
  5대 질문, 핵심 개념.
- [[live-code-broadcast|Live Code Broadcast]] — 코드 방송 계층. v0.5.1에서
  SPEC_commit_17 구현물로 발전, 첫 리허설(8/6)을 거쳤다.
- [[ai-explanation-assistant|AI 설명 도우미]] — AI 패널 계층. 학생 웹 "나만의
  설명" 패널로 구현이 시작됐다.
- [[speech-to-text-toolchain|음성 전사 도구 선택]] — 강사 발화 층. Deepgram으로
  확정, 상세 명세 존재 (8/6).
- [[explanation-validation|설명 검증]] — 검증 층. 수업 종료 시 1회 리뷰로 합의
  (8/6).
- [[student-learning-memory|학생 학습 메모리]] — 리뷰를 다음 수업 개인화로 잇는
  층 (`모순` — 프로필 저장 위치·LLM 호출 경로).

## 폐기된 후보 넷 (이력)

채택되지 않았다. 페이지는 이력 보존을 위해 `폐기` 상태로 남긴다.

- [[welfare-blindspot-detection|복지 사각지대 발굴]] — "문제 접근은 너무 좋다"는
  최고 호평을 받았으나 데이터에서 막혔던 안. **왜 최종적으로 접었는지는 Source에
  기록이 없다.**
- [[waste-sorting-guide|분리배출 가이드 AI]] — 실생활 공감대는 높았으나 해결
  방식에 이견.
- [[space-safety-review|공간 안전 점검]] — 전제 자체에 이견이 갈렸던 안.
- [[lost-item-matching|분실물 매칭]] — 기존 서비스 중복으로 가장 약하다는 평.

## 후보를 가로질렀던 제약 (선택 단계의 기준)

다섯 후보를 겹쳐 봤을 때 반복해서 나온 벽들. 확정 제품에도 일부는 계속 적용된다.

- [[two-day-hackathon-scope|이틀 구현 범위]] — 후보를 떨어뜨린 실질 기준이었고,
  지금은 기획의 속도 원칙("만들어보고 최적화는 나중")으로 이어진다.
- [[existing-service-overlap|기존 서비스 중복 검증]] — 셋이 같은 공격을 받았다.
  확정 제품은 이 검증을 통과한 유일한 후보였다.
- [[user-adoption-barrier|채택 장벽]] — "만들어도 안 쓰면 그만"이라는 반복 지적.
  확정 제품에도 여전히 유효한 질문이다.
- [[gangnam-district-anchor|강남구 한정 제약]] — 가산점 조건. 확정 제품은 지역
  연결이 약한 쪽이었으므로, 사실상 강남구 가산점보다 문제의 질을 택한 셈이다.
  단 이 트레이드오프가 명시적으로 논의된 기록은 없다.
- [[personal-data-risk|개인정보 리스크]] — 복지·공간 후보가 걸렸던 벽. 후보
  폐기와 함께 `폐기`.

## 이 도메인에 속하지 않는 것

팀 협업 방식과 위키 파이프라인은 [[team-process|팀 운영과 지식 파이프라인]]에
있다. 만들 제품과 만드는 방식은 분리해 둔다.
