"""§6.4 test_parse — 프론트매터·링크 파싱 규칙.

실제 WIKI/ 에 의존하는 테스트는 **한 개만** 둔다(맨 아래). 위키가 바뀔 때마다
깨지는 테스트를 여러 개 두면, 정작 파서가 깨졌을 때 아무도 안 본다.
"""
import unicodedata
import unittest

import _support
from wikigraph import parse


class FrontmatterTest(unittest.TestCase):
    def test_scalar_and_inline_list(self):
        fm, body = parse.split_frontmatter(
            "---\n제목: 테스트\n태그: [기능, 기술스택]\n---\n본문\n")
        self.assertEqual(parse.fm_scalar(fm, "제목"), "테스트")
        self.assertEqual(parse.fm_list(fm, "태그"), ["기능", "기술스택"])
        self.assertEqual(body.strip(), "본문")

    def test_block_list_quirk_is_kept_identical_to_verify_wiki(self):
        """블록 리스트('키:' 아래 '- 항목') 꼴의 **실제** 동작을 못 박는다.

        scripts/verify_wiki.py 의 fm_list 는 docstring 에 "블록 꼴도 받는다"고
        적혀 있지만 실제로는 그렇지 않다: 정규식 `^키\\s*:\\s*(.*)$` 의 `\\s*`
        가 개행까지 먹어 버려서 첫 항목이 '- 데이터' 라는 한 개짜리 리스트로
        잡힌다. 이 산출물은 그 동작을 **일부러 그대로** 들고 왔다 — 파서가
        갈라지면 "린트는 통과하는데 그래프는 다르게 읽는" 상황이 생기기
        때문이다(명세 리스크 #1).

        실무상 손해는 없다: 블록 꼴로 쓰면 태그는 사전에 없는 값이 되고 근거는
        존재하지 않는 경로가 되어 **린트가 먼저 실패한다.** 즉 린트를 통과한
        위키에는 블록 꼴이 존재할 수 없다. 고치려면 scripts/verify_wiki.py 와
        이 파일을 같은 커밋에서 함께 고쳐야 한다(계약).
        """
        fm, _ = parse.split_frontmatter(
            "---\n태그:\n  - 데이터\n  - 운영\n근거: [Source/a.md]\n---\n\n")
        self.assertEqual(parse.fm_list(fm, "태그"), ["- 데이터"])
        self.assertEqual(parse.fm_list(fm, "근거"), ["Source/a.md"])

    def test_missing_frontmatter_returns_none(self):
        fm, body = parse.split_frontmatter("# 제목만 있는 파일\n")
        self.assertIsNone(fm)
        self.assertTrue(body.startswith("#"))

    def test_nfc_normalization(self):
        """macOS 에서 만든 한글이 NFD 로 들어와도 값 비교가 어긋나면 안 된다."""
        nfd = unicodedata.normalize("NFD", "합의됨")
        self.assertNotEqual(nfd, "합의됨")  # 전제: 두 정규화형이 실제로 다르다
        fm, _ = parse.split_frontmatter("---\n상태: " + nfd + "\n---\n")
        raw = parse.fm_scalar(fm, "상태")
        self.assertNotIn(raw, parse.STATUS_VOCAB)      # 정규화 전에는 사전에 없다
        self.assertIn(parse.nfc(raw), parse.STATUS_VOCAB)  # 정규화하면 들어맞는다

    def test_links_ignore_code(self):
        text = "[[alpha|별칭]] `[[inline]]`\n\n```\n[[fenced]]\n```\n[[beta#앵커]]\n"
        self.assertEqual(parse.links_in(text), ["alpha", "beta"])


class ExcerptTest(unittest.TestCase):
    def test_truncates_at_limit(self):
        long = "가" * 300
        got = parse.first_paragraph("# 제목\n\n" + long + "\n")
        self.assertEqual(len(got), parse.EXCERPT_LIMIT + 1)
        self.assertTrue(got.endswith("…"))

    def test_first_paragraph_only_and_strips_markup(self):
        body = "# 제목\n\n**굵게** [[target|별칭]] 문단.\n이어지는 줄.\n\n다음 문단.\n"
        got = parse.first_paragraph(body)
        self.assertEqual(got, "굵게 별칭 문단. 이어지는 줄.")


class MiniWikiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = _support.fixture_model()
        cls.by_id = {n["id"]: n for n in cls.model["nodes"]}

    def test_node_count_and_order(self):
        # 노드 5개. frontmatter 없는 파일은 노드가 되지 않는다.
        self.assertEqual([n["id"] for n in self.model["nodes"]], [
            "fixture-alpha-domain",
            "fixture-beta-topic",
            "fixture-delta-concept",
            "fixture-epsilon-concept",
            "fixture-gamma-topic",
        ])

    def test_fields(self):
        alpha = self.by_id["fixture-alpha-domain"]
        self.assertEqual(alpha["tier"], "Domain")
        self.assertEqual(alpha["status"], "합의됨")
        self.assertEqual(alpha["tags"], ["아이디어"])
        self.assertEqual(alpha["sources"], ["Source/fixture-alpha-source.md"])
        self.assertEqual(alpha["created"], "2026-08-05")
        epsilon = self.by_id["fixture-epsilon-concept"]
        self.assertEqual(epsilon["tags"], ["데이터", "운영"])
        self.assertEqual(epsilon["updated"], "2026-08-05")

    def test_out_links_dedup_self_and_code(self):
        beta = self.by_id["fixture-beta-topic"]
        self.assertEqual(beta["out"], [
            "fixture-delta-concept",   # 별칭 링크, 중복은 한 번만
            "fixture-missing-page",    # 노드가 아니라 broken 으로 간다
            "fixture-epsilon-concept",
        ])
        self.assertNotIn("fixture-beta-topic", beta["out"])   # 자기 자신 제외
        self.assertNotIn("fixture-fenced-link", beta["out"])  # 코드 펜스 무시
        self.assertNotIn("fixture-inline-link", beta["out"])  # 인라인 코드 무시

    def test_out_links_keep_appearance_order(self):
        alpha = self.by_id["fixture-alpha-domain"]
        self.assertEqual(alpha["out"], [
            "fixture-beta-topic", "fixture-gamma-topic", "fixture-delta-concept"])

    def test_edges_and_inbound(self):
        self.assertEqual(len(self.model["edges"]), 8)
        self.assertEqual(self.by_id["fixture-delta-concept"]["in"], [
            "fixture-alpha-domain", "fixture-beta-topic", "fixture-gamma-topic"])
        for node in self.model["nodes"]:
            self.assertGreaterEqual(len(node["in"]), 1, node["id"])

    def test_broken_links_recorded(self):
        self.assertEqual(self.model["broken"], [
            {"from": "fixture-beta-topic", "to": "fixture-missing-page"}])
        self.assertTrue(
            any("깨진 링크" in w for w in self.model["warnings"]))

    def test_missing_frontmatter_warns_but_does_not_crash(self):
        self.assertTrue(any("frontmatter 없음" in w and "fixture-zeta-nofm" in w
                            for w in self.model["warnings"]))

    def test_index_warnings(self):
        # 색인이 없으면 경고, 있으면 색인에 빠진 Domain/Topic 만 경고.
        self.assertTrue(any("Index.md 가 없음" in w for w in self.model["warnings"]))
        with _support.fixture_wiki_with_index() as root:
            model = parse.parse_wiki(root)
        missing = [w for w in model["warnings"] if "Index.md 에 없음" in w]
        self.assertEqual(missing, ["WIKI/Index.md 에 없음 — fixture-gamma-topic"])


class RealWikiTest(unittest.TestCase):
    """명세 §4.1 의 수용 기준 — 실제 WIKI/ 에 의존하는 유일한 테스트.

    수용 기준을 **그때 그 숫자**(노드 37개 …)로 못 박지 않고 위키와 파서 사이의
    **관계**로 적는다. 위키는 `/wiki-build` 를 돌릴 때마다 커지는데, 상수로 적어
    두면 파서가 멀쩡해도 위키가 자란 것만으로 빨개진다 — 그런 테스트는 몇 번
    깨지고 나면 아무도 안 보게 되고, 정작 파서가 깨졌을 때도 그냥 숫자를 고쳐
    버린다. 대가는 있다: "이 커밋의 위키가 정확히 이 모양이었다"는 스냅샷 증거는
    포기한다. 그건 커밋된 wiki-graph.html 자체가 대신한다.
    """

    @unittest.skipUnless(_support.REAL_WIKI.is_dir(), "WIKI/ 없음")
    def test_acceptance_invariants(self):
        model = parse.parse_wiki(_support.REAL_WIKI)
        nodes = model["nodes"]
        by_id = {n["id"]: n for n in nodes}

        # 계층 폴더의 .md 파일은 하나도 빠짐없이 노드가 된다. 파서가 파일을
        # 조용히 흘리면(프론트매터 파싱 실패 등) 여기서 잡힌다.
        # rglob 은 parse._tier_pages 와 같은 수집 방식이다 — 지금 계층 폴더는
        # 평평하지만 하위 폴더가 생겨도 둘이 같이 움직여야 한다.
        for tier in parse.TIER_ORDER:
            on_disk = sorted(
                unicodedata.normalize("NFC", p.stem)
                for p in (_support.REAL_WIKI / tier).rglob("*.md"))
            parsed = sorted(n["id"] for n in nodes if n["tier"] == tier)
            self.assertEqual(parsed, on_disk, tier)
        self.assertEqual(len(nodes), sum(
            len(list((_support.REAL_WIKI / t).rglob("*.md"))) for t in parse.TIER_ORDER))

        # 상태·태그는 사전 안의 값만 쓴다(CLAUDE.md 의 동결된 계약).
        for node in nodes:
            self.assertIn(node["status"], parse.STATUS_ORDER, node["id"])
            for tag in node["tags"]:
                self.assertIn(tag, parse.TAG_VOCAB, node["id"])

        # 위키 자체의 건강 지표 — 린트가 강제하는 것과 같은 두 규칙.
        self.assertEqual(model["broken"], [])
        for node in nodes:
            self.assertGreaterEqual(len(node["in"]), 1, node["id"])

        # 허브는 허브다워야 한다. 정확한 개수가 아니라 하한만 본다 — 링크가
        # 늘어나는 건 정상이고, 급감하면 파서가 링크를 못 읽는다는 뜻이다.
        self.assertGreaterEqual(len(by_id["product-ideas"]["out"]), 10)
        self.assertGreaterEqual(len(by_id["live-coding-lecture-assistant"]["out"]), 10)


if __name__ == "__main__":
    unittest.main()
