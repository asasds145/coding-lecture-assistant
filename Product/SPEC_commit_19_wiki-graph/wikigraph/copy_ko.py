"""§4.6 한국어 설명 문구 — 한 곳에 모은다.

왜 한 파일인가 (리스크 #7): 4번 블록 "지금 이 그림이 말하는 것"은 위키를
과잉 해석할 위험이 가장 큰 곳이다. 그래서 이 파일은 **문장 템플릿에 숫자만
끼우는 규칙**을 지키고, 사람이 이 파일 하나만 열어 검토할 수 있게 한다.
새 해석·새 주장을 여기에 쓰지 않는다 — 위키에 없는 문장은 이 산출물에 없다.

범례(3번 블록)의 상태 정의는 CLAUDE.md 의 `상태:` 수명주기 설명을 그대로
옮긴 것이다. 계약이 바뀌면 여기도 같은 커밋에서 고친다.
"""
from html import escape

POSTER_HREF = "../SPEC_commit_19_architecture-poster/architecture-poster.html"


def _ids(id_list):
    """id 목록을 한국어 문장에 넣을 수 있는 코드 나열로."""
    if not id_list:
        return "없다"
    return ", ".join("<code>" + escape(i) + "</code>" for i in sorted(id_list))


def _n(value):
    return "<strong>" + escape(str(value)) + "</strong>"


def intro(stats):
    """1. 머리말 — 무엇을, 무엇을 근거로, 어느 커밋 기준으로 그렸는가."""
    return [
        "이 그림은 이 저장소의 <code>WIKI/</code> 폴더 하나만 읽어서 그린 것이다. "
        "위키 페이지 " + _n(stats["total"]) + "개를 노드로, 페이지 본문의 "
        "<code>[[링크]]</code>를 엣지로 놓았다. "
        "<code>Source/</code>·<code>SPEC/</code>·<code>Product/</code>는 읽지 않았고, "
        "위키에 적혀 있지 않은 내용은 여기에도 없다.",
        "따라서 이 그림은 <em>팀이 무엇을 합의했는가</em>가 아니라 "
        "<em>위키가 지금 무엇을 담고 있는가</em>를 보여준다. 위키가 "
        "<code>모순</code>·<code>검토중</code>이라고 적어 둔 페이지는 그 상태 그대로 "
        "표시된다 — 그것을 대신 결론 내리는 것은 에이전트의 일이 아니라 사람의 "
        "일이기 때문이다.",
        "기준: 실행 시점 <code>HEAD</code>는 " + _n(stats["base_commit"]) +
        " (기준번호 " + _n(stats["base_number"]) + "), 위키 자체는 "
        "<code>WIKI/_meta/state.json</code> 기준 " + _n(stats["wiki_commit"]) +
        " 커밋까지 반영된 상태다. 두 값이 다르면, 아직 위키에 들어가지 않은 "
        "<code>Source/</code> 문서가 있다는 뜻이다. 위키가 갱신되면 "
        "<code>python3 build_wiki_graph.py</code>를 다시 돌려 이 파일을 새로 만든다.",
    ]


def how_to_read(stats):
    """2. 읽는 법 — 그림의 문법."""
    return [
        "<ul>"
        "<li><strong>세로 위치 = 계층.</strong> 맨 위가 도메인(Domain, 큰 영역의 지도), "
        "가운데가 주제(Topic, 기능·시스템 단위의 허브), 아래가 개념(Concept, 결정·용어 "
        "하나)이다. 계약이 계층을 폴더 중첩이 아니라 값으로 표현하므로, 그림에서도 "
        "계층은 세로 위치로만 나타낸다.</li>"
        "<li><strong>색·테두리 = 상태.</strong> 계층은 이미 세로 위치가 말하고 있으니 "
        "색까지 계층에 쓰면 정보가 겹친다. 그래서 색은 상태에 준다. 아래 범례 참고.</li>"
        "<li><strong>선 = 링크.</strong> 계약은 링크를 “A를 이해하면 B가 달리 보일 때만 "
        "건다”고 정한다. 같이 언급됐다는 이유만으로는 선이 없다. 그러니 선이 굵게 몰린 "
        "곳이 곧 팀이 실제로 얽어 놓은 곳이다.</li>"
        "<li><strong>점선 = 되짚는 링크.</strong> 아래(개념)에서 위(주제·도메인)로, "
        "또는 같은 줄로 가는 링크는 점선이다. 실선만 보면 위에서 아래로 흐르는 뼈대가 "
        "보이고, 점선까지 보면 개념이 어디를 되짚는지가 보인다.</li>"
        "<li><strong>노드에 커서를 올리면</strong> 그 노드에 붙은 선만 진해진다. "
        "누르면 페이지 아래에 상세 카드가 열리고, 카드 안의 링크로 다른 카드로 "
        "타고 다닐 수 있다.</li>"
        "<li><strong>필터는 흐리게 할 뿐 숨기지 않는다.</strong> 좌표가 그대로여야 "
        "“갈라진 곳이 그래프의 어디인가”를 볼 수 있기 때문이다.</li>"
        "</ul>",
    ]


def legend(stats):
    """3. 범례 — 계약(CLAUDE.md)의 정의를 그대로."""
    return [
        "<p>상태 네 가지 (페이지 수명주기):</p>"
        "<ul>"
        "<li><span class=\"swatch swatch--agreed\"></span><strong>합의됨</strong> — "
        "main에 merge된 Source 내용을 그대로 반영한 페이지.</li>"
        "<li><span class=\"swatch swatch--review\"></span><strong>검토중</strong> — "
        "에이전트가 빈틈을 메우려 <em>제안</em>한 내용이 섞인 페이지. 팀 확인 필요.</li>"
        "<li><span class=\"swatch swatch--conflict\"></span><strong>모순</strong> — "
        "상충하는 두 입장이 공존. 합의는 사람이 <code>Source/</code>에서 한다. "
        "그림에서는 좌상단 ⚠ 배지로 표시한다.</li>"
        "<li><span class=\"swatch swatch--archived\"></span><strong>폐기</strong> — "
        "더 이상 유효하지 않지만 이력을 위해 남긴 페이지 (삭제 대신 폐기). 제목에 "
        "취소선이 그어지고, 기본 화면에서는 빠져 있다.</li>"
        "</ul>"
        "<p>계층 세 가지:</p>"
        "<ul>"
        "<li><strong>Domain</strong> — 큰 영역의 지도. 수를 적게 유지한다.</li>"
        "<li><strong>Topic</strong> — 기능·화면·시스템 단위의 허브. 링크 질량은 여기 "
        "모여야 정상이다.</li>"
        "<li><strong>Concept</strong> — 개별 결정·아이디어·용어 하나.</li>"
        "</ul>",
    ]


def what_it_says(stats):
    """4. 지금 이 그림이 말하는 것.

    ★ 이 블록의 규칙: 문장은 고정, 숫자만 빌드 시점 값으로 끼운다.
      위키 내용에 대한 새로운 해석을 지어내지 않는다(명세 §4.6, 리스크 #7).
    """
    top = stats["top_inbound"]
    top1 = top[0] if top else None
    top_topic_count = sum(1 for t in top if t["tier"] == "Topic")
    sentences = []
    sentences.append(
        "위키에는 페이지가 모두 " + _n(stats["total"]) + "개 있고, 그중 "
        + _n(stats["active"]) + "개가 활성, " + _n(stats["archived"]) +
        "개가 폐기 이력이다. 활성 페이지의 계층 분포는 Domain "
        + _n(stats["tier_active"]["Domain"]) + " · Topic "
        + _n(stats["tier_active"]["Topic"]) + " · Concept "
        + _n(stats["tier_active"]["Concept"]) + "이다."
    )
    sentences.append(
        "상태별로는 합의됨 " + _n(stats["status"]["합의됨"]) + " · 검토중 "
        + _n(stats["status"]["검토중"]) + " · 모순 " + _n(stats["status"]["모순"]) +
        " · 폐기 " + _n(stats["status"]["폐기"]) + "이다. 아직 갈라져 있는 페이지는 "
        + _ids(stats["conflict_ids"]) + " " + _n(stats["status"]["모순"]) +
        "개이고, 팀 확인이 필요한 페이지는 " + _ids(stats["review_ids"]) + " "
        + _n(stats["status"]["검토중"]) + "개다."
    )
    sentences.append(
        "링크는 모두 " + _n(stats["edges_total"]) + "개다. 활성 판에 그려지는 것은 "
        + _n(stats["edges_active"]) + "개이고, 나머지 " + _n(stats["edges_dropped"]) +
        "개는 한쪽 끝이 폐기 페이지라 빠졌다."
    )
    if top1 is not None:
        sentences.append(
            "들어오는 링크가 가장 많은 페이지는 <code>" + escape(top1["id"]) + "</code>("
            + _n(top1["count"]) + "개)다. 상위 " + _n(len(top)) + "개 가운데 주제(Topic) "
            "페이지가 " + _n(top_topic_count) + "개인데, 계약은 “링크 질량은 주제 "
            "페이지에 모여야 정상”이라고 정한다."
        )
    sentences.append(
        "깨진 링크는 " + _n(stats["broken"]) + "개다."
    )
    return ["<p>" + s + "</p>" for s in sentences]


def companion(stats):
    """5. 짝 문서 링크.

    파일이 아직 없더라도 링크는 남긴다 — 두 산출물은 같은 커밋 19에서 나온 한
    쌍이고, 링크가 빠지면 둘이 한 쌍이라는 사실이 사라진다(명세 §4.6-5).
    """
    return [
        "이 그림은 <strong>위키가 무엇을 담고 있는가</strong>를 그린 것이다. "
        "여기 담긴 제품이 실제로 어떻게 동작하는지는 짝 산출물인 아키텍처 "
        "포스터에서 본다 → <a href=\"" + POSTER_HREF + "\">"
        "architecture-poster.html</a> "
        "(<code>Product/SPEC_commit_19_architecture-poster/</code>). "
        "두 문서는 같은 커밋에서 나온 한 쌍이라, 한쪽만 보면 절반만 보는 것이다.",
    ]


BLOCKS = [
    ("intro", "이 그림은 무엇인가", intro),
    ("how-to-read", "읽는 법", how_to_read),
    ("legend", "범례", legend),
    ("now", "지금 이 그림이 말하는 것", what_it_says),
    ("companion", "짝 문서", companion),
]


def render_blocks(stats):
    """5블록을 (id, 제목, [HTML 문단]) 순서대로 돌려준다."""
    return [(key, heading, fn(stats)) for key, heading, fn in BLOCKS]
