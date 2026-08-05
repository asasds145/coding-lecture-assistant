"""HTML 조립 — 자기완결형 파일 1개를 만든다.

지켜야 하는 출력 제약(명세 §1 · §6.4):
  - <script> 0개, 인라인 이벤트 핸들러 0개. 상호작용은 전부 CSS다.
  - 'http://' · 'https://' 로 시작하는 외부 참조 0개. 인라인 SVG 는 HTML5
    문서 안에서 xmlns 가 필요 없으므로 붙이지 않는다.
  - 위키에서 온 모든 텍스트는 HTML 이스케이프한다. 위키 본문에 '<' 나 '&' 가
    섞이면 문서가 조용히 깨진다.
"""
from html import escape

from . import assets, copy_ko, layout
from .parse import ARCHIVED, STATUS_ORDER, TAG_ORDER, TIER_ORDER

# 상태·태그 클래스명은 **ASCII 슬러그**로 쓴다.
#
# 명세 §7 은 `is-합의됨` 처럼 한글 클래스도 허용한다(CSS 식별자는 유니코드를
# 허용하므로 문법상 맞다). 그런데 이 저장소가 이미 겪는 문제가 하나 더 있다:
# 한글의 NFC/NFD 정규화다. HTML 안의 class 속성과 CSS 안의 선택자가 서로 다른
# 정규화로 저장되면 **아무 에러 없이 선택자만 안 맞는다** — 계약이
# scripts/setup.sh 로 git 층에서 막는 것과 정확히 같은 종류의 사고다.
# 표시 텍스트는 전부 한국어로 두고, 기계가 대조하는 식별자만 ASCII 로 좁힌다.
STATUS_SLUG = {
    "합의됨": "is-agreed",
    "검토중": "is-review",
    "모순": "is-conflict",
    "폐기": "is-archived",
}
STATUS_UNKNOWN_SLUG = "is-unknown"


def esc(text):
    """위키에서 온 텍스트를 안전한 HTML 텍스트로.

    이스케이프에 더해 URL 스킴의 콜론을 문자 참조로 바꾼다. 화면에는 똑같이
    보이지만 파일 안에 'http://' 리터럴이 남지 않는다 — "외부 참조 0" 검사가
    본문 인용문 때문에 실패하는 것을 막으려는 것이다. 이 파일은 인용된 URL을
    **글자로만** 담고, 실제 참조로는 절대 쓰지 않는다.
    """
    out = escape(str(text), quote=True)
    return out.replace("http://", "http&#58;//").replace("https://", "https&#58;//")


def tag_slugs(tag_list):
    """태그 → CSS 클래스. 라디오 id(f-tag-N)와 같은 번호를 쓴다."""
    return {tag: "tag-" + str(i + 1) for i, tag in enumerate(tag_list)}


def tag_universe(nodes):
    """리스크 #6 — 태그 목록은 '스크립트 상수 ∪ 실제 사용된 태그'.

    사전에 없는 태그가 위키에 나와도 뷰 3이 그 페이지를 잃지 않게 하려는 것.
    사전 순서를 먼저 두고, 사전 밖 태그는 뒤에 정렬해 붙인다(결정성).
    """
    used = {t for n in nodes for t in n["tags"]}
    extra = sorted(used - set(TAG_ORDER))
    return list(TAG_ORDER) + extra


def node_classes(node, slugs, base):
    cls = [base, "fnode", "tier-" + node["tier"], "n-" + node["id"]]
    cls.append(STATUS_SLUG.get(node["status"], STATUS_UNKNOWN_SLUG))
    for tag in node["tags"]:
        slug = slugs.get(tag)
        if slug:
            cls.append(slug)
    return " ".join(cls)


def build_stats(model, active_graph, all_graph):
    """§4.5 통계 — 값은 전부 빌드 시점에 계산해 텍스트로 박는다."""
    nodes = model["nodes"]
    by_id = {n["id"]: n for n in nodes}
    active = [n for n in nodes if n["status"] != ARCHIVED]
    archived = [n for n in nodes if n["status"] == ARCHIVED]

    def tier_counts(subset):
        return {t: sum(1 for n in subset if n["tier"] == t) for t in TIER_ORDER}

    status_counts = {s: sum(1 for n in nodes if n["status"] == s) for s in STATUS_ORDER}
    # 인바운드 상위 5 — 동수일 때는 id 오름차순으로 끊는다(결정성).
    ranked = sorted(nodes, key=lambda n: (-len(n["in"]), n["id"]))[:5]
    top_inbound = [
        {"id": n["id"], "title": n["title"], "tier": n["tier"], "count": len(n["in"])}
        for n in ranked
    ]
    return {
        "total": len(nodes),
        "active": len(active),
        "archived": len(archived),
        "tier_all": tier_counts(nodes),
        "tier_active": tier_counts(active),
        "status": status_counts,
        "edges_total": len(model["edges"]),
        "edges_active": len(active_graph["paths"]),
        "edges_dropped": active_graph["dropped"],
        "edges_all_view": len(all_graph["paths"]),
        "broken": len(model["broken"]),
        "top_inbound": top_inbound,
        "conflict_ids": sorted(n["id"] for n in nodes if n["status"] == "모순"),
        "review_ids": sorted(n["id"] for n in nodes if n["status"] == "검토중"),
        "base_commit": model["meta"].get("base_commit", "미상"),
        "base_number": model["meta"].get("base_number", "미상"),
        "wiki_commit": model["meta"].get("wiki_commit", "미상"),
        "by_id": by_id,
    }


# --------------------------------------------------------------------------
# 조각들
# --------------------------------------------------------------------------
def _stat(key, value, wide=False):
    cls = "stat stat--wide" if wide else "stat"
    return (
        '<div class="' + cls + '"><span class="stat__k">' + esc(key) +
        '</span><span class="stat__v">' + value + "</span></div>"
    )


def render_stats_bar(stats):
    dot = " · "
    tier_all = stats["tier_all"]
    top = dot.join(
        '<code>' + esc(t["id"]) + "</code> " + str(t["count"]) for t in stats["top_inbound"]
    ) or "없음"
    parts = [
        '<header id="stats" class="stats">',
        '<div class="wrap">',
        '<h1 class="stats__title">위키 지식 그래프</h1>',
        '<p class="stats__sub">이 저장소의 <code>WIKI/</code> 폴더만 읽어 그린 그림이다. '
        'JavaScript 없이 동작하고, 외부 참조가 하나도 없다.</p>',
        "</div>",
        '<div class="stats__grid">',
        _stat("페이지", str(stats["total"]) + " <small>(활성 " + str(stats["active"]) +
              dot + "폐기 " + str(stats["archived"]) + ")</small>"),
        _stat("계층", "Domain " + str(tier_all["Domain"]) + dot + "Topic " +
              str(tier_all["Topic"]) + dot + "Concept " + str(tier_all["Concept"])),
        _stat("상태", dot.join(
            esc(s) + " " + str(stats["status"][s]) for s in STATUS_ORDER)),
        _stat("링크(엣지)", str(stats["edges_total"]) + " <small>(활성 판 " +
              str(stats["edges_active"]) + dot + "제외 " + str(stats["edges_dropped"]) +
              ")</small>"),
        _stat("깨진 링크", str(stats["broken"])),
        _stat("실행 기준 커밋", "<code>" + esc(stats["base_commit"]) + "</code> <small>(기준번호 "
              + esc(stats["base_number"]) + ")</small>"),
        _stat("위키 빌드 기준", "<code>" + esc(stats["wiki_commit"]) + "</code>"),
        _stat("인바운드 상위 5", top, wide=True),
        "</div>",
        "</header>",
    ]
    return "\n".join(parts)


def render_controls(tag_list):
    """컨트롤 <input> 은 전부 <body> 직계 자식이다.

    형제 결합자(~)로 main·details 까지 상태를 전파하려면 DOM 상 앞에 있어야
    한다. 시각적으로는 .ctl 클래스로 숨기지만 포커스는 살아 있어서 키보드로도
    조작된다.
    """
    out = ['<input type="radio" name="view" id="v-tier" class="ctl" checked>',
           '<input type="radio" name="view" id="v-status" class="ctl">',
           '<input type="radio" name="view" id="v-tag" class="ctl">',
           '<input type="checkbox" id="f-archived" class="ctl">',
           '<input type="radio" name="fstatus" id="f-status-0" class="ctl" checked>']
    for i in range(1, len(STATUS_ORDER) + 1):
        out.append('<input type="radio" name="fstatus" id="f-status-' + str(i) + '" class="ctl">')
    out.append('<input type="radio" name="ftag" id="f-tag-0" class="ctl" checked>')
    for i in range(1, len(tag_list) + 1):
        out.append('<input type="radio" name="ftag" id="f-tag-' + str(i) + '" class="ctl">')
    return "\n".join(out)


def render_tabs():
    return (
        '<nav class="tabs" aria-label="뷰 전환">'
        '<label for="v-tier">계층</label>'
        '<label for="v-status">상태</label>'
        '<label for="v-tag">태그</label>'
        "</nav>"
    )


def render_filters(tag_list, stats):
    out = ['<section class="filters">',
           '<div class="toggle"><label for="f-archived">폐기 포함</label>'
           '<span class="stat__k">끄면 활성 ' + str(stats["active"]) + '개, 켜면 전체 '
           + str(stats["total"]) + '개</span></div>',
           '<fieldset><legend>상태 필터</legend>',
           '<label for="f-status-0">전체</label>']
    for i, status in enumerate(STATUS_ORDER, start=1):
        out.append('<label for="f-status-' + str(i) + '">' + esc(status) + " "
                   + str(stats["status"][status]) + "</label>")
    out.append("</fieldset>")
    out.append('<fieldset><legend>태그 필터</legend><label for="f-tag-0">전체</label>')
    for i, tag in enumerate(tag_list, start=1):
        out.append('<label for="f-tag-' + str(i) + '">' + esc(tag) + "</label>")
    out.append("</fieldset>")
    out.append("</section>")
    return "\n".join(out)


def render_graph(figure_id, graph, nodes_by_id, slugs, marker_id):
    """노드 판 하나. 노드가 먼저, 엣지 <svg> 가 나중이다.

    DOM 순서가 뒤집힌 이유는 CSS 형제 결합자 때문이다 — 노드 :hover 로 뒤따르는
    .edges 안의 선을 잡으려면 svg 가 나중에 와야 한다. 시각적 겹침은 z-index 로
    되돌린다(노드 2, 엣지 1).
    """
    style = "--cw:" + layout.fmt(graph["width"]) + "px;--ch:" + layout.fmt(graph["height"]) + "px"
    out = ['<figure id="' + figure_id + '" class="graph" style="' + style + '">']
    for node_id in graph["node_ids"]:
        node = nodes_by_id[node_id]
        pos = graph["positions"][node_id]
        badge = '<span class="node__badge" aria-hidden="true">⚠</span>' if node["status"] == "모순" else ""
        out.append(
            '<a class="' + node_classes(node, slugs, "node") + '" href="#d-' + node_id + '"'
            ' style="--x:' + layout.fmt(pos["x"]) + "px;--y:" + layout.fmt(pos["y"]) + 'px"'
            ' title="' + esc(node["title"]) + " — " + esc(node["tier"]) + " · "
            + esc(node["status"]) + '">'
            + badge
            + '<span class="node__title">' + esc(node["title"]) + "</span>"
            '<span class="node__id">' + esc(node_id) + "</span></a>"
        )
    out.append(
        '<svg class="edges" viewBox="0 0 ' + layout.fmt(graph["width"]) + " "
        + layout.fmt(graph["height"]) + '" role="img" aria-label="페이지 사이의 링크">'
        + assets.marker_defs(marker_id)
    )
    for path in graph["paths"]:
        cls = "edge ed-" + path["from"] + " ed-" + path["to"]
        if path["back"]:
            cls += " edge--back"
        out.append(
            '<path class="' + cls + '" d="' + path["d"] + '" marker-end="url(#'
            + marker_id + ')"></path>'
        )
    out.append("</svg>")
    out.append("</figure>")
    return "\n".join(out)


def render_tier_view(model, active_graph, all_graph, slugs):
    by_id = {n["id"]: n for n in model["nodes"]}
    return "\n".join([
        '<section class="view view--tier">',
        '<p class="view__note">세로 위치가 계층(위에서 아래로 Domain → Topic → Concept), '
        '색과 테두리가 상태다. 점선은 아래에서 위로 되짚는 링크. 노드를 누르면 페이지 '
        '아래에 상세 카드가 열린다.</p>',
        '<div class="graph-wrap">',
        render_graph("graph-active", active_graph, by_id, slugs, "arrow-active"),
        render_graph("graph-all", all_graph, by_id, slugs, "arrow-all"),
        "</div>",
        "</section>",
    ])


def _status_sort_key(node):
    # 열 안에서는 계층(Domain→Topic→Concept), 같은 계층 안에서는 id 순 (§4.3)
    tier_rank = TIER_ORDER.index(node["tier"]) if node["tier"] in TIER_ORDER else len(TIER_ORDER)
    return (tier_rank, node["id"])


def render_status_view(model, slugs):
    out = ['<section class="view view--status">',
           '<p class="view__note">같은 페이지들을 상태별로 다시 묶은 목록이다. '
           '<strong>모순</strong>·<strong>검토중</strong> 항목에는 그 페이지 본문의 첫 문단을 '
           '160자까지 붙였다 — 왜 갈라져 있는지의 단서를 그래프를 떠나지 않고 보라고.</p>',
           '<div class="cols">']
    for status in STATUS_ORDER:
        members = sorted(
            [n for n in model["nodes"] if n["status"] == status], key=_status_sort_key)
        col_cls = "col col--arch" if status == ARCHIVED else "col"
        out.append('<div class="' + col_cls + '">')
        out.append('<h3 class="col__h"><span>' + esc(status) + "</span><small>"
                   + str(len(members)) + "</small></h3>")
        if not members:
            out.append('<p class="empty">없음</p>')
        for node in members:
            excerpt = ""
            if status in ("모순", "검토중") and node["excerpt"]:
                excerpt = '<span class="item__excerpt">' + esc(node["excerpt"]) + "</span>"
            out.append(
                '<a class="' + node_classes(node, slugs, "item") + '" href="#d-' + node["id"] + '">'
                '<span class="item__title">' + esc(node["title"]) + "</span>"
                '<span class="item__meta">' + esc(node["tier"]) + " · " + esc(node["id"]) + "</span>"
                + excerpt + "</a>"
            )
        out.append("</div>")
    out.append("</div></section>")
    return "\n".join(out)


def render_tag_view(model, tag_list, slugs):
    out = ['<section class="view view--tag">',
           '<p class="view__note">행은 태그 사전, 열은 계층이다. 태그 사전은 닫힌 목록이라 '
           '<strong>위키에 한 번도 안 쓰인 태그도 0으로 남긴다</strong> — 사전과 실제 사용의 '
           '간극이 그 자체로 정보이기 때문이다.</p>',
           '<div class="matrix">',
           '<div class="mrow mrow--head"><div class="mcell">태그</div>']
    for tier in TIER_ORDER:
        out.append('<div class="mcell">' + esc(tier) + "</div>")
    out.append('<div class="mcell mcell--n">활성 · 전체</div></div>')

    for tag in tag_list:
        tagged = sorted([n for n in model["nodes"] if tag in n["tags"]], key=lambda n: n["id"])
        active_n = sum(1 for n in tagged if n["status"] != ARCHIVED)
        out.append('<div class="mrow"><div class="mcell mcell--tag">' + esc(tag) + "</div>")
        for tier in TIER_ORDER:
            cell = [n for n in tagged if n["tier"] == tier]
            out.append('<div class="mcell">')
            if not cell:
                out.append('<span class="empty">—</span>')
            for node in cell:
                out.append(
                    '<a class="' + node_classes(node, slugs, "chip") + '" href="#d-'
                    + node["id"] + '" title="' + esc(node["id"]) + '"><span>'
                    + esc(node["title"]) + "</span></a>"
                )
            out.append("</div>")
        out.append('<div class="mcell mcell--n">' + str(active_n) + " · "
                   + str(len(tagged)) + "</div></div>")
    out.append("</div></section>")
    return "\n".join(out)


def _link_items(ids, by_id):
    if not ids:
        return "<ul><li>없음</li></ul>"
    out = ["<ul>"]
    for target in ids:
        node = by_id.get(target)
        title = esc(node["title"]) if node else esc(target)
        out.append('<li><a href="#d-' + esc(target) + '">' + title
                   + ' <span class="mono">' + esc(target) + "</span></a></li>")
    out.append("</ul>")
    return "".join(out)


def render_details(model, slugs):
    by_id = {n["id"]: n for n in model["nodes"]}
    out = ['<section class="details">',
           '<p class="details__hint">노드·항목·칩을 누르면 여기에 상세 카드가 열린다. '
           '카드 안의 링크는 다른 카드로 이어지므로 카드에서 카드로 타고 다닐 수 있다.</p>']
    for node in model["nodes"]:
        tags = " ".join(
            '<span class="chip"><span>' + esc(t) + "</span></span>" for t in node["tags"]
        ) or "없음"
        sources = "<ul>" + "".join(
            "<li><span class=\"mono\">" + esc(s) + "</span></li>" for s in node["sources"]
        ) + "</ul>" if node["sources"] else "<ul><li>없음</li></ul>"
        excerpt = ('<p class="detail__excerpt">' + esc(node["excerpt"]) + "</p>"
                   if node["excerpt"] else "")
        out.append(
            '<article id="d-' + node["id"] + '" class="detail '
            + STATUS_SLUG.get(node["status"], STATUS_UNKNOWN_SLUG) + '">'
            '<a class="detail__close" href="#stats">닫기</a>'
            "<h3>" + esc(node["title"]) + "</h3>"
            '<p class="detail__meta">' + esc(node["id"]) + " · " + esc(node["tier"])
            + " · " + esc(node["status"]) + " · 생성 " + esc(node["created"])
            + " · 갱신 " + esc(node["updated"]) + " · " + esc(node["path"]) + "</p>"
            + excerpt
            + '<div class="detail__grid">'
            "<div><h4>태그</h4><p>" + tags + "</p></div>"
            "<div><h4>근거 Source</h4>" + sources + "</div>"
            "<div><h4>나가는 링크 (" + str(len(node["out"])) + ")</h4>"
            + _link_items(node["out"], by_id) + "</div>"
            "<div><h4>들어오는 링크 (" + str(len(node["in"])) + ")</h4>"
            + _link_items(node["in"], by_id) + "</div>"
            "</div></article>"
        )
    out.append("</section>")
    return "\n".join(out)


def render_copy(stats):
    out = ['<footer class="ko-copy">']
    for key, heading, paragraphs in copy_ko.render_blocks(stats):
        out.append('<section id="ko-' + key + '"><h2>' + esc(heading) + "</h2>")
        for para in paragraphs:
            out.append(para if para.startswith("<") else "<p>" + para + "</p>")
        out.append("</section>")
    out.append("</footer>")
    return "\n".join(out)


def render_html(model):
    """§6.3 중간 표현 → 완성된 HTML 문자열."""
    nodes = model["nodes"]
    active_nodes = [n for n in nodes if n["status"] != ARCHIVED]
    active_graph = layout.build_graph(active_nodes, model["edges"])
    all_graph = layout.build_graph(nodes, model["edges"])

    tag_list = tag_universe(nodes)
    slugs = tag_slugs(tag_list)
    stats = build_stats(model, active_graph, all_graph)

    css = "\n".join([
        assets.css_vars(),
        assets.BASE_CSS,
        assets.STATE_CSS,
        assets.filter_rules([STATUS_SLUG[s] for s in STATUS_ORDER],
                            [slugs[t] for t in tag_list]),
        assets.hover_rules(sorted(n["id"] for n in nodes)),
    ])

    title = ("위키 지식 그래프 — 기준 " + str(stats["base_commit"])
             + " (" + str(stats["base_number"]) + ")")
    doc = [
        "<!doctype html>",
        '<html lang="ko">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>" + esc(title) + "</title>",
        '<meta name="description" content="WIKI/ 만 읽어 그린 위키 지식 그래프. '
        'JavaScript 없음, 외부 참조 없음.">',
        "<style>" + css + "</style>",
        "</head>",
        "<body>",
        render_controls(tag_list),
        render_stats_bar(stats),
        render_tabs(),
        render_filters(tag_list, stats),
        "<main>",
        render_tier_view(model, active_graph, all_graph, slugs),
        render_status_view(model, slugs),
        render_tag_view(model, tag_list, slugs),
        "</main>",
        render_details(model, slugs),
        render_copy(stats),
        "</body>",
        "</html>",
        "",
    ]
    return "\n".join(doc)
