# 최근 맥락

- 기준 커밋: **commit 4** · `d508fad` · 2026-08-05 ("회의녹음: 1차 아이디어 회의 녹음")
- 빌드: `build_4_d508fad` (최초 빌드) · 위키 페이지 28개

파이프라인이 빌드마다 처음부터 다시 쓰는 스냅샷이다. 위키 전체를 읽기 전에 이
파일부터 읽으면 현재 상태를 가장 싸게 파악할 수 있다.

## 제품 한 줄

**제품은 아직 정해지지 않았다.** 강남구 해커톤(기간 이틀)에 낼 주제를 고르는
1차 아이디어 회의에서 후보 다섯이 나왔고, 회의는 주제 결정에 도달하기 전에
끝났다. 저장소 이름이 된 [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]]
— 강의 중 코드에 실시간으로 설명을 붙여 "프롬프트 없이 AI를 사용하게" 하는 도구 —
가 원안이고 기존 도구 대비 차별점 방어에 유일하게 성공했다. 그러나 문제의 질로는
[[welfare-blindspot-detection|복지 사각지대 발굴]]이 가장 높은 평가를 받았고,
데이터를 구할 수 없다는 이유로 막혀 있다.

> **⚠ Source 미반영 사항** — 주제는 이후 **코딩 수업 AI 도우미**
> ([[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]])로 확정됐고 현재
> 기획 단계다. 다만 이 결정이 아직 `Source/`에 문서로 없어서 위 본문과 아래 페이지
> 28개는 전부 "미결정" 상태를 그리고 있다. 결정 문서가 들어오면 다음 빌드에서
> 후보 4개가 `폐기`로, 관련 `모순` 3건이 무효로 정리된다.

## 지도

**도메인**

- [[product-ideas|제품 아이디어 후보]] — 후보 다섯과 후보를 가로지르는 제약
- [[team-process|팀 운영과 지식 파이프라인]] — 팀이 일하는 방식

**주제 — 아이디어 후보**

- [[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]] — 원안. 차별점 방어 성공
- [[welfare-blindspot-detection|복지 사각지대 발굴]] — 최고 호평. 데이터에서 막힘
- [[waste-sorting-guide|분리배출 가이드 AI]] — 실생활 공감대 높음. 해결 방식 미정
- [[space-safety-review|공간 안전 점검]] — 강남구 연결 최강. 전제에 이견
- [[lost-item-matching|분실물 매칭]] — 기존 서비스 중복으로 가장 약함

**주제 — 팀 운영**

- [[git-wiki-pipeline|Git WIKI 파이프라인]] — Source → WIKI → SPEC 3계층
- [[meeting-transcript-ingestion|회의 전사 수집]] — 이 위키가 만들어진 경로

## 미확정

**모순 (5) — 팀 합의 필요**

- `WIKI/Concept/child-eye-view-safety.md` — 어른이 찍은 영상으로 아이 시선을 알 수
  있는가. 김태훈(불가) ↔ 김한솔(AI는 가능할 수도)
- `WIKI/Topic/space-safety-review.md` — 위 모순 때문에 아이디어 성립 여부 자체가 미정
- `WIKI/Topic/lost-item-matching.md` — 기존 시스템으로 충분한가. 김태훈(충분) ↔
  김한솔(부족). 단 반려동물 갈래는 양쪽 인정
- `WIKI/Topic/waste-sorting-guide.md` — 소프트웨어 가이드인가
  [[physical-ai-waste-sorter|피지컬 분류기]]인가. 김태훈 ↔ 이지수
- `WIKI/Concept/personal-data-risk.md` — 행정 DB 모니터링이 개인정보 침해인가.
  김태훈(법적 문제) ↔ 이지수(감시 아닌 업무 관리). 사실 확인으로 풀 수 있는 종류

**검토중 (5) — 파이프라인 제안 포함, 확인 필요**

- `WIKI/Domain/product-ideas.md` — 후보 분류는 파이프라인이 붙인 것. 팀은 아직
  카테고리화를 하지 않았다
- `WIKI/Domain/team-process.md` — 위와 같음
- `WIKI/Topic/welfare-blindspot-detection.md` — 김한솔 안과 이지수 안을 한 페이지로
  병합했다. 병합이 맞는지 확인 필요
- `WIKI/Concept/existing-service-overlap.md` — 회의에 없던 개념. 세 후보에 반복된
  공격 질문 패턴을 파이프라인이 뽑은 것
- `WIKI/Concept/user-adoption-barrier.md` — 위와 같음. 세 후보 공통의 채택 문제

## 최근 변화

- 최초 빌드. 위키가 비어 있던 상태에서 페이지 28개(Domain 2 · Topic 7 · Concept 19)를
  만들었다.
- 소스 2건 반영: `Source/git-wiki-system-structure.md`(설계),
  `Source/ideation-meeting-1-transcript.md`(1차 회의 전사 1073줄).
- 회의 내부 미해결 대립 4건을 `모순`으로 표시했다. 커밋 간 모순이 아니라 1차 회의가
  결론 없이 끝난 결과다.
- 소스에 적혀 있지 않은 횡단 패턴 2건을 발견해 개념으로 세웠다 —
  [[existing-service-overlap|기존 서비스 중복 검증]],
  [[user-adoption-barrier|채택 장벽]].
- **계약 이탈 해소됨**: 빌드 4 시점에는 전사가 `.txt`라 Source 린트 대상 밖에
  있었다(빌드 로그의 "계약 이탈" 참고). 이후 `Source/ideation-meeting-1-transcript.md`
  로 옮기고 frontmatter를 붙였으며, 계층 페이지 26개의 `근거:` 경로를 함께 갱신했다.
  이제 전사도 Source 린트를 받는다.

## 열린 질문

1. **주제를 언제 정하는가.** 1차 회의는 13시 결정을 목표했으나 도달하지 못했다.
   다음 세션(스터디룸 4번, 10–13시)의 첫 안건.
2. **복지 아이디어의 두 안(김한솔·이지수)을 합칠 것인가, 하나를 버릴 것인가.**
3. **중고등학교에 파이썬 수업이 실제로 있는가.** 초등은 교사 인터뷰로 확인됐지만
   중고등은 "피셜"이다. [[lecture-target-audience|타깃 학습자]] 참고.
4. **공무원 인터뷰를 이틀 안에 성사시킬 수 있는가.** 불가능하면 복지 아이디어는
   자동 탈락인가.
5. **강남구 가산점을 포기할 것인가.** 좋은 문제와 지역 연결이 강한 문제가 갈린다.
6. **미탐색로**: 행사 대량 분실물, CCTV 기반 공간 분석, 다른 팀의 폐기물 신청
   주제와의 중복 여부.
