from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PRESENTATION = ROOT / "presentation" / "index.html"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def main() -> None:
    require(PRESENTATION.exists(), "presentation/index.html이 없습니다.")
    html = PRESENTATION.read_text(encoding="utf-8")

    require(html.count('class="slide') == 4, "슬라이드는 정확히 4장이어야 합니다.")
    for number in range(1, 5):
        require(f'data-slide="{number}"' in html, f"{number}장 식별자가 없습니다.")

    required_copy = (
        "코드 설명의 범위는 어디까지?",
        "왜 한 줄 기준이 아닌가",
        "문장 → 블록 → 함수 → 파일",
        "작게 시작하고, 필요할 때 깊게",
        "const message =",
        "let width = 10; let height = 20;",
        "score >= 80",
    )
    for text in required_copy:
        require(text in html, f"필수 문구가 없습니다: {text}")

    require("<link " not in html, "외부 스타일시트를 사용하면 안 됩니다.")
    require("<script src=" not in html, "외부 스크립트를 사용하면 안 됩니다.")

    interaction_fragments = (
        'id="prev-slide"',
        'id="next-slide"',
        'id="fullscreen"',
        'id="progress-bar"',
        'id="slide-counter"',
        "function showSlide(index)",
        "function moveSlide(delta)",
        "function toggleFullscreen()",
        'event.key === "ArrowRight"',
        'event.key === "ArrowLeft"',
        'event.key === " "',
        "@media (max-width: 760px)",
        "prefers-reduced-motion: reduce",
    )
    for fragment in interaction_fragments:
        require(fragment in html, f"발표 동작 요소가 없습니다: {fragment}")

    print("presentation validation: PASS")


if __name__ == "__main__":
    main()
