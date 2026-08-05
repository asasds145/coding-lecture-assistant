"""§6.4 test_render — 출력 제약(외부 참조 0, JS 0)과 구조."""
import re
import unittest

import _support
from wikigraph import render
from wikigraph.parse import TAG_ORDER


class RenderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = _support.fixture_model()
        cls.html = render.render_html(cls.model)

    def test_starts_with_doctype(self):
        self.assertTrue(self.html.startswith("<!doctype html>"))

    def test_no_javascript(self):
        self.assertNotIn("<script", self.html)
        self.assertNotIn("javascript:", self.html)
        # 인라인 이벤트 핸들러(onclick= 등)도 없어야 한다.
        self.assertEqual(re.findall(r'\son[a-z]+\s*=\s*"', self.html), [])

    def test_no_external_reference(self):
        self.assertNotIn("http://", self.html)
        self.assertNotIn("https://", self.html)
        # 인라인 SVG 는 HTML5 문서 안에서 xmlns 가 필요 없다.
        self.assertNotIn("xmlns", self.html)

    def test_node_count_matches_two_boards(self):
        nodes = self.model["nodes"]
        active = [n for n in nodes if n["status"] != "폐기"]
        found = len(re.findall(r'<a class="node ', self.html))
        self.assertEqual(found, len(active) + len(nodes))

    def test_two_boards_present(self):
        self.assertIn('id="graph-active"', self.html)
        self.assertIn('id="graph-all"', self.html)

    def test_conflict_nodes_get_badge(self):
        conflicts = [n for n in self.model["nodes"] if n["status"] == "모순"]
        self.assertEqual(len(conflicts), 1)  # 픽스처 전제
        badges = self.html.count('<span class="node__badge"')
        self.assertEqual(badges, len(conflicts) * 2)  # 활성 판 + 전체 판

    def test_detail_card_per_node(self):
        for node in self.model["nodes"]:
            self.assertIn('<article id="d-' + node["id"] + '"', self.html)
            self.assertIn('href="#d-' + node["id"] + '"', self.html)

    def test_tag_rows_match_vocabulary(self):
        rows = re.findall(r'<div class="mcell mcell--tag">([^<]+)</div>', self.html)
        self.assertEqual(rows, TAG_ORDER)  # 사전 9개 그대로, 추가·누락 0

    def test_user_text_is_escaped(self):
        # 픽스처 제목에 '<' 와 '&' 가 들어 있다.
        self.assertIn("A &lt; B &amp; C", self.html)
        self.assertNotIn("A < B & C", self.html)

    def test_korean_copy_blocks(self):
        for key in ("intro", "how-to-read", "legend", "now", "companion"):
            self.assertIn('id="ko-' + key + '"', self.html)
        self.assertIn("../SPEC_commit_19_architecture-poster/architecture-poster.html",
                      self.html)

    def test_copy_numbers_match_stats(self):
        # §4.6 수용 기준 — 4번 문단의 숫자가 통계 막대와 같은 값이어야 한다.
        total = len(self.model["nodes"])
        active = sum(1 for n in self.model["nodes"] if n["status"] != "폐기")
        self.assertIn("페이지가 모두 <strong>" + str(total) + "</strong>개", self.html)
        self.assertIn("그중 <strong>" + str(active) + "</strong>개가 활성", self.html)

    def test_filter_controls_use_ascii_ids(self):
        for i in range(len(TAG_ORDER) + 1):
            self.assertIn('id="f-tag-' + str(i) + '"', self.html)
        self.assertTrue(all(ch.isascii() for ch in re.findall(r'id="([^"]+)"', self.html)[0]))
        for found in re.findall(r'\sid="([^"]+)"', self.html):
            self.assertTrue(found.isascii(), found)


if __name__ == "__main__":
    unittest.main()
