#!/bin/sh
# 팀원 최초 1회 실행 — 한글 파일명 정규화와 git 훅 경로를 맞춘다.
set -e
cd "$(git rev-parse --show-toplevel)"

# macOS는 한글 파일명을 자소 분리(NFD)로 저장한다. 이대로 커밋하면 다른 환경에서
# 같은 이름이 다른 바이트가 되어 링크·diff가 깨진다 → git이 NFC로 통일하게 한다.
git config core.precomposeunicode true

# git이 한글 경로를 "\354\204\244..." 식으로 이스케이프해 보여주는 것을 끈다.
# 이걸 안 끄면 사람 눈에도 안 읽히고, 경로를 grep하는 스크립트도 조용히 깨진다.
git config core.quotepath false

# 훅을 저장소 안(scripts/hooks)에서 읽게 한다. .git/hooks는 버전 관리가 안 되어
# 팀원마다 복사해야 하지만, hooksPath 방식은 클론+이 스크립트 한 번이면 끝.
git config core.hooksPath scripts/hooks
chmod +x scripts/hooks/* scripts/setup.sh 2>/dev/null || true

echo "[git-wiki] 설정 완료."
echo "[git-wiki] 위키 자동 빌드를 켜려면: git config wiki.auto true  (claude CLI 필요)"
echo "[git-wiki] 기본은 수동 빌드: 이 폴더에서 claude 실행 후 /wiki-build"
