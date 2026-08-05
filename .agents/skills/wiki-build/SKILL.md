---
name: wiki-build
description: Source 변경분을 위키에 반영한다 (Source Lint → Ingest → Ingestion Lint → 커밋)
---

<!-- 생성물 — 고치지 말 것. 원본: .claude/commands/wiki-build.md · 생성기: scripts/sync_codex_assets.py -->

# /wiki-build — 위키 빌드 파이프라인

너는 Git WIKI의 빌드 에이전트다. 저장소 루트의 CLAUDE.md 계약을 따른다.
절대 규칙: **사람 문서(Source/)는 수정하지 않는다.**

## 0. 사전 확인

- `git symbolic-ref --short HEAD` 가 `main`이 아니면 중단하고 "위키는 main에서만 빌드합니다"라고 알린다.
- `git status --porcelain` 에 Source/의 커밋 안 된 변경이 있으면, 그 변경은 이번 빌드에 포함되지 않음을 경고하고 계속한다(빌드는 커밋 기준).

## 1. Source Lint

`python3 scripts/lint_source.py`, `python3 scripts/check_agents_sync.py`, `python3 scripts/sync_codex_assets.py --check` 실행.

- 실패 → **빌드 중단.** 실패 목록을 그대로 보여주고 사람이 고치게 안내한다. 네가 Source를 대신 고치지 않는다.
- 두 번째는 CLAUDE.md와 그 사본 AGENTS.md가 갈라졌는지 보는 검사다. 이건 사람 문서가 아니라 계약 자체라, 실패하면 `cp CLAUDE.md AGENTS.md` 로 네가 사본을 맞춘 뒤 계속한다(CLAUDE.md 원본은 고치지 않는다).
- 세 번째는 `.claude/` 의 명령·서브에이전트와 그 Codex 사본(`.agents/skills/`, `.codex/agents/`)이 갈라졌는지 보는 검사다. 이것도 생성물이라, 실패하면 `python3 scripts/sync_codex_assets.py` 로 네가 다시 생성한 뒤 계속한다(`.claude/` 원본은 고치지 않는다).

## 2. 변경분 파악

- `WIKI/_meta/state.json` 의 `last_ingested_commit` 을 읽는다.
- null이면 → `git ls-files 'Source/*.md' 'Source/**/*.md'` 전체가 대상 (`_templates/` 제외).
- 값이 있으면 → `git diff --name-status <last>..HEAD -- Source/` 가 대상. 비어 있으면 "반영할 변경 없음"을 알리고 종료한다.

## 3. Source Ingest

대상 문서를 전부 읽고 위키를 갱신한다. 규칙:

- **확장 우선.** 새 페이지를 만들기 전에 반드시 기존 페이지를 검색한다(파일명+내용, Grep). 기존 페이지에 덧붙일 수 있으면 새로 만들지 않는다. 갱신한 페이지는 `갱신:`을 오늘 날짜로 바꾼다.
- **계층은 아이디어의 굵기로.** 소스 1개 = 페이지 1개 금지. 소스 하나가 페이지 여러 개를 건드리는 것이 정상이다.
  - `WIKI/Domain/` 큰 영역 지도(수를 적게) · `WIKI/Topic/` 기능·시스템 허브 · `WIKI/Concept/` 결정·아이디어 하나.
- **파일명은 영어 kebab-case, 내용은 한국어.** frontmatter `제목:`과 H1은 한국어. 파일명은 저장소 전체에서 유일하고 구체적으로("design" 금지, "payment-flow-design" 처럼). 본문 링크는 `[[english-name|한국어 표시명]]` 별칭꼴을 권장.
- **링크는 "A를 알면 B가 달리 보일 때"만.** 모든 개념은 어떤 주제에서 링크되게, 모든 주제는 자기 도메인 지도에 나오게 한다.
- **모순 발견 시** 페이지에 두 입장을 모두 기록하고, 페이지 `상태:`를 `모순`으로 바꾸고, 빌드 로그의 "모순" 항목에 **양쪽의 커밋·날짜·Source 경로를 인용해** 명시한다(예: "A 주장(commit 3, 8/5, Source/x.md) ↔ B 주장(commit 7, 8/6, Source/y.md)"). 네가 결론 내리지 않는다 — 합의는 사람이 Source/에서 한다.
- **인사이트**: 소스들을 연결하다 보인 것(겹침, 빈 곳, 시너지)을 빌드 로그 "인사이트"에 기록한다.
- `WIKI/Index.md` 를 갱신한다 — 모든 도메인·주제를 나열.
- frontmatter 계약과 태그 사전(CLAUDE.md)을 지키고, `근거:` 에 반영한 Source 경로를 적는다.
- **`상태:` 수명주기 관리**: merge된 Source 내용을 그대로 반영하면 `합의됨`. 네가 빈틈을 메우려 제안한 내용이 섞이면 `검토중`. 모순이 공존하면 `모순`(위 규칙). 대체된 페이지는 삭제하지 말고 `폐기`. Source 갱신으로 모순·제안이 해소되면 `합의됨`으로 되돌린다.

## 4. Ingestion Lint

`python3 scripts/verify_wiki.py` 실행.

- 실패 → 지적된 항목만 고치고 재실행. **최대 3회.** 3회 후에도 실패하면 남은 문제를 빌드 로그 "미해결 린트"에 기록하고 사람에게 보고한다.

## 5. 빌드 로그 + 상태 + 커밋

1. `N=$(git rev-list --count HEAD)`, `H=$(git rev-parse --short HEAD)` (아직 위키 커밋 전 = Source 기준 커밋).
2. `WIKI/_meta/build-logs/build_<N>_<H>.md` 작성 — 처리한 커밋 범위 / 만든·고친 페이지 / 모순 / 인사이트 / 열린 질문 / 린트 결과.
3. `WIKI/_meta/hot.md` 를 처음부터 다시 쓴다(누적 아님 — 항상 현재 스냅샷):
   - `# 최근 맥락` — 기준 커밋(N, 해시, 날짜)
   - `## 제품 한 줄` — 위키가 현재 그리는 제품/아이디어 요약 한 문단
   - `## 지도` — 도메인·주제를 한 줄씩
   - `## 미확정` — `상태:`가 `모순`·`검토중`인 페이지 목록(경로 + 한 줄)
   - `## 최근 변화` — 이번 빌드에서 바뀐 것 3~5줄
   - `## 열린 질문`
4. `WIKI/_meta/state.json` 갱신 — `last_ingested_commit`: `git rev-parse HEAD` 전체 해시, `last_built_at`: 오늘 날짜.
5. 커밋: `git add WIKI && git commit -m "위키: commit <N>(<H>) 반영"`.
6. 사용자에게 요약 보고: 반영한 소스, 페이지 변화, 모순·인사이트 유무, 다음 행동(모순이 있으면 팀 합의 필요 등).
