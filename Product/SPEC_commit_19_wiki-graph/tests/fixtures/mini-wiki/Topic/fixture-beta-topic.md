---
제목: 베타 주제 — 링크 파싱 시험대
계층: Topic
상태: 검토중
태그: [기능, 기술스택]
근거: [Source/fixture-alpha-source.md, Source/fixture-beta-source.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# 베타 주제 — 링크 파싱 시험대

이 문단은 발췌(excerpt) 대상이다. 아래 링크들이 파서의 네 가지 규칙을 한꺼번에
시험한다: 별칭 제거, 중복 제거, 자기 자신 제외, 코드 안 링크 무시.

- 별칭 링크: [[fixture-delta-concept|델타 개념]]
- 같은 대상 재등장(중복 제거되어야 함): [[fixture-delta-concept]]
- 자기 자신(제외되어야 함): [[fixture-beta-topic]]
- 노드가 아닌 대상(깨진 링크로 기록되어야 함): [[fixture-missing-page]]
- 인라인 코드 안의 링크(무시되어야 함): `[[fixture-inline-link]]`
- 마지막 정상 링크: [[fixture-epsilon-concept|엡실론 개념]]

아래 코드 펜스 안의 링크도 무시되어야 한다.

```text
[[fixture-fenced-link]]
```
