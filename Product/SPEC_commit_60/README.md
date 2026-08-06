# 실시간 코딩 강의 보조 AI

VS Code에서 강사의 코드와 실행 출력을 LAN으로 방송하고, 학생은 설치나 로그인 없이
브라우저에서 코드·자막·개인화 AI 설명을 보는 실행 가능한 MVP입니다.

## 실행

요구 사항은 Node.js 22.5 이상, npm 10 이상, VS Code 1.85 이상입니다.

```powershell
cd C:\Users\Admin\Desktop\coding-lecture-assistant\Product\SPEC_commit_60
npm.cmd install
npm.cmd start
```

다른 터미널에서 확장을 패키징합니다.

```powershell
npm.cmd run package:extension
code --install-extension .\extension\coding-lecture-instructor-0.1.0.vsix
```

VS Code를 다시 연 뒤 명령 팔레트에서 `Coding Lecture: Start Class`를 실행합니다.
표시되는 학생 주소를 같은 네트워크의 브라우저에서 열면 됩니다. 세션 ID 설정이
비어 있으면 시작할 때마다 `class-YYYYMMDD-001` 형식의 새 ID를 자동 생성합니다.

## 마이크 · 자막

마이크 캡처는 VS Code 안이 아니라 브라우저에서 돌아갑니다. VS Code가 확장 웹뷰에
마이크 권한을 주지 않기 때문입니다(microsoft/vscode#250568). `Start Class` 뒤에
명령 팔레트에서 `Coding Lecture: Open Instructor Console`을 실행하면 강사 콘솔이
브라우저에 열립니다.

**콘솔은 반드시 `http://127.0.0.1:3000/console.html` 로 열어야 합니다.** 브라우저는
HTTPS 또는 loopback 주소에서만 마이크를 허용하므로, LAN IP(`http://10.x.x.x:3000`)로
열면 마이크가 열리지 않습니다. 학생 주소는 LAN IP 그대로 쓰면 됩니다 — 학생 화면은
마이크를 쓰지 않습니다.

## 선택 설정

- 자막: 서버를 시작하기 전에 `DEEPGRAM_API_KEY` 환경 변수를 설정합니다. 키가 없거나
  외부 연결이 실패해도 코드와 실행 출력 방송은 계속 동작합니다. 강사 콘솔의
  `마이크 테스트 (로컬 전용)`는 Deepgram 세션을 열지 않으므로 키 없이도 됩니다.
- 개인화 설명: 학생 화면의 설정 → AI 연결에서 OpenAI-compatible endpoint, model,
  API key를 입력합니다. 키가 없어도 코드와 자막은 계속 볼 수 있습니다.
- 화면: 설정 → 디자인 템플릿에서 4종 테마를 즉시 선택할 수 있습니다.

학생 화면은 읽기 전용이며, `.env`, `.git`, 가상환경, `node_modules` 등 비밀·빌드
경로는 방송 대상에서 제외됩니다.
