---
name: wiki-ask
description: 위키를 근거로 질문에 답한다 (읽기 전용 Responder)
---

<!-- 생성물 — 고치지 말 것. 원본: .claude/commands/wiki-ask.md · 생성기: scripts/sync_codex_assets.py -->

질문: (사용자가 이 스킬을 부르며 함께 준 인자 <질문> — 없으면 사용자에게 되묻는다)

wiki-responder 서브에이전트에게 위 질문을 그대로 전달해 답을 받아라.
네가 직접 위키를 뒤져서 답하지 말 것 — 응답자 컨텍스트를 분리해 본 세션을
가볍게 유지하는 것이 목적이다. 답이 돌아오면 인용된 페이지 경로를 유지한 채
사용자에게 전달한다.
