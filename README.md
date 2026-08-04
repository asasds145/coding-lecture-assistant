# Git WIKI

사람은 Markdown만 쓴다. 나머지는 파이프라인이 한다.

- **Source/** — 우리가 쓰는 곳. 아이디어·설계·자료를 Markdown으로 쓴다.
- **WIKI/** — 에이전트가 Source를 연결해 만든 위키. Obsidian 그래프로 본다.
- **SPEC/** — 위키에서 뽑은 명세서. MVP는 이 명세서를 에이전트에게 던져 구현한다.

핵심 모델: **제품은 커밋의 함수다.** main의 커밋 N을 넣으면 위키_N → 명세_N이
결정된다. Markdown이 단일 진실 공급원이고, 코드는 산출물이다.

## 시작하기 (3분)

1. 클론 후 초기 설정 — 딱 한 번:

   ```sh
   git clone <repo-url>
   cd git-wiki
   sh scripts/setup.sh
   ```

2. Obsidian → "폴더를 보관함으로 열기" → 이 폴더 선택.
3. `Source/_templates/`의 템플릿을 복사해 `Source/`에 새 문서를 만들고 쓰기 시작.

## 흐름

1. 개인 브랜치에서 `Source/`에 문서 작성 → 커밋 → merge로 main 합의.
2. main에서 `/wiki-build` 실행 → 위키 갱신 + 빌드 로그.
3. 필요할 때 `/spec-build` → `SPEC/SPEC_commit_N.md` 생성.

### 위키 빌드 실행법

- **수동(기본)**: 이 폴더에서 `claude` 실행 → `/wiki-build` 입력.
- **자동(선택)**: `git config wiki.auto true` 해두면 main에서 merge/commit 후
  git 훅이 headless로 빌드한다. claude CLI가 없는 머신에서는 훅이 안내만 하고
  조용히 넘어간다 — 문서만 쓰는 팀원에게는 아무 도구도 필요 없다.

## 규칙 요약 (자세한 것은 CLAUDE.md)

- 사람은 `Source/`만 쓴다. `WIKI/`와 `SPEC/`은 파이프라인만 쓴다.
- main = 합의된 것. 개인 아이디어는 개인 브랜치.
- Source 문서 맨 위 frontmatter(제목/작성자/종류/날짜)를 채운다 — 린트가 검사한다.
- 위키에 궁금한 게 있으면 `/wiki-ask 질문` — 위키에 적힌 것만 근거로 답한다.
- `AGENTS.md`는 `CLAUDE.md`의 사본이다(Codex 등 다른 에이전트가 읽는 이름).
  규칙은 `CLAUDE.md`에서만 고치고 `cp CLAUDE.md AGENTS.md` 로 사본을 맞춘다 — 린트가 검사한다.
