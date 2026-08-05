"""§6.4 test_layout — 좌표 결정성, 겹침 없음, 밴드 순서."""
import unittest

import _support
from wikigraph import layout
from wikigraph.parse import TIER_ORDER


def _boxes_overlap(a, b):
    return (abs(a["x"] - b["x"]) < layout.NODE_W
            and abs(a["y"] - b["y"]) < layout.NODE_H)


class LayoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = _support.fixture_model()
        cls.nodes = cls.model["nodes"]
        cls.edges = cls.model["edges"]

    def test_deterministic_positions(self):
        first = layout.build_graph(self.nodes, self.edges)
        second = layout.build_graph(self.nodes, self.edges)
        self.assertEqual(first["positions"], second["positions"])
        self.assertEqual([p["d"] for p in first["paths"]],
                         [p["d"] for p in second["paths"]])

    def test_no_overlap(self):
        pos = layout.build_graph(self.nodes, self.edges)["positions"]
        ids = sorted(pos)
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                self.assertFalse(_boxes_overlap(pos[a], pos[b]), (a, b))

    def test_band_order_top_to_bottom(self):
        pos = layout.build_graph(self.nodes, self.edges)["positions"]
        tier_y = {t: [] for t in TIER_ORDER}
        for node in self.nodes:
            tier_y[node["tier"]].append(pos[node["id"]]["y"])
        self.assertLess(max(tier_y["Domain"]), min(tier_y["Topic"]))
        self.assertLess(max(tier_y["Topic"]), min(tier_y["Concept"]))

    def test_canvas_formula(self):
        graph = layout.build_graph(self.nodes, self.edges)
        expected_w = layout.PAD * 2 + layout.COLS_MAX * (layout.NODE_W + layout.COL_GAP) - layout.COL_GAP
        expected_h = layout.PAD * 2 + graph["rows"] * (layout.NODE_H + layout.ROW_GAP) - layout.ROW_GAP
        self.assertEqual(graph["width"], expected_w)
        self.assertEqual(graph["height"], float(expected_h))
        # 5노드 = Domain 1줄 + Topic 1줄 + Concept 1줄
        self.assertEqual(graph["rows"], 3)

    def test_rows_wrap_at_cols_max(self):
        many = [{"id": "n%02d" % i, "tier": "Concept"} for i in range(layout.COLS_MAX + 1)]
        positions, _, _, rows = layout.compute_positions(many)
        self.assertEqual(rows, 2)
        self.assertEqual(len({p["y"] for p in positions.values()}), 2)
        # 각 줄은 캔버스 폭 기준 가운데 정렬 — 마지막 한 개짜리 줄은 정중앙이다.
        last = positions["n%02d" % layout.COLS_MAX]
        self.assertEqual(last["x"], round((layout.CANVAS_W - layout.NODE_W) / 2, 1))

    def test_downward_edge_is_cubic_bezier(self):
        a = {"x": 0.0, "y": 0.0}
        b = {"x": 0.0, "y": 152.0}
        d, back = layout.edge_path(a, b)
        self.assertFalse(back)
        # 출발 = 아래 모서리 가운데(84, 64), 도착 = 위 모서리 가운데(84, 152)
        # k = (152-64)*0.45 = 39.6
        self.assertEqual(d, "M 84.0,64.0 C 84.0,103.6 84.0,112.4 84.0,152.0")

    def test_back_edge_uses_side_anchors(self):
        a = {"x": 0.0, "y": 152.0}
        b = {"x": 400.0, "y": 0.0}
        d, back = layout.edge_path(a, b)
        self.assertTrue(back)
        # 출발 = 오른쪽 모서리 가운데(168, 184), 도착 = 왼쪽 모서리 가운데(400, 32)
        # k = max(48, |400-168|*0.4) = 92.8
        self.assertEqual(d, "M 168.0,184.0 C 260.8,184.0 307.2,32.0 400.0,32.0")

    def test_dropped_edges_counted(self):
        active = [n for n in self.nodes if n["status"] != "폐기"]
        graph = layout.build_graph(active, self.edges)
        # 폐기 노드(gamma)에 붙은 엣지 2개가 빠진다: alpha→gamma, gamma→delta
        self.assertEqual(graph["dropped"], 2)
        self.assertEqual(len(graph["paths"]), len(self.edges) - 2)

    def test_fmt_folds_negative_zero(self):
        self.assertEqual(layout.fmt(-0.0), "0.0")
        self.assertEqual(layout.fmt(1 / 3), "0.3")


if __name__ == "__main__":
    unittest.main()
