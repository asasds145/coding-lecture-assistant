# 색인

위키의 진입점. 모든 도메인과 주제가 여기 나열된다. 이 파일은 파이프라인이 관리한다.

전체를 읽기 전에 `WIKI/_meta/hot.md`부터 읽으면 현재 상태를 가장 싸게 파악할 수
있다.

## 도메인

- [[product-ideas|제품 — 아이디어 후보에서 확정까지]] — 후보 다섯이
  **실시간 코딩 강의 보조 AI**로 확정되기까지, 그리고 확정 제품의 주제 지도.
- [[team-process|팀 운영과 지식 파이프라인]] — 팀이 일하는 방식. Git WIKI
  파이프라인, 회의 전사 수집, 기획 단계의 작업 리듬.

## 주제

### 확정 제품 — 실시간 코딩 강의 보조 AI

- [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]] — 제품 허브. 형태,
  기획 5대 질문, 핵심 개념.
- [[live-code-broadcast|Live Code Broadcast]] — 코드 방송 계층. SPEC_commit_17
  구현물(수업 서버 + 확장 + 학생 웹), 첫 리허설 완료.
- [[ai-explanation-assistant|AI 설명 도우미]] — AI 패널 계층. 역할·트리거·컨텍스트
  설계 완료, 학생 웹 패널 구현 시작.
- [[speech-to-text-toolchain|음성 전사 도구 선택]] — 강사 발화 층. 후보 3안 공존 +
  도입 보류 (`모순`).
- [[explanation-validation|설명 검증]] — 검증 층. 전면 파이프라인 ↔ 종료 시 1회
  축소 (`모순`).

### 팀 운영

- [[git-wiki-pipeline|Git WIKI 파이프라인]] — Source → WIKI → SPEC 3계층과 빌드
  순서, 브랜치 운용.
- [[meeting-transcript-ingestion|회의 전사 수집]] — 회의를 통째로 전사해
  파이프라인에 넣는 작업 방식. 기획 단계에서도 계속된다.

### 폐기된 후보 (이력)

주제 확정과 함께 채택되지 않은 안들. `폐기` 상태로 보존한다.

- [[welfare-blindspot-detection|복지 사각지대 발굴]] — 최고 호평, 데이터에서 막힘.
- [[waste-sorting-guide|분리배출 가이드 AI]] — 해결 방식에 이견.
- [[space-safety-review|공간 안전 점검]] — 전제에 이견.
- [[lost-item-matching|분실물 매칭]] — 기존 서비스 중복.

## 최근 빌드

- `build_24_4fa0c81` — 구현 피드백 반영. 서버 위치 결정 1건과 첫 리허설·버그
  기록 3건을 넣어 전송 방식 모순과 LLM 호출 경로 미결을 닫고, 구현 교훈 개념
  4개와 호스팅 결정 1개를 세웠다. STT 모순은 새 증거와 함께 유지.
- `build_16_f4e4cf3` — 주제 확정 반영. 기획 회의 2건과 설계·조사 문서 9건을 넣어
  제품 주제 4개를 세우고 후보 4개를 폐기했다. 문서 간 모순 2건(전송 방식, 검증
  범위) 발견. 상세는 `WIKI/_meta/build-logs/` 참고.
- `build_4_d508fad` — 1차 아이디어 회의 전사와 Git WIKI 설계 문서를 반영한 첫
  빌드. 페이지 28개 생성.
