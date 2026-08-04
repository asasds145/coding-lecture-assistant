#!/bin/sh
# main 브랜치에서 위키에 반영 안 된 Source/ 변경이 있으면:
#   기본     → 빌드가 필요하다고 안내만 한다 (git 작업을 막지 않는다)
#   wiki.auto=true → claude headless로 /wiki-build 를 실행한다 (옵트인)
# 어떤 경우에도 exit 0 — 훅 실패가 merge/commit을 막으면 안 된다.
cd "$(git rev-parse --show-toplevel)" || exit 0
branch=$(git symbolic-ref --short HEAD 2>/dev/null) || exit 0
[ "$branch" = "main" ] || exit 0

# 마지막으로 위키에 반영한 커밋 이후 Source/ 변경이 있는지 확인.
# state.json이 없거나 null이면 "한 번도 빌드 안 함"으로 취급한다.
last=$(python3 -c "import json;v=json.load(open('WIKI/_meta/state.json'))['last_ingested_commit'];print(v or '')" 2>/dev/null)
# -c core.quotepath=false: 한글 경로가 "\354..." 로 이스케이프되면 grep이 조용히
# 실패한다. setup.sh가 전역 설정을 해주지만, 훅은 설정 없이도 동작해야 한다.
if [ -n "$last" ] && git cat-file -e "$last" 2>/dev/null; then
    git -c core.quotepath=false diff --name-only "$last"..HEAD -- Source/ | grep -q . || exit 0
else
    git -c core.quotepath=false ls-files Source/ | grep -q '\.md$' || exit 0
fi

echo "[git-wiki] main의 Source/ 변경이 위키에 아직 반영되지 않았습니다."
if [ "$(git config --get wiki.auto)" = "true" ] && command -v claude >/dev/null 2>&1; then
    echo "[git-wiki] wiki.auto=true → /wiki-build 를 headless로 실행합니다…"
    claude -p "/wiki-build" \
        --permission-mode acceptEdits \
        --allowedTools "Read,Write,Edit,Grep,Glob,Bash(python3:*),Bash(git:*)" \
        || echo "[git-wiki] 자동 빌드 실패 — claude에서 /wiki-build 를 수동 실행하세요"
else
    echo "[git-wiki] 이 폴더에서 claude 실행 후 /wiki-build 를 입력하세요. (자동화: git config wiki.auto true)"
fi
exit 0
