#!/usr/bin/env python3
"""AGENTS 동기화 린트 — CLAUDE.md와 AGENTS.md가 같은 내용인지 검사한다.

Claude Code는 CLAUDE.md를, Codex 등 다른 에이전트는 AGENTS.md를 읽는다. 어느
도구로 작업하든 같은 계약을 받게 하려고 같은 문서를 두 이름으로 두되, 원본은
CLAUDE.md 하나로 정하고 AGENTS.md는 그 사본으로 관리한다.

사람이 한쪽만 고치면 에이전트마다 다른 규칙을 따르게 되는데, 이건 아무 에러도
없이 조용히 갈라져서 사람 눈으로는 발견되지 않는다 → 스크립트가 강제한다.

비교는 바이트 단위다. 줄바꿈·공백 차이도 실패로 본다 — `cp`로 만든 사본이면
언제나 통과하므로, 통과 못 한다는 건 누군가 사본을 직접 고쳤다는 뜻이기 때문이다
(내용만 비교하면 CRLF로 저장된 사본을 놓치고, 그 사본은 diff에서 전체 파일이
바뀐 것처럼 보여 진짜 규칙 변경을 가린다).

표준 라이브러리만 사용한다(팀원 머신에 의존성 설치를 요구하지 않기 위해).
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = ROOT / "CLAUDE.md"   # 원본 — 규칙은 여기서만 고친다
MIRROR = ROOT / "AGENTS.md"   # 사본 — cp로만 갱신한다
FIX = "cp CLAUDE.md AGENTS.md"


def first_diff_line(origin_text, mirror_text):
    """두 텍스트가 처음 갈라지는 줄 번호(1부터). 사람이 바로 찾아갈 수 있게."""
    a = origin_text.splitlines()
    b = mirror_text.splitlines()
    for i, (x, y) in enumerate(zip(a, b), start=1):
        if x != y:
            return i
    # 앞부분이 전부 같다면 한쪽이 더 길다는 뜻 — 짧은 쪽이 끝난 다음 줄이 첫 차이
    return min(len(a), len(b)) + 1


def fail(lines):
    print("== AGENTS 동기화 린트 실패 ==")
    for line in lines:
        print(" -", line)
    print(f" - 고치는 법: {FIX}")
    sys.exit(1)


def main():
    missing = [p.name for p in (ORIGIN, MIRROR) if not p.is_file()]
    if missing:
        fail([f"{name} 가 없음 — 두 파일 모두 있어야 한다" for name in missing])

    origin_bytes = ORIGIN.read_bytes()
    mirror_bytes = MIRROR.read_bytes()
    if origin_bytes == mirror_bytes:
        print(f"AGENTS 동기화 린트 통과 — AGENTS.md == CLAUDE.md ({len(origin_bytes)} bytes)")
        return

    # errors="replace": 사본이 다른 인코딩으로 저장됐어도 린트가 죽지 않고 보고해야 한다
    line_no = first_diff_line(
        origin_bytes.decode("utf-8", errors="replace"),
        mirror_bytes.decode("utf-8", errors="replace"),
    )
    fail([
        f"AGENTS.md 가 CLAUDE.md와 다름 (첫 차이: {line_no}번째 줄)",
        "원본은 CLAUDE.md 하나다 — 규칙을 바꿨다면 CLAUDE.md를 고친 뒤 사본을 다시 만든다",
    ])


if __name__ == "__main__":
    main()
