"""§4.1 파서 — WIKI/ 의 계층 페이지를 노드·엣지 모델로 바꾼다.

=============================================================================
이식 고지 (명세 §5.1 · 리스크 #1) — 반드시 읽을 것
=============================================================================
아래 상수 TIERS / TAG_VOCAB / STATUS_VOCAB 와 함수 nfc / links_in /
split_frontmatter / fm_scalar / fm_list, 그리고 정규식 FENCE / INLINE_CODE /
WIKILINK 는 `scripts/verify_wiki.py` 에서 **그대로 옮겨 심은 것**이다
(동작을 바꾸지 않았다).

왜 import 하지 않고 복사했는가: `scripts/` 는 파이썬 패키지가 아니고,
`Product/` 산출물이 `scripts/` 를 sys.path 조작으로 끌어다 쓰면 산출물이
빌드 도구의 내부 구조에 묶인다. 대신 **복사본이 갈라질 위험**을 진다.

왜 굳이 같은 파서를 써야 하는가: 파서가 둘이 되면 "린트는 통과하는데 그래프는
다르게 읽는" 상황이 조용히 생긴다. 계약(CLAUDE.md)이 바뀌면 `verify_wiki.py`
와 이 파일을 **같은 커밋에서** 고친다.
=============================================================================
"""
import json
import re
import subprocess
import unicodedata

# --- 여기부터 scripts/verify_wiki.py 에서 이식한 부분 -------------------------
TIERS = {"Domain", "Topic", "Concept"}
# 태그 사전 — CLAUDE.md 의 목록과 같은 커밋에서만 함께 수정한다.
TAG_VOCAB = {"아이디어", "기능", "기술스택", "데이터", "사용자", "리스크", "강남구", "AI에이전트", "운영"}
# 페이지 수명주기 — 합의됨(merge 내용 그대로) / 검토중(에이전트 제안 섞임) /
# 모순(상충 입장 공존) / 폐기(대체됐지만 이력용으로 보존)
STATUS_VOCAB = {"합의됨", "검토중", "모순", "폐기"}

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
# --- 이식 끝 -----------------------------------------------------------------


# 태그 사전의 **표시 순서**. verify_wiki.py 는 집합(set)이라 순서가 없지만,
# 뷰 3(태그 행렬)과 필터 라디오 id(f-tag-1..9)는 순서가 고정돼야 결정적이다.
# 순서는 CLAUDE.md 의 태그 사전 나열 순서를 그대로 따른다.
TAG_ORDER = ["아이디어", "기능", "기술스택", "데이터", "사용자", "리스크", "강남구", "AI에이전트", "운영"]
# 상태의 표시 순서 (§4.3 뷰 2: 합의됨 → 검토중 → 모순 → 폐기)
STATUS_ORDER = ["합의됨", "검토중", "모순", "폐기"]
# 밴드 순서 (§4.2: 위에서 아래로)
TIER_ORDER = ["Domain", "Topic", "Concept"]
ARCHIVED = "폐기"

# 리스크 #4 — 이 수를 넘으면 밴드 레이아웃이 읽기 어려워진다. 지금 군집화를
# 미리 만들지 않고 경고만 낸다.
NODE_WARN_LIMIT = 60
EXCERPT_LIMIT = 160

_HEADING = re.compile(r"^#{1,6}\s")
_QUOTE = re.compile(r"^>+\s*")
_BULLET = re.compile(r"^([-*+]|\d+\.)\s+")
_WS = re.compile(r"\s+")
_LINK_ALIAS = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?\|([^\]]+)\]\]")
_LINK_PLAIN = re.compile(r"\[\[([^\]|#]+)(?:#[^\]]*)?\]\]")
_MD_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
_EMPHASIS = re.compile(r"(\*\*|__|\*|_)")


def first_paragraph(body, limit=EXCERPT_LIMIT):
    """본문 첫 문단을 한 줄로 발췌한다 (§4.3 뷰 2).

    H1 제목과 빈 줄을 건너뛰고 첫 텍스트 블록만 모은다. 인라인 코드는
    links_in 과 달리 **내용을 남기고 백틱만 벗긴다** — 링크 판정이 아니라
    사람이 읽을 발췌라서 `a5b60b8` 같은 값이 사라지면 뜻이 무너진다.
    """
    text = FENCE.sub("", body)
    buf = []
    for raw in text.splitlines():
        s = raw.strip()
        if not s:
            if buf:
                break
            continue
        if _HEADING.match(s) or s.startswith("---"):
            if buf:
                break
            continue
        s = _QUOTE.sub("", s)
        s = _BULLET.sub("", s)
        if s:
            buf.append(s)
    if not buf:
        return ""
    joined = " ".join(buf)
    joined = joined.replace("`", "")
    joined = _LINK_ALIAS.sub(r"\2", joined)
    joined = _LINK_PLAIN.sub(r"\1", joined)
    joined = _MD_LINK.sub(r"\1", joined)
    joined = _EMPHASIS.sub("", joined)
    joined = _WS.sub(" ", joined).strip()
    if len(joined) > limit:
        joined = joined[:limit].rstrip() + "…"
    return joined


def _tier_pages(wiki_root):
    """WIKI/Domain|Topic|Concept/**.md 만 노드 후보다.

    verify_wiki.py 의 `set(p.parts) & TIERS` 와 같은 판정이지만 **위키 루트
    기준 상대 경로**로 본다. 절대 경로에 우연히 'Topic' 같은 상위 폴더가
    있어도 오탐이 안 나게 하려는 것이고, 실제 WIKI/ 에서는 결과가 같다.
    """
    pages = [
        p for p in wiki_root.rglob("*.md")
        if set(p.relative_to(wiki_root).parts[:-1]) & TIERS
    ]
    # 정렬은 항상 id(=basename) 오름차순 ASCII — dict 순회 순서에 의존하지 않는다(§4.2).
    return sorted(pages, key=lambda p: nfc(p.stem))


def parse_wiki(wiki_root):
    """WIKI/ 를 §6.3 의 중간 표현(JSON 호환 dict)으로 바꾼다.

    meta 의 커밋 정보는 여기서 채우지 않는다 — 파서의 입력은 계층 페이지뿐이고
    (§4.1), 커밋·빌드 기준은 collect_commit_meta() 가 따로 모은다.
    """
    warnings = []
    nodes = []
    for path in _tier_pages(wiki_root):
        rel = path.relative_to(wiki_root)
        text = path.read_text(encoding="utf-8")
        fm_text, body = split_frontmatter(text)
        if fm_text is None:
            # 린트가 이미 막지만 스크립트가 죽지는 않아야 한다(§4.1).
            warnings.append("frontmatter 없음 — WIKI/%s" % rel.as_posix())
            continue
        node_id = nfc(path.stem)
        out = []
        for target in links_in(body):
            # 중복 제거 · 자기 자신 제외 · 등장 순서 유지 (§4.1)
            if target != node_id and target not in out:
                out.append(target)
        tags = [nfc(t) for t in (fm_list(fm_text, "태그") or [])]
        for t in tags:
            if t not in TAG_VOCAB:
                # 리스크 #6 — 사전에 없는 태그. 뷰 3 은 그래도 그린다(합집합).
                warnings.append("태그 사전에 없는 태그 '%s' — %s" % (t, node_id))
        nodes.append({
            "id": node_id,
            "tier": nfc(fm_scalar(fm_text, "계층") or ""),
            "title": nfc(fm_scalar(fm_text, "제목") or node_id),
            "status": nfc(fm_scalar(fm_text, "상태") or ""),
            "tags": tags,
            "sources": [nfc(s) for s in (fm_list(fm_text, "근거") or [])],
            "created": nfc(fm_scalar(fm_text, "생성") or ""),
            "updated": nfc(fm_scalar(fm_text, "갱신") or ""),
            "out": out,
            "in": [],
            "excerpt": first_paragraph(body),
            "path": "WIKI/" + rel.as_posix(),
        })

    by_id = {n["id"]: n for n in nodes}
    edges = []
    broken = []
    for n in nodes:  # nodes 는 이미 id 오름차순
        for target in n["out"]:
            if target in by_id:
                edges.append({"from": n["id"], "to": target})
            else:
                broken.append({"from": n["id"], "to": target})
    edges.sort(key=lambda e: (e["from"], e["to"]))
    for e in edges:
        by_id[e["to"]]["in"].append(e["from"])

    for b in broken:
        warnings.append("깨진 링크 [[%s]] — %s" % (b["to"], b["from"]))
    for n in nodes:
        if not n["in"]:
            warnings.append("인바운드 0 (고아 페이지) — %s" % n["id"])

    # 색인 완결성 — WIKI/Index.md 는 노드가 아니라 **검증 참조**로만 읽는다(§4.1).
    index_path = wiki_root / "Index.md"
    if index_path.exists():
        index_links = set(links_in(index_path.read_text(encoding="utf-8")))
        for n in nodes:
            if n["tier"] in {"Domain", "Topic"} and n["id"] not in index_links:
                warnings.append("WIKI/Index.md 에 없음 — %s" % n["id"])
    else:
        warnings.append("WIKI/Index.md 가 없음 — 색인 검증을 건너뛴다")

    if len(nodes) > NODE_WARN_LIMIT:
        warnings.append(
            "노드 %d개 — %d개를 넘으면 밴드 레이아웃이 읽기 어려워진다(리스크 #4)"
            % (len(nodes), NODE_WARN_LIMIT)
        )

    return {
        "meta": {
            "generated_from": "WIKI",
            "node_count": len(nodes),
            "edge_count": len(edges),
            "broken_count": len(broken),
        },
        "nodes": nodes,
        "edges": edges,
        "broken": broken,
        "warnings": warnings,
    }


# --- §6.3 메타 취득 ----------------------------------------------------------
UNKNOWN = "미상"


def _git(root, args):
    """git 을 부르되 어떤 실패도 삼킨다.

    결과 파일을 못 만드는 것보다 '미상'이 낫다(§6.3). git 이 없거나, 저장소
    밖이거나, 얕은 클론이라 rev-list 가 실패하는 경우가 전부 여기로 들어온다.
    """
    try:
        out = subprocess.run(
            ["git"] + args, cwd=str(root), capture_output=True, text=True, timeout=10,
        )
    except Exception:
        return None
    if out.returncode != 0:
        return None
    value = out.stdout.strip()
    return value or None


def collect_commit_meta(root, wiki_root):
    """'어느 시점의 위키를 그린 그림인가'를 파일만 보고 알 수 있게 한다(§4.5).

    두 개의 기준을 함께 싣는다 — 이 둘은 다를 수 있고, 다르다는 사실 자체가
    정보다(§9.3: 위키는 커밋 16 기준인데 HEAD 는 그보다 앞서 있었다).
      - base_commit / base_number: 스크립트를 돌린 HEAD
      - wiki_commit: WIKI/_meta/state.json 의 last_ingested_commit (위키 빌드 기준)
    """
    commit = _git(root, ["rev-parse", "--short", "HEAD"]) or UNKNOWN
    count = _git(root, ["rev-list", "--count", "HEAD"])
    try:
        number = int(count)
    except (TypeError, ValueError):
        number = UNKNOWN

    wiki_commit = UNKNOWN
    state_path = wiki_root / "_meta" / "state.json"
    try:
        state = json.loads(state_path.read_text(encoding="utf-8"))
        raw = state.get("last_ingested_commit") or ""
        if raw:
            wiki_commit = raw[:7]
    except Exception:
        wiki_commit = UNKNOWN

    return {"base_commit": commit, "base_number": number, "wiki_commit": wiki_commit}
