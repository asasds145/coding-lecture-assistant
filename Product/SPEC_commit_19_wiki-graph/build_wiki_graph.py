#!/usr/bin/env python3
"""위키 지식 그래프 빌드 — WIKI/ 를 자기완결형 HTML 1장으로 만든다.

명세: SPEC/SPEC_commit_19_wiki-graph.md

    python3 Product/SPEC_commit_19_wiki-graph/build_wiki_graph.py [옵션]

      --wiki PATH   위키 루트 (기본: 저장소 루트의 WIKI)
      --out PATH    출력 파일 (기본: 이 스크립트 옆의 wiki-graph.html)
      --strict      경고가 하나라도 있으면 종료 코드 1
      --stdout      파일 대신 표준 출력으로 HTML 을 낸다 (요약은 표준 오류로)

이 스크립트는 `scripts/verify_wiki.py` 의 역할을 대신하지 않는다 — 린트는
빌드를 실패시키고, 이 스크립트는 보고만 한다(§4.7). 그래서 경고가 있어도
종료 코드는 0이고, 그 기본값을 뒤집고 싶을 때만 --strict 를 준다.
"""
import argparse
import sys
from pathlib import Path

# 저장소 루트는 **스크립트 파일 위치**에서 계산한다. 현재 작업 디렉터리에
# 의존하면 어디서 실행하느냐에 따라 결과가 달라지는데, 이 도구는 "같은 커밋이면
# 같은 출력"이 존재 이유라 그럴 수 없다(§6.2).
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

from wikigraph import parse, render  # noqa: E402  (sys.path 조정 뒤에 와야 한다)
from wikigraph.parse import STATUS_ORDER, TIER_ORDER  # noqa: E402


def summarize(model, out_path, size_bytes, to_stderr):
    """§4.7 자체 점검 출력."""
    meta = model["meta"]
    nodes = model["nodes"]
    tiers = " · ".join(
        t + " " + str(sum(1 for n in nodes if n["tier"] == t)) for t in TIER_ORDER
    )
    statuses = " · ".join(
        s + " " + str(sum(1 for n in nodes if n["status"] == s)) for s in STATUS_ORDER
    )
    stream = sys.stderr if to_stderr else sys.stdout
    lines = [
        "위키 그래프 생성 — 기준 %s (%s)" % (meta["base_commit"], meta["base_number"]),
        "  노드 %d (%s)" % (len(nodes), tiers),
        "  상태 %s" % statuses,
        "  엣지 %d (활성 뷰 %d · 제외 %d)"
        % (meta["edge_count"], meta["active_edge_count"], meta["dropped_edge_count"]),
        "  위키 빌드 기준 %s" % meta["wiki_commit"],
    ]
    warnings = model["warnings"]
    if warnings:
        lines.append("  경고: %d건" % len(warnings))
        for w in warnings:
            lines.append("    - %s" % w)
    else:
        lines.append("  경고: 없음")
    if out_path is None:
        lines.append("  → 표준 출력 (%.1f KB)" % (size_bytes / 1024))
    else:
        try:
            shown = out_path.resolve().relative_to(ROOT).as_posix()
        except ValueError:
            shown = str(out_path)
        lines.append("  → %s (%.1f KB)" % (shown, size_bytes / 1024))
    print("\n".join(lines), file=stream)


def main(argv=None):
    ap = argparse.ArgumentParser(
        prog="build_wiki_graph.py", description="WIKI/ 를 HTML 지식 그래프 1장으로 만든다")
    ap.add_argument("--wiki", type=Path, default=ROOT / "WIKI", help="위키 루트")
    ap.add_argument("--out", type=Path, default=HERE / "wiki-graph.html", help="출력 파일")
    ap.add_argument("--strict", action="store_true", help="경고가 있으면 종료 코드 1")
    ap.add_argument("--stdout", action="store_true", help="파일 대신 표준 출력")
    args = ap.parse_args(argv)

    wiki_root = args.wiki.resolve()
    if not wiki_root.is_dir():
        print("위키 폴더를 찾을 수 없다: %s" % wiki_root, file=sys.stderr)
        return 2

    model = parse.parse_wiki(wiki_root)
    model["meta"].update(parse.collect_commit_meta(ROOT, wiki_root))

    html = render.render_html(model)

    # 요약에 쓸 활성 판 통계는 렌더러가 계산한 것과 같은 값이어야 하므로
    # 여기서 다시 세지 않고 레이아웃을 한 번 더 부른다(순수 함수라 안전하다).
    from wikigraph import layout
    active_nodes = [n for n in model["nodes"] if n["status"] != parse.ARCHIVED]
    active_graph = layout.build_graph(active_nodes, model["edges"])
    model["meta"]["active_edge_count"] = len(active_graph["paths"])
    model["meta"]["dropped_edge_count"] = active_graph["dropped"]

    data = html.encode("utf-8")
    if args.stdout:
        sys.stdout.write(html)
        summarize(model, None, len(data), to_stderr=True)
    else:
        out_path = args.out.resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        # newline="\n" 고정 — 플랫폼 기본 줄바꿈을 따르면 Windows 에서 같은
        # 위키가 다른 바이트를 낸다(결정성 §4.2).
        out_path.write_text(html, encoding="utf-8", newline="\n")
        summarize(model, out_path, len(data), to_stderr=False)

    if args.strict and model["warnings"]:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
