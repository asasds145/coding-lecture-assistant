#!/usr/bin/env python3
"""Source 린트 — 사람이 쓴 Source/ 문서가 계약(CLAUDE.md)을 지키는지 검사한다.

실패하면 빌드가 중단되고 '사람'이 고친다. 에이전트는 Source/를 수정하지 않는다.
검사: 영어 파일명 규칙, frontmatter 필수 키, 종류 어휘, 날짜 형식, 저장소 전체
basename 유일성, 비밀정보 패턴. 표준 라이브러리만 사용한다(팀원 머신에 의존성
설치를 요구하지 않기 위해).
"""
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REQUIRED = ["제목", "작성자", "종류", "날짜"]
KINDS = {"아이디어", "설계", "자료"}
DATE_PAT = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# 값이 실제로 할당된 꼴만 잡는다 — "password"라는 단어 언급까지 잡으면
# 린트가 시끄러워져서 진짜 문제가 무시되기 때문.
SECRET_PAT = re.compile(
    r"(?:(?:api[_-]?key|secret|password|token)\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{8,}"
    r"|BEGIN [A-Z ]*PRIVATE KEY"
    r"|sk-[A-Za-z0-9]{20,})",
    re.IGNORECASE,
)


def nfc(s):
    # macOS는 한글 파일명을 NFD(자소 분리)로 저장할 수 있다 — 비교 전 반드시 NFC로 통일.
    return unicodedata.normalize("NFC", s)


def parse_frontmatter(text):
    if not text.startswith("---"):
        return None
    end = text.find("\n---", 3)
    if end == -1:
        return None
    fm = {}
    for line in text[3:end].splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("-"):
            continue
        if ":" in line:
            key, value = line.split(":", 1)
            fm[nfc(key.strip())] = value.strip()
    return fm


def repo_markdown_files():
    # 설치·빌드 산출물의 README/LICENSE는 저장소 문서 계약의 대상이 아니다.
    # workspace 패키지가 생기면 중첩 node_modules도 생길 수 있으므로 parts로 거른다.
    # .claude/.agents/.codex 는 에이전트 도구 설정이다 — 이름이 도구 규격으로
    # 고정돼 있어(SKILL.md 등) basename 유일성 계약을 적용할 수 없다.
    skip = {".git", ".claude", ".agents", ".codex", ".obsidian", "node_modules", "dist", "coverage"}
    return [p for p in ROOT.rglob("*.md") if not (skip & set(p.parts))]


def main():
    errors = []

    # 0) 파일·폴더 이름은 영어(ASCII)만 — 한글 이름은 NFC/NFD 정규화와 git의
    #    quotepath 이스케이프 때문에 환경 간에 조용히 깨진다 (계약: 명명·인코딩)
    for p in sorted((ROOT / "Source").rglob("*")):
        rel = p.relative_to(ROOT)
        if not str(rel).isascii():
            errors.append(f"{rel}: 파일·폴더 이름은 영어만 — 본문은 한국어, 이름은 영어가 규칙")

    # 1) basename 유일성 — Obsidian은 [[이름]]을 basename만으로 해석하므로
    #    이름이 겹치면 링크 절반이 엉뚱한 곳을 가리킨다(깨진 링크 검사로는 안 잡힘).
    seen = {}
    for p in repo_markdown_files():
        base = nfc(p.stem)
        rel = p.relative_to(ROOT)
        if base in seen:
            errors.append(f"파일명 중복: '{base}' — {seen[base]} ↔ {rel}")
        else:
            seen[base] = rel

    # 2) Source 문서 검사 (_templates 제외)
    src_files = [
        p for p in (ROOT / "Source").rglob("*.md")
        if "_templates" not in p.parts
    ]
    for p in src_files:
        rel = p.relative_to(ROOT)
        text = p.read_text(encoding="utf-8")
        fm = parse_frontmatter(text)
        if fm is None:
            errors.append(f"{rel}: 문서 맨 위 frontmatter(--- 블록)가 없음")
            continue
        for key in REQUIRED:
            if not fm.get(key):
                errors.append(f"{rel}: frontmatter '{key}:' 누락 또는 비어 있음")
        kind = nfc(fm.get("종류", ""))
        if kind and kind not in KINDS:
            errors.append(f"{rel}: 종류 '{kind}' — 허용값은 {sorted(KINDS)}")
        date = fm.get("날짜", "")
        if date and not DATE_PAT.match(date):
            errors.append(f"{rel}: 날짜 '{date}' — YYYY-MM-DD 형식이어야 함")
        m = SECRET_PAT.search(text)
        if m:
            errors.append(f"{rel}: 비밀정보로 보이는 패턴 — 커밋 금지 ('{m.group(0)[:24]}…')")

    if errors:
        print("== Source Lint 실패 ==")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print(f"Source Lint 통과 — 문서 {len(src_files)}개 검사")


if __name__ == "__main__":
    main()
