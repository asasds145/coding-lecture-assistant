"""wikigraph — WIKI/ 를 자기완결형 HTML 지식 그래프 1장으로 바꾸는 빌드 모듈.

명세: SPEC/SPEC_commit_19_wiki-graph.md
진입점: ../build_wiki_graph.py

표준 라이브러리만 사용한다(명세 §5.1). 외부 패키지를 추가하지 않는 이유는
저장소의 다른 도구(scripts/*.py)가 전부 그렇고, 팀이 `python3` 하나 외에
아무것도 설치하지 않아도 돌아야 하기 때문이다.
"""

__all__ = ["parse", "layout", "render", "assets", "copy_ko"]
