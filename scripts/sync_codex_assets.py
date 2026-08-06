#!/usr/bin/env python3
"""Codex 자산 동기화 — .claude/ 의 명령·서브에이전트를 Codex가 읽는 형태로 생성한다.

Codex는 `.claude/` 를 아예 읽지 않는다(codex 0.146.0 실측: 프로젝트 스킬은
`.agents/skills/` 와 `.codex/skills/` 만 스캔하고 `.claude/` 는 무시한다).
Claude Code 쪽도 `.agents/` 를 읽어주지 않기로 확정됐다. 그래서 두 도구가 한
폴더를 같이 읽는 길은 없고, CLAUDE.md ↔ AGENTS.md 와 같은 방식 — 원본은 하나,
사본은 생성물, 갈라짐은 린트가 강제 — 을 그대로 쓴다.

다만 AGENTS.md와 달리 `cp` 로 끝나지 않는다. 포맷이 서로 다르기 때문이다:

  .claude/commands/<name>.md → .agents/skills/<name>/SKILL.md
      슬래시 명령은 frontmatter에 `name:` 이 없어도 되지만 스킬은 필수고,
      스킬에는 `$ARGUMENTS` 치환 기능이 없다.
  .claude/agents/<name>.md   → .codex/agents/<name>.toml
      Claude 서브에이전트는 마크다운 본문이 곧 시스템 프롬프트지만, Codex
      커스텀 에이전트는 TOML `developer_instructions` 키의 값이다.

즉 이 스크립트는 복사기가 아니라 변환기다. 변환 규칙을 사람 머리에 두면 매번
조금씩 달라지므로 코드에 둔다. 생성물은 사람이 고치지 않는다 — 고쳐도 다음
실행에서 덮어써지고, `--check` 가 빌드에서 갈라짐을 잡는다.

사용법:
    python3 scripts/sync_codex_assets.py            # 생성(덮어쓰기)
    python3 scripts/sync_codex_assets.py --check    # 갈라졌으면 실패

표준 라이브러리만 사용한다(팀원 머신에 의존성 설치를 요구하지 않기 위해).
"""
import re
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CMD_SRC = ROOT / ".claude" / "commands"     # 원본 — 슬래시 명령
AGENT_SRC = ROOT / ".claude" / "agents"     # 원본 — 서브에이전트
SKILL_OUT = ROOT / ".agents" / "skills"     # 생성물 — Codex 스킬
AGENT_OUT = ROOT / ".codex" / "agents"      # 생성물 — Codex 커스텀 에이전트
FIX = "python3 scripts/sync_codex_assets.py"

# `tools:` 가 이 집합 안에만 있으면 읽기 전용 에이전트로 본다. Codex 커스텀
# 에이전트에는 도구 화이트리스트가 없어서, 권한 제한 의도를 옮길 수 있는 가장
# 가까운 수단이 샌드박스 모드다 — 동등한 보장은 아니라는 점을 알고 쓴다.
READ_ONLY_TOOLS = {"Read", "Grep", "Glob", "WebFetch", "WebSearch", "NotebookRead"}

BANNER_MD = "<!-- 생성물 — 고치지 말 것. 원본: {src} · 생성기: scripts/sync_codex_assets.py -->"
BANNER_TOML = "# 생성물 — 고치지 말 것. 원본: {src} · 생성기: scripts/sync_codex_assets.py"

ERRORS = []
WARNINGS = []


def split_frontmatter(text):
    """('---' 블록 내용, 본문) 또는 frontmatter가 없으면 (None, 원문)."""
    if not text.startswith("---\n"):
        return None, text
    end = text.find("\n---\n", 3)
    if end == -1:
        return None, text
    return text[4:end + 1], text[end + 5:]


def fm_scalar(fm_text, key):
    m = re.search(rf"^{re.escape(key)}\s*:\s*(.*)$", fm_text, re.MULTILINE)
    return m.group(1).strip() if m else ""


def toml_basic(value):
    """TOML 기본 문자열 리터럴. name·description 처럼 한 줄짜리 값에만 쓴다."""
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def skill_from_command(path):
    """슬래시 명령 1개 → (출력 경로, SKILL.md 내용)."""
    rel = path.relative_to(ROOT).as_posix()
    fm, body = split_frontmatter(path.read_text(encoding="utf-8"))
    if fm is None:
        ERRORS.append(f"{rel}: 맨 위 frontmatter(--- 블록)가 없음")
        return None
    description = fm_scalar(fm, "description")
    if not description:
        ERRORS.append(
            f"{rel}: frontmatter 'description:' 이 필요하다 — "
            "Codex는 이 한 줄로 스킬을 언제 쓸지 정한다"
        )
        return None

    # $ARGUMENTS 는 Claude Code가 슬래시 명령에서 치환해 주는 자리표시자다. 스킬에는
    # 같은 기능이 없으므로 모델이 읽고 스스로 채우도록 문장으로 바꾼다. 자리표시자를
    # 그대로 두면 Codex가 '$ARGUMENTS' 라는 리터럴을 질문으로 착각한다.
    hint = fm_scalar(fm, "argument-hint")
    filler = "(사용자가 이 스킬을 부르며 함께 준 인자"
    if hint:
        filler += f" {hint}"
    filler += " — 없으면 사용자에게 되묻는다)"

    name = path.stem
    content = (
        "---\n"
        f"name: {name}\n"
        f"description: {description}\n"
        "---\n\n"
        + BANNER_MD.format(src=rel) + "\n\n"
        + body.replace("$ARGUMENTS", filler).lstrip("\n")
    )
    return SKILL_OUT / name / "SKILL.md", content


def agent_from_subagent(path):
    """서브에이전트 1개 → (출력 경로, TOML 내용)."""
    rel = path.relative_to(ROOT).as_posix()
    fm, body = split_frontmatter(path.read_text(encoding="utf-8"))
    if fm is None:
        ERRORS.append(f"{rel}: 맨 위 frontmatter(--- 블록)가 없음")
        return None
    name = fm_scalar(fm, "name") or path.stem
    description = fm_scalar(fm, "description")
    if not description:
        ERRORS.append(f"{rel}: frontmatter 'description:' 누락 — Codex가 이 값으로 에이전트를 고른다")
        return None

    instructions = body.strip("\n")
    if not instructions:
        ERRORS.append(f"{rel}: 본문이 비어 있음 — 본문이 곧 에이전트의 지시문이다")
        return None
    # 여러 줄 지시문은 TOML 리터럴 문자열(''')로 감싼다 — 백슬래시·따옴표가 섞인
    # 한국어 지시문을 이스케이프 없이 그대로 옮길 수 있는 유일한 꼴이기 때문이다.
    if "'''" in instructions:
        ERRORS.append(f"{rel}: 본문에 ''' 가 있어 TOML 리터럴 문자열로 감쌀 수 없다")
        return None

    lines = [
        BANNER_TOML.format(src=rel),
        f"name = {toml_basic(name)}",
        f"description = {toml_basic(description)}",
    ]
    tools = [t.strip() for t in fm_scalar(fm, "tools").split(",") if t.strip()]
    if tools and set(tools) <= READ_ONLY_TOOLS:
        lines.append('sandbox_mode = "read-only"')
    elif tools:
        WARNINGS.append(
            f"{rel}: tools({', '.join(tools)})에 쓰기 도구가 섞여 있어 "
            "sandbox_mode 를 옮기지 않았다 — Codex 쪽 에이전트는 파일을 고칠 수 있다"
        )
    lines += ["developer_instructions = '''", instructions, "'''"]
    return AGENT_OUT / f"{name}.toml", "\n".join(lines) + "\n"


def build():
    """{출력 경로: 내용} 전체를 만든다. 생성기 자신이 유일한 소유자다."""
    wanted = {}
    for src, convert in ((CMD_SRC, skill_from_command), (AGENT_SRC, agent_from_subagent)):
        if not src.is_dir():
            continue
        for path in sorted(src.glob("*.md")):
            made = convert(path)
            if made is None:
                continue
            out_path, content = made
            if out_path in wanted:
                ERRORS.append(f"{path.relative_to(ROOT)}: 출력 경로 충돌 — {out_path.relative_to(ROOT)}")
                continue
            wanted[out_path] = content

    # 만들자마자 파싱해 본다. 깨진 TOML을 Codex는 에러 없이 그냥 무시하기 때문에,
    # 여기서 안 잡으면 "에이전트가 왜 안 뜨지"로 나중에 비싸게 발견된다.
    for out_path, content in wanted.items():
        if out_path.suffix != ".toml":
            continue
        try:
            data = tomllib.loads(content)
        except tomllib.TOMLDecodeError as exc:
            ERRORS.append(f"{out_path.relative_to(ROOT)}: 생성한 TOML이 파싱되지 않음 — {exc}")
            continue
        missing = [k for k in ("name", "description", "developer_instructions") if not data.get(k)]
        if missing:
            ERRORS.append(f"{out_path.relative_to(ROOT)}: 필수 키 누락 {missing}")
    return wanted


def existing_outputs():
    found = []
    for out_dir in (SKILL_OUT, AGENT_OUT):
        if out_dir.is_dir():
            found += [p for p in out_dir.rglob("*") if p.is_file()]
    return set(found)


def fail(lines):
    print("== Codex 자산 동기화 실패 ==")
    for line in lines:
        print(" -", line)
    print(f" - 고치는 법: {FIX}")
    sys.exit(1)


def main():
    check_only = "--check" in sys.argv[1:]
    wanted = build()
    if ERRORS:
        fail(ERRORS)

    stale = existing_outputs() - set(wanted)

    if check_only:
        problems = []
        for path, content in sorted(wanted.items()):
            rel = path.relative_to(ROOT)
            if not path.is_file():
                problems.append(f"{rel}: 생성물이 없음")
            elif path.read_bytes() != content.encode("utf-8"):
                problems.append(f"{rel}: 원본과 갈라짐 — 생성물을 직접 고쳤거나 원본이 바뀌었다")
        for path in sorted(stale):
            problems.append(f"{path.relative_to(ROOT)}: 원본이 없는 생성물 — 지워야 한다")
        if problems:
            fail(problems)
        for w in WARNINGS:
            print("경고:", w)
        print(f"Codex 자산 동기화 통과 — 생성물 {len(wanted)}개가 .claude/ 원본과 일치")
        return

    for path, content in sorted(wanted.items()):
        path.parent.mkdir(parents=True, exist_ok=True)
        # write_text() translates newlines to CRLF on Windows, while --check
        # compares exact UTF-8 bytes. Generated assets are repository files, so
        # keep their byte representation stable on every platform.
        path.write_bytes(content.encode("utf-8"))
        print(f"생성: {path.relative_to(ROOT)}")
    for path in sorted(stale):
        path.unlink()
        print(f"삭제(원본 없음): {path.relative_to(ROOT)}")
    # 원본이 사라져 빈 껍데기만 남은 스킬 폴더도 함께 치운다
    for out_dir in (SKILL_OUT, AGENT_OUT):
        if not out_dir.is_dir():
            continue
        for path in sorted(out_dir.rglob("*"), reverse=True):
            if path.is_dir() and not any(path.iterdir()):
                path.rmdir()
                print(f"삭제(빈 폴더): {path.relative_to(ROOT)}")
    for w in WARNINGS:
        print("경고:", w)


if __name__ == "__main__":
    main()
