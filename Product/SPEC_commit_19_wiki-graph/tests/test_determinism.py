"""§6.4 test_determinism — 같은 입력이면 결과가 바이트 단위로 같아야 한다.

리스크 #3 대응. 이 테스트가 없으면 난수·시각·dict 순회 순서 같은 비결정성이
"위키는 그대로인데 diff 가 생긴다"는 형태로 아주 늦게 발견된다.
"""
import hashlib
import unittest

import _support
from wikigraph import parse, render


def _sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class DeterminismTest(unittest.TestCase):
    def test_render_twice_is_identical(self):
        model = _support.fixture_model()
        first = render.render_html(model)
        second = render.render_html(model)
        self.assertEqual(_sha(first), _sha(second))

    def test_parse_then_render_twice_is_identical(self):
        first = render.render_html(parse.parse_wiki(_support.FIXTURE_WIKI))
        second = render.render_html(parse.parse_wiki(_support.FIXTURE_WIKI))
        self.assertEqual(_sha(first), _sha(second))

    def test_no_clock_or_random_in_build_modules(self):
        """난수·시각 호출 금지를 소스 수준에서 못 박는다(명세 §4.2)."""
        forbidden = ("import random", "import time", "from random", "from time",
                     "datetime.now", "time.time", "uuid")
        for name in ("parse.py", "layout.py", "render.py", "assets.py", "copy_ko.py"):
            source = (_support.PKG_ROOT / "wikigraph" / name).read_text(encoding="utf-8")
            for token in forbidden:
                self.assertNotIn(token, source, name + " 에 " + token)

    def test_model_is_json_serializable(self):
        """§6.3 중간 표현은 JSON 호환이어야 한다 — 다른 렌더러가 재사용한다."""
        import json
        model = _support.fixture_model()
        again = json.loads(json.dumps(model, ensure_ascii=False, sort_keys=True))
        self.assertEqual(again["nodes"][0]["id"], model["nodes"][0]["id"])


if __name__ == "__main__":
    unittest.main()
