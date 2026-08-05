"""CSS·SVG 문자열 상수 (§6.1).

주의: 이 파일에서는 **f-string 을 쓰지 않는다.** CSS 의 `{}` 가 f-string 의
치환 문법과 충돌해서, 한 글자만 놓쳐도 KeyError 나 조용한 문자열 손상이 난다.
값이 필요한 곳은 함수에서 문자열 연결(`+`)로 만든다.

CSS 는 전부 인라인이다 — 외부 CSS·JS·폰트·이미지 참조가 0이어야 파일 하나로
어디서나 열린다(명세 §1).

셀렉터 전략: 컨트롤 <input> 을 전부 <body> 직계 자식으로 두고 형제 결합자
`~` 로만 상태를 전파한다. 명세 §5.2 는 `:has()` 를 예시로 들었지만, `:has()`
는 2023년 이후 브라우저에서만 동작한다. `~` 는 그보다 훨씬 오래된 문법이라
같은 일을 하면서 리스크 #5(:has() 미지원)를 아예 없앤다 — 이 파일에는
`:has()` 가 한 번도 나오지 않으므로, 필터까지 포함해 전 기능이 구형
브라우저에서도 동작한다. 대가는 DOM 순서에 대한 제약(컨트롤이 반드시 앞에
와야 함)이고, 그건 렌더러가 지킨다.
"""

BASE_CSS = """
*, *::before, *::after { box-sizing: border-box; }

:root {
  color-scheme: light dark;
  --bg: #fbfaf8;
  --fg: #1d1b18;
  --muted: #6d6960;
  --line: #ddd8d0;
  --card: #ffffff;
  --shadow: 0 1px 2px rgba(28,27,25,.06), 0 4px 12px rgba(28,27,25,.05);
  --accent: #b4432c;
  --edge: #c3bdb3;
  --edge-hot: #b4432c;
  --agreed-bg: #eaf0fb;
  --agreed-bd: #9db2d8;
  --review-bg: #fbf3df;
  --review-bd: #cdb173;
  --conflict-bg: #fbe9e6;
  --conflict-bd: #b4432c;
  --archived-bg: #f1efec;
  --archived-bd: #cfcac2;
  --archived-fg: #8c8780;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #15171b;
    --fg: #e7e4de;
    --muted: #9c968c;
    --line: #2c3037;
    --card: #1c1f25;
    --shadow: 0 1px 2px rgba(0,0,0,.4), 0 4px 12px rgba(0,0,0,.3);
    --accent: #e08672;
    --edge: #5e6673;
    --edge-hot: #e08672;
    --agreed-bg: #1e2940;
    --agreed-bd: #43608f;
    --review-bg: #322d1c;
    --review-bd: #7b6a38;
    --conflict-bg: #3a201c;
    --conflict-bd: #c86b58;
    --archived-bg: #21242a;
    --archived-bd: #363a42;
    --archived-fg: #7a756d;
  }
}

body {
  margin: 0;
  padding: 0 0 64px;
  background: var(--bg);
  color: var(--fg);
  font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans KR", sans-serif;
  font-size: 15px;
  line-height: 1.65;
  -webkit-text-size-adjust: 100%;
}

.ctl {
  position: absolute;
  width: 1px; height: 1px;
  margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%);
  white-space: nowrap;
}

.wrap { max-width: 1320px; margin: 0 auto; }

/* ---------- 통계 막대 (§4.5) ---------- */
.stats {
  border-bottom: 1px solid var(--line);
  background: var(--card);
  padding: 20px 24px 16px;
}
.stats__title { margin: 0 0 2px; font-size: 19px; font-weight: 650; letter-spacing: -.01em; }
.stats__sub { margin: 0 0 14px; color: var(--muted); font-size: 13px; }
.stats__grid {
  display: flex; flex-wrap: wrap; gap: 10px;
  max-width: 1320px; margin: 0 auto;
}
.stat {
  border: 1px solid var(--line); border-radius: 8px;
  padding: 7px 12px; background: var(--bg); min-width: 0;
}
.stat__k { display: block; font-size: 11px; color: var(--muted); letter-spacing: .02em; }
.stat__v { display: block; font-size: 13.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.stat--wide { flex: 1 1 380px; }
.stat--wide .stat__v { font-weight: 500; font-size: 12.5px; line-height: 1.5; }

/* ---------- 탭·필터 ---------- */
.tabs { display: flex; gap: 6px; padding: 14px 24px 0; max-width: 1320px; margin: 0 auto; flex-wrap: wrap; }
.tabs label {
  cursor: pointer; padding: 7px 16px; border-radius: 999px;
  border: 1px solid var(--line); font-size: 13.5px; font-weight: 550;
  color: var(--muted); background: var(--card); user-select: none;
}
.tabs label:hover { border-color: var(--muted); }

.filters {
  display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start;
  padding: 12px 24px 14px; max-width: 1320px; margin: 0 auto;
}
.filters fieldset {
  border: 1px solid var(--line); border-radius: 8px;
  padding: 6px 10px 8px; margin: 0; background: var(--card);
}
.filters legend { font-size: 11px; color: var(--muted); padding: 0 4px; }
.filters label {
  cursor: pointer; display: inline-block; padding: 3px 9px; margin: 2px 1px;
  border-radius: 999px; font-size: 12px; border: 1px solid transparent;
  color: var(--muted); user-select: none;
}
.filters label:hover { border-color: var(--line); color: var(--fg); }
.toggle {
  display: flex; align-items: center; gap: 8px;
  border: 1px solid var(--line); border-radius: 8px; background: var(--card);
  padding: 10px 14px; align-self: stretch;
}
.toggle label {
  cursor: pointer; font-size: 13px; font-weight: 550; color: var(--muted);
  border: 1px solid var(--line); border-radius: 999px; padding: 4px 12px;
  user-select: none;
}

/* ---------- 뷰 ---------- */
main { max-width: 1320px; margin: 0 auto; padding: 4px 24px 0; }
.view { display: none; }
.view__note { color: var(--muted); font-size: 12.5px; margin: 0 0 10px; }
.graph-wrap { overflow-x: auto; padding: 4px 0 12px; }
.graph {
  position: relative;
  width: var(--cw);
  height: var(--ch);
  margin: 0;
}
.edges {
  position: absolute; left: 0; top: 0;
  width: var(--cw); height: var(--ch);
  z-index: 1; pointer-events: none; overflow: visible;
}
.edge { fill: none; stroke: var(--edge); stroke-width: 1.1; opacity: .75; }
.edge--back { stroke-dasharray: 4 4; opacity: .55; }
.edges marker path { fill: var(--edge); }

/* ---------- 노드 ---------- */
.node {
  position: absolute; left: 0; top: 0; z-index: 2;
  width: 168px; height: 64px;
  transform: translate(var(--x), var(--y));
  display: flex; flex-direction: column; justify-content: center;
  padding: 6px 10px; border-radius: 9px;
  text-decoration: none; color: inherit; overflow: visible;
  border: 1px solid var(--line); background: var(--card);
  box-shadow: var(--shadow);
}
.node__title {
  font-size: 12px; line-height: 1.3; font-weight: 600;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden;
}
.node__id {
  font-size: 10px; color: var(--muted); margin-top: 3px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.node__badge {
  position: absolute; top: -9px; left: -9px;
  width: 20px; height: 20px; border-radius: 50%;
  background: var(--conflict-bd); color: #fff;
  font-size: 11px; line-height: 20px; text-align: center;
}
.node:hover { z-index: 5; border-color: var(--accent); }

.is-agreed   { background: var(--agreed-bg);   border-color: var(--agreed-bd); }
.is-review   { background: var(--review-bg);   border-color: var(--review-bd); border-style: dashed; }
.is-conflict { background: var(--conflict-bg); border-color: var(--conflict-bd); border-width: 2px; }
.is-archived { background: var(--archived-bg); border-color: var(--archived-bd); color: var(--archived-fg); }
.is-archived .node__title, .is-archived .item__title { text-decoration: line-through; }

/* ---------- 뷰 2: 상태 ---------- */
.cols { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 14px; align-items: start; }
.col { border: 1px solid var(--line); border-radius: 10px; background: var(--card); padding: 10px 12px 14px; }
.col__h { margin: 0 0 8px; font-size: 13.5px; font-weight: 650; display: flex; justify-content: space-between; }
.col__h small { color: var(--muted); font-weight: 500; font-variant-numeric: tabular-nums; }
.item { display: block; padding: 7px 9px; border-radius: 7px; border: 1px solid var(--line); margin-bottom: 6px; text-decoration: none; color: inherit; }
/* 세 조각은 모두 블록이어야 한다 — span 기본값(inline)으로 두면 제목과 id 가
   한 줄에 붙어 "…확정까지Domain · product-ideas" 처럼 읽힌다. */
.item__title { display: block; font-size: 12.5px; font-weight: 600; line-height: 1.35; }
.item__meta { display: block; font-size: 10.5px; color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.item__excerpt { display: block; font-size: 11.5px; color: var(--muted); line-height: 1.5; margin-top: 5px; padding-top: 5px; border-top: 1px solid var(--line); }
.col--arch { display: none; }

/* ---------- 뷰 3: 태그 ---------- */
.matrix { border: 1px solid var(--line); border-radius: 10px; background: var(--card); overflow: hidden; }
.mrow { display: grid; grid-template-columns: 150px repeat(3, minmax(0,1fr)) 96px; border-top: 1px solid var(--line); }
.mrow:first-child { border-top: 0; }
.mrow--head { background: var(--bg); font-size: 11.5px; color: var(--muted); }
.mcell { padding: 9px 11px; border-left: 1px solid var(--line); min-width: 0; }
.mcell:first-child { border-left: 0; }
.mcell--tag { font-size: 13px; font-weight: 600; }
.mcell--n { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; }
.chip {
  display: inline-flex; align-items: center; gap: 5px;
  border: 1px solid var(--line); border-radius: 999px;
  padding: 2px 9px; margin: 2px 3px 2px 0; font-size: 11.5px;
  text-decoration: none; color: inherit; max-width: 100%;
}
.chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip:hover { border-color: var(--accent); }
.mcell .empty { color: var(--muted); font-size: 11.5px; }

/* ---------- 상세 카드 (§4.6) ---------- */
.details { max-width: 1320px; margin: 24px auto 0; padding: 0 24px; }
.details__hint { color: var(--muted); font-size: 12.5px; border-top: 1px solid var(--line); padding-top: 14px; margin: 0; }
.detail { display: none; }
.detail:target {
  display: block;
  border: 1px solid var(--line); border-left: 4px solid var(--accent);
  border-radius: 10px; background: var(--card); padding: 16px 18px; margin-top: 12px;
  box-shadow: var(--shadow);
}
.detail h3 { margin: 0 0 2px; font-size: 17px; }
.detail__meta { color: var(--muted); font-size: 12.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0 0 10px; }
.detail__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
.detail h4 { margin: 0 0 5px; font-size: 12px; color: var(--muted); font-weight: 600; letter-spacing: .02em; }
.detail ul { margin: 0; padding-left: 16px; font-size: 12.5px; }
.detail li { margin-bottom: 2px; }
.detail a { color: inherit; }
.detail__close { float: right; font-size: 12px; color: var(--muted); text-decoration: none; border: 1px solid var(--line); border-radius: 999px; padding: 1px 10px; }
.detail__excerpt { font-size: 13px; color: var(--muted); margin: 0 0 12px; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }

/* ---------- 한국어 설명 (§4.6) ---------- */
.ko-copy { max-width: 860px; margin: 40px auto 0; padding: 0 24px; }
.ko-copy section { border-top: 1px solid var(--line); padding-top: 18px; margin-top: 18px; }
.ko-copy h2 { font-size: 15px; margin: 0 0 8px; }
.ko-copy p { margin: 0 0 10px; font-size: 14px; }
.ko-copy ul { margin: 0 0 10px; padding-left: 18px; font-size: 14px; }
.ko-copy code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.ko-copy a { color: var(--accent); }
.swatch { display: inline-block; width: 11px; height: 11px; border-radius: 3px; border: 1px solid var(--line); vertical-align: -1px; margin-right: 4px; }
.swatch--agreed { background: var(--agreed-bg); border-color: var(--agreed-bd); }
.swatch--review { background: var(--review-bg); border-color: var(--review-bd); border-style: dashed; }
.swatch--conflict { background: var(--conflict-bg); border-color: var(--conflict-bd); }
.swatch--archived { background: var(--archived-bg); border-color: var(--archived-bd); }

/* ---------- 인쇄 (§5.4) ---------- */
@media print {
  .tabs, .filters, .details, .view__note { display: none !important; }
  body { background: #fff; }
  .graph-wrap { overflow: visible; }
  .graph { transform: scale(.62); transform-origin: top left; }
  .node { box-shadow: none; }
  .ko-copy { break-before: page; }
}
"""

# 뷰 전환·폐기 토글 — 값이 고정이라 상수로 둔다.
STATE_CSS = """
#v-tier:checked ~ main .view--tier,
#v-status:checked ~ main .view--status,
#v-tag:checked ~ main .view--tag { display: block; }

#v-tier:checked ~ .tabs label[for="v-tier"],
#v-status:checked ~ .tabs label[for="v-status"],
#v-tag:checked ~ .tabs label[for="v-tag"] {
  background: var(--fg); color: var(--bg); border-color: var(--fg);
}

#graph-all { display: none; }
#f-archived:checked ~ main #graph-active { display: none; }
#f-archived:checked ~ main #graph-all { display: block; }
#f-archived:checked ~ .filters .toggle label { background: var(--fg); color: var(--bg); border-color: var(--fg); }
#f-archived:checked ~ main .view--status .item.is-archived { display: block; }
#f-archived:checked ~ main .view--status .col--arch { display: block; }
#f-archived:checked ~ main .view--tag .chip.is-archived { display: inline-flex; }
#f-archived:checked ~ main .cols { grid-template-columns: repeat(4, minmax(0,1fr)); }

.view--status .item.is-archived { display: none; }
.view--tag .chip.is-archived { display: none; }
"""


def filter_rules(status_slugs, tag_slugs):
    """상태·태그 필터 규칙을 만든다 (§4.4).

    흐리게(opacity:.15)만 하고 **숨기지 않는다.** 좌표가 움직이면 "갈라진
    지점이 그래프 어디인가"라는 질문에 답할 수 없기 때문이다.
    상태·태그 규칙은 서로 독립이라, 둘을 동시에 걸면 둘 다 만족하는 노드만
    선명하게 남는다(각 규칙이 따로 흐리게 만든 것의 합집합).
    """
    out = [".fnode { transition: opacity .12s linear; }"]
    for idx, slug in enumerate(status_slugs, start=1):
        out.append(
            "#f-status-" + str(idx) + ":checked ~ main .fnode:not(." + slug + ")"
            " { opacity: .15; }"
        )
        out.append(
            "#f-status-" + str(idx) + ':checked ~ .filters label[for="f-status-' + str(idx) + '"]'
            " { background: var(--fg); color: var(--bg); }"
        )
    out.append(
        '#f-status-0:checked ~ .filters label[for="f-status-0"],'
        ' #f-tag-0:checked ~ .filters label[for="f-tag-0"]'
        " { background: var(--fg); color: var(--bg); }"
    )
    for idx, slug in enumerate(tag_slugs, start=1):
        out.append(
            "#f-tag-" + str(idx) + ":checked ~ main .fnode:not(." + slug + ")"
            " { opacity: .15; }"
        )
        out.append(
            "#f-tag-" + str(idx) + ':checked ~ .filters label[for="f-tag-' + str(idx) + '"]'
            " { background: var(--fg); color: var(--bg); }"
        )
    return "\n".join(out)


def hover_rules(node_ids):
    """리스크 #2 대응 — 노드에 커서를 올리면 그 노드에 붙은 엣지만 진해진다.

    엣지 <svg> 를 노드들 **뒤(DOM 순서상 나중)** 에 두고 형제 결합자로 잡는다.
    JS 없이 "이 노드가 무엇과 이어져 있는가"를 보게 하는 유일한 방법이다.
    node_ids 는 id 오름차순으로 받아야 출력이 결정적이다.
    """
    out = []
    for node_id in node_ids:
        out.append(
            ".n-" + node_id + ":hover ~ .edges .ed-" + node_id +
            " { stroke: var(--edge-hot); stroke-width: 2.2; opacity: 1; }"
        )
    return "\n".join(out)


def css_vars():
    """§4.2 의 치수를 CSS 변수로도 노출한다 — 파이썬과 브라우저가 같은 상수를 본다."""
    from . import layout as _layout
    return (
        ":root {\n"
        "  --node-w: " + str(_layout.NODE_W) + "px;\n"
        "  --node-h: " + str(_layout.NODE_H) + "px;\n"
        "  --col-gap: " + str(_layout.COL_GAP) + "px;\n"
        "  --row-gap: " + str(_layout.ROW_GAP) + "px;\n"
        "  --pad: " + str(_layout.PAD) + "px;\n"
        "}\n"
    )


def marker_defs(marker_id):
    """엣지 화살촉. viewBox 안의 삼각형 하나뿐이라 외부 이미지가 필요 없다."""
    return (
        '<defs><marker id="' + marker_id + '" viewBox="0 0 8 8" refX="7.5" refY="4"'
        ' markerWidth="5" markerHeight="5" orient="auto">'
        '<path d="M0,0.5 L8,4 L0,7.5 Z"></path></marker></defs>'
    )
