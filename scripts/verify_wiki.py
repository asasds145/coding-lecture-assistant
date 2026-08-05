#!/usr/bin/env python3
"""Ingestion 린트 — 파이프라인이 만든 WIKI/가 계약(CLAUDE.md)을 지키는지 검사한다.

실패하면 에이전트가 자기 출력을 고친다(최대 3회). 규칙의 최종 판정자는 문서가
아니라 이 스크립트다("문서는 안내하고, 스크립트가 강제한다").
검사: 영어 파일명 규칙, frontmatter 계약(계층↔폴더 일치, 태그 사전, 날짜, 근거
경로), 깨진 위키링크, basename 중복, 고아 페이지, 색인 완결성. 표준 라이브러리만 사용.
"""
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WIKI = ROOT / "WIKI"
TIERS = {"Domain", "Topic", "Concept"}
# 태그 사전 — CLAUDE.md의 목록과 같은 커밋에서만 함께 수정한다.
TAG_VOCAB = {"아이디어", "기능", "기술스택", "데이터", "사용자", "리스크", "강남구", "AI에이전트", "운영"}
# 페이지 수명주기 — 합의됨(merge 내용 그대로) / 검토중(에이전트 제안 섞임) /
# 모순(상충 입장 공존) / 폐기(대체됐지만 이력용으로 보존)
STATUS_VOCAB = {"합의됨", "검토중", "모순", "폐기"}
REQUIRED = ["제목", "계층", "상태", "태그", "근거", "생성", "갱신"]
DATE_PAT = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ASSET_EXT = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".pdf", ".webp"}

FENCE = re.compile(r"```.*?```", re.DOTALL)
INLINE_CODE = re.compile(r"`[^`\n]*`")
WIKILINK = re.compile(r"\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]")


def nfc(s):
    return unicodedata.normalize("NFC", s)


def links_in(text):
    # 코드 펜스와 인라인 코드를 먼저 제거한다 — 코드 속 리터럴 [[ 가 가짜 링크로
    # 잡히면 린트가 시끄러워지고, 시끄러운 린트는 진짜 문제를 무시하게 만든다.
    clean = INLINE_CODE.sub("", FENCE.sub("", text))
    return [nfc(t.strip()) for t in WIKILINK.findall(clean)]


def split_frontmatter(text):
    if not text.startswith("---"):
        return None, text
    end = text.find("\n---", 3)
    if end == -1:
        return None, text
    return text[3:end], text[end + 4:]


def fm_scalar(fm_text, key):
    m = re.search(rf"^{re.escape(key)}\s*:\s*(.*)$", fm_text, re.MULTILINE)
    return m.group(1).strip() if m else None


def fm_list(fm_text, key):
    """'키: [a, b]' 인라인 꼴과 '키:' 아래 '- 항목' 블록 꼴을 모두 받는다.
    쉼표로만 나누므로 경로에 공백이 있어도 안전하다."""
    m = re.search(rf"^{re.escape(key)}\s*:\s*(.*)$", fm_text, re.MULTILINE)
    if m is None:
        return None
    value = m.group(1).strip()
    if value.startswith("["):
        inner = value.strip("[]").strip()
        if not inner:
            return []
        return [nfc(v.strip().strip("'\"")) for v in inner.split(",") if v.strip()]
    if value:
        return [nfc(value.strip("'\""))]
    items = []
    for line in fm_text[m.end():].splitlines():
        s = line.strip()
        if s.startswith("- "):
            items.append(nfc(s[2:].strip().strip("'\"")))
        elif s and not s.startswith("#"):
            break
    return items


def main():
    errors = []
    # 외부 의존성과 빌드 산출물의 Markdown은 위키 링크/basename 계약 대상이 아니다.
    # .claude/.agents/.codex 는 에이전트 도구 설정이다 — 이름이 도구 규격으로
    # 고정돼 있어(SKILL.md 등) basename 유일성 계약을 적용할 수 없다.
    skip = {".git", ".claude", ".agents", ".codex", ".obsidian", "node_modules", "dist", "coverage"}
    all_md = [p for p in ROOT.rglob("*.md") if not (skip & set(p.parts))]

    # 파일·폴더 이름은 영어(ASCII)만 — 파이프라인 출력도 예외가 아니다
    for base_dir in (WIKI, ROOT / "SPEC"):
        for p in sorted(base_dir.rglob("*")):
            rel = p.relative_to(ROOT)
            if not str(rel).isascii():
                errors.append(f"{rel}: 파일·폴더 이름은 영어만 — 본문은 한국어, 이름은 영어가 규칙")

    # basename 전수 조사 — 중복 검출 + 링크 해석 대상
    basenames = {}
    for p in all_md:
        base = nfc(p.stem)
        rel = p.relative_to(ROOT)
        if base in basenames:
            errors.append(f"파일명 중복: '{base}' — {basenames[base]} ↔ {rel}")
        else:
            basenames[base] = rel

    # 이미지 등 에셋도 링크 대상이 될 수 있다: [[그림.png]] 꼴
    assets = [
        p for p in ROOT.rglob("*")
        if p.suffix.lower() in ASSET_EXT and not (skip & set(p.parts))
    ]
    link_targets = set(basenames)
    for p in assets:
        link_targets.add(nfc(p.name))
        link_targets.add(nfc(p.stem))

    tier_pages = [
        p for p in WIKI.rglob("*.md")
        if set(p.parts) & TIERS
    ]

    # frontmatter 계약
    for p in tier_pages:
        rel = p.relative_to(ROOT)
        folder = p.parent.name
        fm_text, _ = split_frontmatter(p.read_text(encoding="utf-8"))
        if fm_text is None:
            errors.append(f"{rel}: frontmatter 없음")
            continue
        for key in REQUIRED:
            if re.search(rf"^{re.escape(key)}\s*:", fm_text, re.MULTILINE) is None:
                errors.append(f"{rel}: frontmatter '{key}:' 누락")
        tier = nfc(fm_scalar(fm_text, "계층") or "")
        if tier and tier != folder:
            errors.append(f"{rel}: 계층 '{tier}' ≠ 폴더 '{folder}'")
        status = nfc(fm_scalar(fm_text, "상태") or "")
        if status and status not in STATUS_VOCAB:
            errors.append(f"{rel}: 상태 '{status}' — 허용값은 {sorted(STATUS_VOCAB)}")
        for t in fm_list(fm_text, "태그") or []:
            if t not in TAG_VOCAB:
                errors.append(
                    f"{rel}: 태그 '{t}' 는 사전에 없음 — CLAUDE.md 목록과 "
                    f"TAG_VOCAB을 같은 커밋에서 고칠 것"
                )
        for key in ("생성", "갱신"):
            v = fm_scalar(fm_text, key)
            if v and not DATE_PAT.match(v):
                errors.append(f"{rel}: {key} '{v}' — YYYY-MM-DD 형식이어야 함")
        for src in fm_list(fm_text, "근거") or []:
            if src and not (ROOT / src).exists():
                errors.append(f"{rel}: 근거 경로가 존재하지 않음 — {src}")

    # 링크 검사 + 인바운드 집계 (색인과 계층 페이지에서 나가는 링크만 인바운드로 친다 —
    # build-logs에서만 언급된 페이지는 위키에 통합된 것이 아니다)
    inbound = {nfc(p.stem): 0 for p in tier_pages}
    index_path = WIKI / "Index.md"
    link_sources = list(tier_pages)
    if index_path.exists():
        link_sources.append(index_path)
    for p in link_sources:
        rel = p.relative_to(ROOT)
        _, body = split_frontmatter(p.read_text(encoding="utf-8"))
        for target in links_in(body):
            if target not in link_targets:
                errors.append(f"{rel}: 깨진 링크 [[{target}]]")
            if target in inbound and nfc(p.stem) != target:
                inbound[target] += 1

    # 고아 페이지
    for p in tier_pages:
        if inbound.get(nfc(p.stem), 0) == 0:
            errors.append(
                f"{p.relative_to(ROOT)}: 고아 페이지(들어오는 링크 0) — "
                f"잘못된 계층에 만들어졌다는 가장 싼 신호"
            )

    # 색인 완결성 — 모든 도메인·주제는 색인에 나열된다
    if index_path.exists():
        index_links = set(links_in(index_path.read_text(encoding="utf-8")))
        for p in tier_pages:
            if p.parent.name in {"Domain", "Topic"} and nfc(p.stem) not in index_links:
                errors.append(f"WIKI/Index.md: [[{nfc(p.stem)}]] 누락 — 모든 도메인·주제는 색인에 나열")
    else:
        errors.append("WIKI/Index.md 가 없음 — 위키의 진입점이 사라짐")

    # hot.md — 빌드마다 새로 쓰는 최근 맥락 캐시. 페이지가 생긴 뒤에는 반드시 존재.
    # 링크 깨짐만 검사하고 인바운드로는 세지 않는다 — hot.md에 언급됐다고
    # 위키에 통합된 것은 아니기 때문(고아 검사를 통과시키면 안 됨).
    hot_path = WIKI / "_meta" / "hot.md"
    if tier_pages and not hot_path.exists():
        errors.append("WIKI/_meta/hot.md 가 없음 — 빌드가 최근 맥락 캐시를 갱신해야 함")
    if hot_path.exists():
        for target in links_in(hot_path.read_text(encoding="utf-8")):
            if target not in link_targets:
                errors.append(f"WIKI/_meta/hot.md: 깨진 링크 [[{target}]]")

    if errors:
        print("== Ingestion Lint 실패 ==")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print(f"Ingestion Lint 통과 — 위키 페이지 {len(tier_pages)}개 검사")


if __name__ == "__main__":
    main()
