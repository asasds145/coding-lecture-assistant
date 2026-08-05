"""테스트 공용 도우미.

`python3 -m unittest discover Product/SPEC_commit_19_wiki-graph/tests` 로 돌리면
discover 가 tests/ 를 sys.path 에 넣어 준다. 정작 필요한 것은 그 **부모**
(wikigraph 패키지가 있는 폴더)라서 여기서 한 번만 넣는다.

파일 이름이 test 로 시작하지 않으므로 discover 가 테스트로 수집하지 않는다.
"""
import contextlib
import shutil
import sys
import tempfile
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
PKG_ROOT = TESTS_DIR.parent
if str(PKG_ROOT) not in sys.path:
    sys.path.insert(0, str(PKG_ROOT))

FIXTURE_WIKI = TESTS_DIR / "fixtures" / "mini-wiki"
REPO_ROOT = PKG_ROOT.parent.parent
REAL_WIKI = REPO_ROOT / "WIKI"

# fixtures/ 안에 Index.md 를 두지 못하는 이유:
# verify_wiki.py 가 저장소 전체에서 마크다운 basename 중복을 에러로 잡는데
# WIKI/Index.md 가 이미 'Index' 를 쓰고 있다. 색인이 필요한 테스트는 임시
# 폴더에 위키를 복사한 뒤 Index.md 를 거기서 만든다.
INDEX_BODY = """# 색인

## 도메인

- [[fixture-alpha-domain]]

## 주제

- [[fixture-beta-topic]]
"""


def fixture_model():
    """색인 없는 최소 위키 모델 (노드 5개)."""
    from wikigraph import parse
    return parse.parse_wiki(FIXTURE_WIKI)


@contextlib.contextmanager
def fixture_wiki_with_index(body=INDEX_BODY):
    """Index.md 가 있는 최소 위키를 임시 폴더에 만든다."""
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "WIKI"
        shutil.copytree(FIXTURE_WIKI, root)
        root.joinpath("Index.md").write_text(body, encoding="utf-8")
        yield root
