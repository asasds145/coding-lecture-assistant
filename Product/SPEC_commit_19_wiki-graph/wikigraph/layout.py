"""§4.2 레이아웃 — 좌표를 순수 산술로 계산한다.

결정성이 이 모듈의 유일한 제약이다. Concept/commit-as-product-function("제품은
커밋의 함수")에 따라 같은 커밋에서는 같은 출력이 나와야 하므로
힘 기반(force-directed) 배치나 난수 시드를 쓰지 않는다.

  - random / time / datetime 을 import 하지 않는다.
  - dict 순회 순서에 의존하지 않는다 — 모든 정렬은 id 오름차순(ASCII).
  - 좌표는 소수 첫째 자리로 고정 포맷한다. float repr 은 플랫폼마다 다를 수
    있고, 그 차이가 그대로 파일 diff 가 되기 때문이다.
"""
from .parse import TIER_ORDER

# 치수 (§4.2). CSS 변수로도 노출한다 — 브라우저가 같은 상수를 쓰게.
NODE_W = 168
NODE_H = 64
COL_GAP = 24
ROW_GAP = 88
PAD = 48
COLS_MAX = 6

# canvasW = PAD*2 + COLS_MAX*(NODE_W+COL_GAP) - COL_GAP
CANVAS_W = PAD * 2 + COLS_MAX * (NODE_W + COL_GAP) - COL_GAP


def fmt(value):
    """좌표 포맷 — 소수 첫째 자리 고정.

    -0.0 을 0.0 으로 접는다: 부호 있는 0 은 값으로는 같은데 문자열로는 달라서
    '같은 입력, 다른 바이트'를 만들 수 있다.
    """
    if value == 0:
        value = 0.0
    return "%.1f" % value


def compute_positions(nodes):
    """밴드 레이아웃 — Domain → Topic → Concept 를 위에서 아래로.

    계약이 "계층 관계는 폴더 중첩이 아니라 링크와 계층: 값으로 표현한다"고
    정하므로, 그림에서도 계층은 세로 위치로만 나타낸다(색은 상태에 쓴다).
    """
    positions = {}
    row = 0
    for tier in TIER_ORDER:
        band = sorted([n["id"] for n in nodes if n["tier"] == tier])
        for start in range(0, len(band), COLS_MAX):
            chunk = band[start:start + COLS_MAX]
            row_width = len(chunk) * (NODE_W + COL_GAP) - COL_GAP
            start_x = (CANVAS_W - row_width) / 2
            y = PAD + row * (NODE_H + ROW_GAP)
            for i, node_id in enumerate(chunk):
                positions[node_id] = {
                    "x": round(start_x + i * (NODE_W + COL_GAP), 1),
                    "y": float(y),
                    "row": row,
                    "tier": tier,
                }
            row += 1
    rows = row
    height = PAD * 2 + rows * (NODE_H + ROW_GAP) - ROW_GAP if rows else PAD * 2
    return positions, CANVAS_W, float(height), rows


def edge_path(a, b):
    """엣지 곡선 하나. (d 문자열, 되짚는 링크인가) 를 돌려준다.

    아래로 가는 엣지는 수직 3차 베지어, 같은 줄이거나 위로 올라가는 엣지는
    좌우 모서리를 잡고 가로로 부풀린다. 후자는 점선(.edge--back)으로 그려서
    "개념이 주제를 되짚는 링크"를 눈으로 구분할 수 있게 한다(§4.2).
    """
    if b["y"] > a["y"]:
        x1 = a["x"] + NODE_W / 2
        y1 = a["y"] + NODE_H
        x2 = b["x"] + NODE_W / 2
        y2 = b["y"]
        k = (y2 - y1) * 0.45
        d = "M %s,%s C %s,%s %s,%s %s,%s" % (
            fmt(x1), fmt(y1), fmt(x1), fmt(y1 + k), fmt(x2), fmt(y2 - k), fmt(x2), fmt(y2),
        )
        return d, False
    x1 = a["x"] + NODE_W
    y1 = a["y"] + NODE_H / 2
    x2 = b["x"]
    y2 = b["y"] + NODE_H / 2
    k = max(48.0, abs(x2 - x1) * 0.4)
    d = "M %s,%s C %s,%s %s,%s %s,%s" % (
        fmt(x1), fmt(y1), fmt(x1 + k), fmt(y1), fmt(x2 - k), fmt(y2), fmt(x2), fmt(y2),
    )
    return d, True


def build_graph(nodes, edges):
    """한 판(板)의 완성된 배치. 활성 24 / 전체 37 을 각각 따로 부른다.

    좌표계를 재사용하지 않고 판마다 다시 계산하는 이유: 폐기 노드를 숨겼을 때
    그 자리에 구멍이 남으면 "활성만 본다"는 뷰가 오히려 읽기 어려워진다(§4.4).
    """
    positions, width, height, rows = compute_positions(nodes)
    paths = []
    dropped = 0
    for e in edges:
        a = positions.get(e["from"])
        b = positions.get(e["to"])
        if a is None or b is None:
            # 양 끝이 모두 이 판에 있는 엣지만 그린다(§4.4).
            dropped += 1
            continue
        d, back = edge_path(a, b)
        paths.append({"from": e["from"], "to": e["to"], "d": d, "back": back})
    return {
        "positions": positions,
        "width": width,
        "height": height,
        "rows": rows,
        "paths": paths,
        "dropped": dropped,
        "node_ids": sorted(positions),
    }
