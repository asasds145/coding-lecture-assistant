# 강사용 VS Code 확장

이 확장은 HTTP 서버나 학생용 SSE 연결을 내장하지 않는다. 별도로 실행한 수업
서버의 `/ws`에 강사 역할 WebSocket 클라이언트로 접속한다.

## 설정

- `codingLecture.serverUrl`: 수업 서버 주소. `http(s)`도 입력할 수 있으며
  연결할 때 `ws(s)`로 변환한다.
- `codingLecture.sessionId`: 학생과 공유할 수업 ID.
- `codingLecture.accessCode`: 선택적인 가벼운 접속 코드이며 인증 수단은 아니다.
- `codingLecture.throttleMs`: 활성 파일 전문 전송 간격. 기본값은 60ms다.
- `codingLecture.exposeAll`: 비밀이 아닌 숨김·빌드 파일을 공개할 때만 켠다.
  `.env`, `.git`, `.venv`, `node_modules`는 이 설정과 무관하게 계속 차단된다.
- `codingLecture.pythonCommand`: 비워 두면 선택된 Python 인터프리터와 프로젝트
  가상 환경을 차례로 탐지한다.
- `codingLecture.keyterms`: 남아 있지만 더 이상 확장이 쓰지 않는다. 용어 힌트는
  강사 콘솔 화면에서 입력한다.

## 마이크는 왜 확장이 아니라 브라우저에 있나

VS Code는 확장 웹뷰에 마이크를 주지 않는다. 웹뷰 iframe의 permissions-policy에
`microphone`이 없고(`allow="cross-origin-isolated; autoplay; local-network-access;
clipboard-read; clipboard-write"`), Electron 권한 핸들러도 `vscode-webview://`
출처에는 `media`를 허용하지 않는다. 둘 중 하나만 있어도 `getUserMedia`는 실패한다
(microsoft/vscode#250568).

그래서 음성 캡처는 별도 브라우저 페이지 `/console.html`에서 돌고, 그 페이지는
`role=console`로 수업 서버에 붙는다. 이 소켓은 **오디오만** 보낼 수 있다 — 코드
방송과 `session.end` 권한은 확장에 남는다.

`getUserMedia`는 보안 컨텍스트(HTTPS 또는 loopback)에서만 열리므로, 콘솔 주소는
학생용 주소와 달리 LAN IP로 바꾸지 않고 `127.0.0.1`을 유지한다.

## 수업 흐름

1. `Coding Lecture: Start Class`로 서버 연결과 방송을 시작한다.
2. `Copy Student URL`로 학생 URL을 복사한다.
3. 필요하면 파일을 고정하고, 전용 Run 명령으로 Python을 실행한다. `input()`은
   `Live Run` 의사 터미널에서 입력할 수 있다.
4. `Open Instructor Console`로 브라우저에 강사 콘솔을 연다. 여기서 마이크를 고르고,
   `마이크 테스트 (로컬 전용)`으로 레벨만 확인하거나 `캡처 시작`으로 실제 전송을
   시작한다. 테스트는 Deepgram 세션을 열지 않는다(R-STT-4).
5. `End Class`는 `session.end`를 보낸 뒤 연결을 닫는다.

기본 설정에서는 점으로 시작하는 파일·폴더와 `.git`, `.venv`, `venv`,
`node_modules`, 빌드 출력 등이 트리와 스냅샷 모두에서 제외된다. 이 중 명시적
비밀 경로는 `exposeAll`로도 열 수 없다. 학생의 임의
`file.request`는 작업공간 내부의 일반 파일만 응답하며 경로 순회와 심볼릭 링크
탈출을 거부한다.
