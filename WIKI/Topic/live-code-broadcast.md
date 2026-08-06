---
제목: Live Code Broadcast — 코드 방송 계층
계층: Topic
상태: 합의됨
태그: [기능, 기술스택]
근거: [Source/live-code-broadcast-implementation-overview.md, Source/live-code-broadcast_and_ai-assistant.md, Source/planning-meeting-2-transcript.md, Source/teacher-hosted-class-server.md, Source/instructor-reconnect-and-session-lifecycle.md, Source/run-output-panel-collapse.md, Source/fetch-receiver-binding-failure.md, Source/deepgram_guide.md, Source/student-web-design-templates.md]
생성: 2026-08-05
갱신: 2026-08-06
---

# Live Code Broadcast — 코드 방송 계층

[[live-coding-lecture-assistant|실시간 코딩 강의 보조 AI]]의 두 층 가운데 아래층.
강사의 VS Code 작업 폴더·활성 파일·파이썬 실행 출력을 강의실 LAN으로 학생
브라우저에 중계한다. v0.5.1(`Stream_Lecture` 저장소)에서 검증된 구조를 이어받아
**SPEC_commit_17 구현물(수업 서버 + 확장 + 학생 웹)이 존재하고, 8/6 첫 리허설을
거쳤다.** 리허설이 드러낸 결함 2건은 아래 절에.

## 무엇인가

강사가 VS Code에서 평소처럼 코드를 쓰면, 같은 WiFi의 학생 약 30명이
`http://<강사-IP>:3000`을 열어 각자 화면에서 본다. 설치·로그인·(방송만이라면)
인터넷이 필요 없고, 전부 읽기 전용이다. 프로젝터 곁눈질을 각자 화면으로
대체하는 것이 목적 — 왜 각자 화면이어야 하는가는
[[personalized-explanation|개인화]]에 정리돼 있다.

## 아키텍처 — 수업 서버는 교사 컴퓨터의 프로세스

v0.5.1의 "확장이 곧 서버"(안 A)에서 출발해, 수업 서버의 역할(이벤트 방송,
Deepgram 중계, `sequence` 관리·복구, 저장)을 흡수한 **교사 컴퓨터에서 실행되는
프로세스**로 확정됐다 — 결정 경위와 대가는 [[class-server-hosting|수업 서버
호스팅]]. 실시간 채널은 [[broadcast-transport-choice|WebSocket 통일]]로
합의됐고(v0.5.1의 SSE를 대체), 저장은 SQLite 파일 DB다. 학생 접속은 기존대로
LAN 직결(IP + URL 안내).

기각·보류된 대안과 이유(설계 문서 §3.2):

- **클라우드 HTTPS 웹앱 + 강사 노트북 LAN 직결 (기각)** — 브라우저 규칙 세 개에
  막힌다. ① HTTPS 페이지는 `ws://`/`http://`를 열 수 없다(혼합 콘텐츠, 우회
  불가). ② 사설 IP에는 공인 TLS 인증서가 발급되지 않는다 — 자체 서명은 학생
  30명이 매 수업 보안 경고를 넘겨야 한다. ③ Chrome 142+의 로컬 네트워크 접근
  권한 프롬프트.
- **전부 클라우드 호스팅 (보류, 기각 아님)** — 세션 아카이브 요구가 올라오면
  전환 신호다.

## v0.5.1에서 확정으로 기록된 하위 결정

- **델타가 아니라 파일 전문 스냅샷.** 메시지 하나가 유실돼도 다음 스냅샷이
  화면을 복구한다. 델타는 유실·순서 역전 시 학생 화면이 영구히 어긋난다.
  수업용 파일은 작아 대역폭 논거가 성립하지 않는다. 갱신은 `throttleMs`(기본
  60ms)로 묶는다.
- **mDNS가 아니라 IP + URL 안내** — 학교 네트워크는 멀티캐스트를 자주 막는다.
- **비밀 파일 제외 기본 활성** — `.env`·`.git`·`.venv`·`node_modules`는 목록에도
  안 보이고 전송도 안 된다.
- **오프라인 문법 강조** — highlight.js 내장, CDN 의존 없음.
- ~~SSE 단방향 스트림~~ — 이후 Source에서 갈라졌다가
  [[broadcast-transport-choice|WebSocket 통일]]로 합의되며 대체됐다.

## 기능 현황

v0.5.1: 작업 폴더 전체 방송(탐색기 트리, 생성·삭제 실시간 반영) · Follow
모드(기본 ON, 학생이 다른 파일을 열면 화면 분할) · 고정(Pin) · 파이썬 실행
방송(전용 Run 버튼, `input()` 동작, 인터프리터 자동 탐지) · 학생 UX(줄 번호,
현재 줄, 강사 선택 하이라이트, 출력 콘솔, 접속자 수, 다운로드) · 선택적 접속
코드(인증 아님).

SPEC_commit_17 구현물에서는 여기에 세션 수명주기(`Start Class`/`End Class`,
SQLite 저장), 학생 웹의 자막 패널, 그리고
[[ai-explanation-assistant|AI 설명 도우미]]의 "나만의 설명" 패널이 더해졌다.
자막 패널 뒤의 전사 층은 8/6에 Deepgram으로 확정되고 전체 명세가 생겼다
([[speech-to-text-toolchain|음성 전사]]) — STT 장애가 코드 방송에 영향을 주지
않아야 한다는 격리 요구가 명세에 박혔다. 학생 웹의 배색·폰트는
[[design-template-selection|디자인 템플릿 4종 선택제]]로 학생이 고르게 하되,
리허설을 통과한 3분할 레이아웃은 템플릿과 무관하게 유지하기로 했다.

실행 출력 방송(`runStart`/`output`/`runEnd`)은 방송 기능이면서 동시에
[[ai-explanation-assistant|AI 설명 도우미]]의 컨텍스트 재료다 — 강사가 방금
일으킨 트레이스백은 수업에서 교육 가치가 가장 높은 순간이다.

## 첫 리허설이 드러낸 결함 (8/6)

확장을 VSIX로 설치하고 `Start Class` → `End Class` → 다시 `Start Class`를 누른
첫 리허설에서 결함 2건이 드러났다. 겉증상은 하나(무한 `재연결 중`)지만 뿌리는
둘이고, 수정 제안은 같은 알림 UI 자리를 공유한다:

- [[reconnect-permanent-rejection|재연결 정책]] — 재시도해도 소용없는 영구
  거절(4409/4429)을 close code로 구분하지 않고 무한 재시도하며, 이미 도착한 거절
  사유를 사람에게 보여주지 않는다.
- [[session-id-lifecycle|세션 ID 수명]] — ID는 1회용인데 기본값은 고정 문자열
  `classroom`이라, 정상 사용만으로 다음 수업을 영원히 시작할 수 없게 된다.

## 평문 HTTP의 대가

평문 origin은 브라우저의 보안 컨텍스트가 아니므로:

- `navigator.clipboard`를 쓸 수 없다 — 복사 기능은 `document.execCommand('copy')`
  같은 대안으로 구현해야 하며, 학생들이 실제 쓰는 브라우저에서 테스트가 필요하다.
- WebGPU가 없다 → **브라우저 내 로컬 LLM(WebLLM) 경로는 기각.** 모델 크기(0.7~4GB)
  와 품질 문제까지 겹친다.
- 다운로드는 영향 없다.

## 구현 교훈

- [[selection-restore-pattern|재렌더링 선택 복원 패턴]] — 전문 스냅샷 동기화의
  부작용(학생 드래그 선택 소멸)을 문자 오프셋 저장/복원으로 해결한 기록.
- [[builtin-method-receiver-binding|내장 메서드 수신자 바인딩]] — 학생 웹 LLM
  어댑터에서 `fetch`를 값으로 떼어내 생긴 "AI 연결 실패". DI 기본값이 테스트
  사각지대가 된다는 일반 교훈 포함.
- [[run-output-panel-layout|실행 출력 패널 레이아웃]] — `display: none`과 그리드
  자동 배치가 겹친 레이아웃 붕괴. 분할선·접기 설계, 그리고 jsdom으로는 못 잡는
  회귀라는 테스트 교훈.

## 알려진 한계와 배포 함정

비활성 파일은 정적 스냅샷 · 완전 읽기 전용 · 접속 코드는 인증이 아님 · 큰 파일에
전문 전송은 낭비(델타 보류는 의도적). 배포: Windows 방화벽 공용 네트워크 허용,
VPN/다중 NIC의 엉뚱한 IP 안내, WiFi 클라이언트 격리(격리 네트워크에서는 접근
자체가 불가 — 핫스팟이나 전용 공유기).
