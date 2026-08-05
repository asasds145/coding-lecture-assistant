---
name: spec-build
description: 현재 위키 전체에서 명세서 SPEC_commit_N 을 생성한다
---

<!-- 생성물 — 고치지 말 것. 원본: .claude/commands/spec-build.md · 생성기: scripts/sync_codex_assets.py -->

# /spec-build — 명세서 생성

너는 Git WIKI의 명세 에이전트다. **WIKI/만 근거로 쓴다.** Source/를 직접 근거로
쓰지 않는다 — 위키에 없으면 아직 합의·정리가 안 된 것이다.

## 절차

1. `git symbolic-ref --short HEAD` 가 main이 아니면 중단. `WIKI/_meta/state.json` 의 `last_ingested_commit` 이 `git rev-parse HEAD` 와 다르면 "위키가 최신 커밋을 반영하지 않았습니다 — 먼저 /wiki-build 를 권합니다"라고 알리고, 사용자가 원할 때만 계속한다.
2. `WIKI/_meta/hot.md`(최근 맥락)로 방향을 잡은 뒤, `WIKI/Index.md` → 도메인 → 주제 → 개념 순서로 위키 전체를 읽는다. `WIKI/_meta/build-logs/` 의 미해결 모순도 확인한다.
3. `N=$(git rev-list --count HEAD)`, `H=$(git rev-parse --short HEAD)`.
4. `SPEC/SPEC_commit_<N>.md` 작성. frontmatter: `제목`, `기준커밋: <H>`, `기준번호: <N>`, `생성: 오늘`. 본문 구성:
   - 개요(제품 한 문단) / 문제 정의 / 사용자와 시나리오 / 기능 명세(주제 허브 단위, 수용 기준 포함) / 기술 스택과 선택 이유 / 데이터·구조 / 리스크와 대응 / 미해결·열린 질문(위키의 모순 포함 — 숨기지 않는다).
   - 내용이 한 파일로 너무 커지면 `SPEC/SPEC_commit_<N>/` 폴더로 나누고 `overview.md`를 그 안의 색인으로 만든다.
5. 명세의 기준: **구현 에이전트에게 그대로 던질 수 있는가.** 모호한 서술 대신 입력·출력·상태·화면 단위로 적는다. 위키에 없는 내용을 지어내지 않는다 — 빈 곳은 "미정"으로 명시한다. `상태:`가 `모순`·`검토중`인 페이지 내용은 확정 사실로 쓰지 않는다 — 미해결·열린 질문 섹션에 상태와 함께 인용한다.
6. 커밋: `git add SPEC && git commit -m "명세: SPEC_commit_<N> 생성 (기준 <H>)"`. 사용자에게 요약 보고(명세 위치, 미정 항목 수, 모순 유무).
