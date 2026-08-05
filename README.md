# Git WIKI

사람은 Markdown만 쓴다. 나머지는 파이프라인이 한다.

## SPEC 17 제품 실행

`SPEC/SPEC_commit_17.md`에서 생성한 MVP는 `Product/SPEC_commit_17/` 안에 있고
세 프로세스로 나뉜다.

- `Product/SPEC_commit_17/server/`: 수업 이벤트, 순서 복구, SQLite, Deepgram을 맡는 별도 수업 서버
- `Product/SPEC_commit_17/extension/`: 코드·파일 트리·Python 실행·마이크를 보내는 VS Code 확장
- `Product/SPEC_commit_17/web/`: 설치와 로그인이 필요 없는 학생용 읽기 전용 웹 화면

Node.js 22.5 이상과 Python 3가 필요하다. `Product/SPEC_commit_17/` 폴더에서
의존성을 설치하고 수업 서버를 시작한다.

```sh
cd Product/SPEC_commit_17
npm install
DEEPGRAM_API_KEY="발급받은-키" npm start
```

Deepgram 키가 없어도 코드 방송과 학생 웹은 동작하고 음성 전사만 비활성화된다.
필요하면 `HOST`, `PORT`, `LECTURE_DB_PATH`, `CLASSROOM_ACCESS_CODE`로 서버 바인딩,
DB 위치, 가벼운 접속 코드를 설정한다. 접속 코드는 인증 수단이 아니며 신뢰할 수
없는 네트워크에서는 HTTPS/WSS와 별도 접근 제어가 필요하다.
VS Code에서 `Product/SPEC_commit_17/extension/`을 확장 개발 호스트로 실행한 뒤
`Coding Lecture: Start Class`를 선택한다. 기본 서버는
`ws://127.0.0.1:3000`, 기본 세션 ID는 `classroom`이다. 이어서
`Copy Student URL`로 학생에게 접속 주소를 전달한다.

전체 자동 검증은 `Product/SPEC_commit_17/`에서 다음 명령으로 실행한다.

```sh
npm run check
```

실제 Deepgram·LLM 자격증명, 학교 네트워크, 서로 다른 기기 30대가 필요한 검증은
자동 테스트와 별개의 배포 전 실측 항목이다.

- **Source/** — 우리가 쓰는 곳. 아이디어·설계·자료를 Markdown으로 쓴다.
- **WIKI/** — 에이전트가 Source를 연결해 만든 위키. Obsidian 그래프로 본다.
- **SPEC/** — 위키에서 뽑은 명세서. MVP는 이 명세서를 에이전트에게 던져 구현한다.
- **Product/** — 명세를 구현 에이전트(Codex 등)가 구현한 산출물. 어떤 명세를
  따랐는지 폴더 이름이 말한다 — 명세 하나당 `Product/SPEC_commit_N/` 하나.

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
