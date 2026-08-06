# 실시간 코딩 강의 보조 AI

강사가 VS Code에서 평소처럼 라이브 코딩을 하면, 학생은 브라우저에서 코드와 실행 결과를 실시간으로 확인하고 자신의 수준에 맞는 AI 설명을 받을 수 있는 코딩 수업 보조 시스템입니다.

코드 변경, 실행 결과, 강사의 확정 발화를 하나의 수업 타임라인으로 연결하여 학생이 질문을 작성하기 전에 필요한 설명을 먼저 제공합니다.


## 한 줄 소개

> 질문을 준비하는 동안 수업을 놓치지 않도록, 코드 맥락과 강사 발화를 기반으로 학생별 설명을 먼저 제공하는 실시간 코딩 강의 보조 시스템

이 프로젝트의 핵심은 단순히 **질문에 답하는 AI**가 아니라, 학생이 이해를 놓칠 가능성이 있는 시점에 **설명을 먼저 제공하는 AI**입니다.

모든 학생은 동일한 강사의 코드와 실행 결과를 보지만, AI 설명은 학생의 수준과 학습 선호에 따라 개인화됩니다.

---

## 해결하려는 문제

라이브 코딩 수업에서는 다음과 같은 문제가 반복됩니다.

* 학생이 질문을 정리하는 동안 강의가 계속 진행됩니다.
* 코드, 실행 결과, 강사의 설명이 서로 분리되어 맥락을 놓치기 쉽습니다.
* 같은 설명을 들어도 학생마다 이해 수준과 필요한 배경지식이 다릅니다.
* 한 번 흐름을 놓친 학생은 이후 코드까지 연속해서 이해하기 어려워집니다.

이 프로젝트는 강사의 코드 변경, 실행 출력, 음성 전사를 하나의 시간순 흐름으로 묶고 학생별 AI 설명을 제공하여 수업을 다시 따라갈 수 있는 **학습 복구 레일**을 만듭니다.

---

## 핵심 설계 원칙

### 공통 수업 원본 유지

강사의 코드, 실행 결과, 확정 발화는 모든 학생에게 동일한 수업 원본으로 전달합니다.

### 학생별 설명 개인화

학생 프로필과 최근 학습 맥락을 반영하여 같은 코드에 대해서도 서로 다른 난이도의 설명을 생성합니다.

### 로컬 우선 구조

수업 서버와 데이터베이스는 강사 PC에서 실행하며, 학생은 같은 네트워크에서 브라우저로 접속합니다.

코드 방송 자체는 로컬 네트워크에서 동작하고, STT와 LLM 기능을 사용할 때만 외부 API 연결이 필요합니다.

### 음성 비저장

강사의 원본 음성은 영구 저장하지 않습니다. 전사 처리에 사용된 오디오 데이터와 임시 버퍼는 텍스트 변환 후 폐기합니다.

확정된 전사 텍스트만 로컬 데이터베이스에 저장합니다.

### 재접속 복구

학생이 일시적으로 연결을 잃더라도 이벤트 순서와 현재 코드 스냅샷을 기준으로 수업 화면을 복구합니다.

---

## 프로젝트 상태

| 영역          | 현재 상태                                 | 기준 문서                                            |
| ----------- | ------------------------------------- | ------------------------------------------------ |
| 코드 방송       | 기존 구현 자산 존재, 수업 서버 구조로 통합 진행          | `SPEC/SPEC_commit_17.md`                         |
| 로컬 수업 서버    | 구조 및 데이터 흐름 설계 완료                     | `SPEC/SPEC_commit_17.md`                         |
| 음성 전사       | Deepgram Nova-3 1차 후보, 실제 강의 환경 실측 필요 | `Source/deepgram-stt-comparison.md`              |
| 무음 기반 발화 확정 | 기본 5초 무음 기준 설계                        | 음성 전사 설계 문서                                      |
| 전사 텍스트 저장   | 로컬 DB 저장 및 재접속 유지 구조 설계               | 음성 전사 설계 문서                                      |
| AI 설명 패널    | 학생별 개인화 구조 설계 완료                      | `Source/live-code-broadcast_and_ai-assistant.md` |
| 세션 종료 검증    | MVP 기준 세션 종료 시 1회 실행                  | `SPEC/SPEC_commit_17.md`                         |
| 위키 시각화      | 커밋 기반 지식 그래프 산출물 존재                   | `SPEC/SPEC_commit_19_wiki-graph.md`              |

---

## 사용 흐름

![실시간 코딩 강의 전달 흐름](./assets/readme1/realtime-lecture-flow@2x.png)
----

### 강사

1. 강사 PC에서 로컬 수업 서버를 실행합니다.
2. VS Code 확장에서 수업 서버 주소를 설정합니다.
3. 사용할 마이크를 선택합니다.
4. 필요한 경우 STT API 키를 입력합니다.
5. `Coding Lecture: Start Class` 명령으로 수업을 시작합니다.
6. 평소처럼 VS Code에서 코드를 작성하고 실행합니다.
7. 수업이 끝나면 `수업 종료`를 선택합니다.

### 학생

1. 강사가 제공한 수업 접속 주소를 브라우저에서 엽니다.
2. 필요한 경우 수업 접속 코드를 입력합니다.
3. 강사의 코드와 실행 결과를 읽기 전용으로 확인합니다.
4. 자신의 학습 수준과 설명 선호도를 설정합니다.
5. 코드와 강사 발화를 기반으로 생성된 AI 설명을 확인합니다.
6. 연결이 끊겼다가 다시 접속해도 저장된 전사와 현재 코드 상태를 복구합니다.

---

## 핵심 기능

### 1. 실시간 코드 방송

* 강사의 작업 폴더 트리와 활성 파일을 학생 화면에 전달합니다.
* 현재 선택 영역과 커서 위치를 학생 화면에 표시합니다.
* 터미널 및 코드 실행 결과를 실시간으로 전달합니다.
* 학생 화면에서는 코드를 수정할 수 없는 읽기 전용 모드를 사용합니다.
* 별도의 학생 프로그램 설치 없이 브라우저에서 접속합니다.
* `.env`, `.git`, `.venv`, `node_modules` 등 비밀 정보나 불필요한 파일은 기본 전송 대상에서 제외합니다.
* 파일 크기 제한과 경로 허용 규칙을 적용하여 의도하지 않은 파일 전송을 방지합니다.
* 재접속 시 `sessionId`, `sequence`, `timestamp`를 기준으로 누락 이벤트를 복구합니다.
* 이벤트만으로 복구할 수 없는 경우 `file.snapshot`을 다시 전송합니다.

### 2. 강사 음성 전사

* 강사 음성은 학생 수와 관계없이 수업당 하나의 스트림으로만 전사합니다.
* 강사는 수업 시작 전에 사용할 마이크를 선택할 수 있습니다.
* 실시간 임시 자막과 확정 발화를 구분합니다.
* 음성이 일정 시간 멈추면 해당 발화를 자동으로 확정합니다.
* 기본 무음 기준은 5초이며, 이후 설정값으로 분리할 수 있습니다.
* 확정된 발화는 당시 코드 버전 및 이벤트 순서와 연결하여 저장합니다.
* 확정 전사 텍스트는 로컬 SQLite 데이터베이스에 저장합니다.
* 학생이 재접속해도 이전 확정 전사 내용을 다시 불러옵니다.
* 원본 음성과 전사 처리용 임시 오디오 버퍼는 저장하지 않습니다.
* 자막은 학생 화면에서 선택적으로 표시할 수 있으며 기본값은 꺼짐입니다.

### 3. 개인화된 AI 설명 패널

* 설명 대상은 한 줄이 아니라 완성된 문장, 표현식 또는 작은 코드 블록을 기준으로 합니다.
* 코드 입력이 멈춘 후 약 1.5초의 디바운스를 적용합니다.
* 코드가 문법적으로 파싱 가능한 상태일 때 설명 생성을 요청합니다.
* 학생 프로필, 프로젝트 구조, 최근 설명, 실행 출력, 확정 발화를 조합하여 프롬프트를 구성합니다.
* 설명은 파일별로 분리하지 않고 하나의 시간순 피드에 표시합니다.
* 같은 코드에 대해서도 학생 수준에 따라 설명 난이도를 다르게 생성합니다.
* 이전 설명을 반복하지 않도록 최근 설명 기록을 프롬프트에 포함합니다.

MVP에서는 학생이 자신의 LLM API 키를 입력하는 BYOK 방식을 사용합니다.

API 키는 다음 원칙으로 처리합니다.

* 수업 서버로 전송하지 않습니다.
* 로그나 오류 메시지에 출력하지 않습니다.
* 화면에서는 마스킹하여 표시합니다.
* 기본적으로 `localStorage`에 영구 저장하지 않습니다.
* 가능하면 브라우저 메모리 또는 `sessionStorage`에서만 유지합니다.
* 페이지를 닫을 때 키를 삭제할 수 있는 기능을 제공합니다.

### 4. 세션 종료 요약과 검증

* 강사가 `수업 종료`를 선택하면 `session.ended` 이벤트를 발생시킵니다.
* 전체 코드 변경과 실행 결과, 확정 발화를 기반으로 수업 내용을 요약합니다.
* MVP에서는 AI 설명이 생성될 때마다 검증하지 않습니다.
* 설명 검증은 세션 종료 시 정확히 한 번 실행합니다.
* 잘못되거나 오해의 가능성이 있는 설명을 종료 요약에 표시합니다.
* AST 기반의 설명 단위별 전면 검증은 이후 확장 기능으로 남겨둡니다.

---

## 전체 아키텍처

```text
강사 PC
│
├─ VS Code 확장
│   ├─ 작업 폴더와 활성 파일
│   ├─ 코드 변경 이벤트
│   ├─ 선택 영역과 현재 줄
│   └─ 실행 출력
│
├─ 강사 마이크
│   └─ 실시간 오디오 스트림
│
└─ 로컬 수업 서버 + SQLite
    ├─ WebSocket 수업 이벤트 방송
    ├─ 이벤트 sequence 관리
    ├─ 코드 스냅샷 및 재접속 복구
    ├─ STT API 연결
    ├─ 5초 무음 기반 발화 확정
    ├─ 확정 전사 텍스트 저장
    └─ 원본 오디오 버퍼 폐기
             │
             ├──────── Deepgram STT API
             │
             ▼
       학생 브라우저
       ├─ 읽기 전용 코드 화면
       ├─ 실행 결과
       ├─ 선택형 자막
       ├─ 시간순 AI 설명 피드
       ├─ 학생 프로필 localStorage
       └─ 학생별 BYOK LLM 호출
                        │
                        └──────── LLM API
```

### 네트워크 구분

| 기능            | 네트워크 요구사항                   |
| ------------- | --------------------------- |
| 코드 및 실행 결과 방송 | 강사와 학생이 동일한 로컬 네트워크에 접속     |
| 재접속 복구        | 로컬 수업 서버 연결 필요              |
| 음성 전사         | STT 외부 API 인터넷 연결 필요        |
| AI 설명         | 학생 브라우저에서 LLM API 인터넷 연결 필요 |

---

## 데이터 저장 정책

| 데이터          | 저장 여부                | 저장 위치                        | 용도             |
| ------------ | -------------------- | ---------------------------- | -------------- |
| 원본 마이크 음성    | 저장하지 않음              | 없음                           | 실시간 전사 처리 후 폐기 |
| 임시 전사        | 영구 저장하지 않음           | 메모리                          | 실시간 자막 표시      |
| 확정 전사        | 저장                   | 로컬 SQLite                    | 재접속 복구 및 AI 설명 |
| 코드 이벤트       | 세션 복구에 필요한 범위 저장     | 로컬 서버                        | 코드 상태 복구       |
| 파일 스냅샷       | 필요 시 저장              | 로컬 서버                        | 최초 접속 및 재접속 복구 |
| 학생 프로필       | 저장                   | 학생 브라우저 `localStorage`       | 설명 개인화         |
| 학생 LLM API 키 | 영구 저장하지 않는 것을 원칙으로 함 | 브라우저 메모리 또는 `sessionStorage` | 학생별 AI 호출      |

---

## 수업 이벤트 어휘

| 이벤트                   | 의미                         |
| --------------------- | -------------------------- |
| `transcript.partial`  | 수정될 수 있는 실시간 임시 자막         |
| `transcript.final`    | 저장 및 AI 호출에 사용하는 확정 발화     |
| `code.patch`          | 코드 변경 이벤트                  |
| `code.unit.completed` | 완성된 문장, 블록 또는 함수 단위        |
| `file.snapshot`       | 최초 접속 및 재접속 복구용 현재 코드      |
| `session.ended`       | 강사가 수업 종료를 선택했을 때 발생하는 이벤트 |

모든 수업 이벤트에는 가능한 범위에서 다음 메타데이터를 포함합니다.

```json
{
  "sessionId": "classroom-session-id",
  "sequence": 1024,
  "timestamp": "2026-08-06T03:15:30.000Z"
}
```

`sequence`는 이벤트 누락과 순서 뒤바뀜을 확인하는 기준으로 사용합니다.

---

## 기술 스택

### Knowledge Pipeline

<p>
  <img src="https://img.shields.io/badge/Obsidian-7C3AED?style=for-the-badge&logo=obsidian&logoColor=white" alt="Obsidian badge" />
  <img src="https://img.shields.io/badge/Markdown-000000?style=for-the-badge&logo=markdown&logoColor=white" alt="Markdown badge" />
  <img src="https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white" alt="Git badge" />
  <img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub badge" />
  <img src="https://img.shields.io/badge/Mermaid-FF3670?style=for-the-badge&logo=mermaid&logoColor=white" alt="Mermaid badge" />
</p>

`Source/` 문서를 단일 진실 공급원으로 사용하며, 파이프라인이 `WIKI/`와 `SPEC/` 산출물을 생성합니다.

위키 그래프는 문서 사이의 링크, 상태, 계층을 시각화하여 합의된 내용과 추가 검토가 필요한 내용을 구분합니다.

### Realtime Lecture Delivery

<p>
  <img src="https://img.shields.io/badge/VS%20Code-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white" alt="VS Code badge" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js badge" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111111" alt="JavaScript badge" />
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5 badge" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3 badge" />
  <img src="https://img.shields.io/badge/WebSocket-111827?style=for-the-badge&logo=socketdotio&logoColor=white" alt="WebSocket badge" />
  <img src="https://img.shields.io/badge/npm-CB3837?style=for-the-badge&logo=npm&logoColor=white" alt="npm badge" />
</p>

강사 확장, 로컬 수업 서버, 학생 웹 화면을 WebSocket 이벤트로 연결합니다.

학생은 별도의 프로그램을 설치하지 않고 브라우저에서 강사의 코드와 실행 출력을 읽기 전용으로 확인합니다.

### AI, STT and Code Intelligence

<p>
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python badge" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite badge" />
  <img src="https://img.shields.io/badge/OpenAI-111827?style=for-the-badge&logo=openai&logoColor=white" alt="OpenAI badge" />
  <img src="https://img.shields.io/badge/Deepgram-13EF93?style=for-the-badge&logo=deepgram&logoColor=111111" alt="Deepgram badge" />
  <img src="https://img.shields.io/badge/Python%20AST-306998?style=for-the-badge&logo=python&logoColor=white" alt="Python AST badge" />
  <img src="https://img.shields.io/badge/Tree--sitter-111827?style=for-the-badge" alt="Tree-sitter badge" />
</p>

실시간 전사는 Deepgram Nova-3를 1차 후보로 사용합니다.

코드 의미 단위 분석은 Python AST와 Tree-sitter를 후보로 두며, 학생별 설명은 BYOK 직접 호출 구조로 설계합니다.

LLM 호출 모듈은 학생 브라우저 직접 호출 방식과 서버 중계 방식을 교체할 수 있도록 분리합니다.

### Verification and Operations

<p>
  <img src="https://img.shields.io/badge/Jest-C21325?style=for-the-badge&logo=jest&logoColor=white" alt="Jest badge" />
  <img src="https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions badge" />
  <img src="https://img.shields.io/badge/Bash-4EAA25?style=for-the-badge&logo=gnubash&logoColor=white" alt="Bash badge" />
</p>

자동 테스트는 서버, 확장 프로그램, 학생 웹 화면 사이의 계약을 검증합니다.

강의실 네트워크, STT 정확도, 비용, 동시 접속 성능은 실제 환경에서 별도로 측정합니다.

---

## 기획과 지식 파이프라인

프로젝트는 다음 흐름을 따릅니다.

```text
Source → WIKI → SPEC → Product
```

* `Source/`: 사람이 작성하는 아이디어, 조사 자료, 설계 문서
* `WIKI/`: Source 문서를 연결하여 만든 지식 위키
* `SPEC/`: WIKI에서 추출한 구현 명세
* `Product/`: SPEC을 구현한 코드 산출물

![기획 보드](./assets/readme1/planning-board.png)

기획 질문은 기술, 사용자 경험, 검증 등의 주제로 분류합니다. 중복 질문을 통합하고 각 담당자가 조사한 내용을 `Source/` 문서로 작성합니다.

![Git 커밋 히스토리](./assets/readme1/git-history.png)

커밋 단위로 위키와 명세를 생성하여 어떤 제품 산출물이 어떤 시점의 명세를 따르는지 추적합니다.

제품 산출물은 다음과 같은 경로 규칙을 사용합니다.

```text
Product/SPEC_commit_N/
```

![위키 그래프](./assets/readme1/wiki-graph.png)

위키 그래프는 Domain, Topic, Concept 계층과 문서 링크를 보여줍니다.

문서 상태를 `합의됨`, `검토 중`, `모순`, `폐기` 등으로 구분하여 아직 해결되지 않은 설계 문제를 빠르게 확인할 수 있습니다.

---

## 저장소 구조

```text
Source/
  사람이 작성하는 아이디어, 설계, 조사 자료

WIKI/
  Source 문서를 연결하여 만든 지식 위키

SPEC/
  WIKI에서 추출한 제품 명세

Product/
  SPEC을 구현한 코드 산출물

scripts/
  Source lint, 위키 검증, 에이전트 자산 동기화
```

---

## 실행 방법

MVP 산출물은 다음 경로에 있습니다.

```text
Product/SPEC_commit_17/
```

기본 실행에는 Node.js가 필요하며, 일부 분석 및 지식 파이프라인 스크립트에는 Python 3가 필요합니다.

### Windows PowerShell

```powershell
cd Product/SPEC_commit_17
npm install

$env:DEEPGRAM_API_KEY="발급받은-키"
$env:HOST="0.0.0.0"
$env:PORT="3000"

npm start
```

### macOS 또는 Linux

```bash
cd Product/SPEC_commit_17
npm install

DEEPGRAM_API_KEY="발급받은-키" \
HOST="0.0.0.0" \
PORT="3000" \
npm start
```

Deepgram API 키가 없어도 코드 방송과 학생 웹 화면은 사용할 수 있습니다. 이 경우 음성 전사 기능만 비활성화됩니다.

### 환경변수

| 환경변수                    | 기본값            | 설명              |
| ----------------------- | -------------- | --------------- |
| `DEEPGRAM_API_KEY`      | 없음             | 실시간 음성 전사 API 키 |
| `HOST`                  | `127.0.0.1`    | 서버 바인딩 주소       |
| `PORT`                  | `3000`         | 수업 서버 포트        |
| `LECTURE_DB_PATH`       | `./lecture.db` | 로컬 SQLite 파일 경로 |
| `CLASSROOM_ACCESS_CODE` | `classroom`    | 학생 수업 접속 코드     |

### 서버 바인딩 주의사항

`HOST=127.0.0.1`은 강사 PC 내부에서만 접속할 수 있습니다.

학생이 같은 네트워크에서 접속해야 하는 실제 수업 환경에서는 다음과 같이 설정합니다.

```env
HOST=0.0.0.0
PORT=3000
```

학생은 강사 PC의 로컬 IP 주소를 사용하여 접속합니다.

```text
http://<강사-PC-IP>:3000
```

예시:

```text
http://192.168.0.15:3000
```

Windows 방화벽에서 포트 `3000`의 인바운드 연결을 허용해야 할 수 있습니다.

### VS Code 확장 실행

1. VS Code에서 `Product/SPEC_commit_17/extension/` 폴더를 엽니다.
2. 확장 개발 호스트를 실행합니다.
3. 명령 팔레트에서 `Coding Lecture: Start Class`를 선택합니다.
4. 수업 서버 주소를 입력합니다.
5. 사용할 마이크를 선택합니다.
6. 학생에게 수업 접속 주소와 접속 코드를 전달합니다.

개발 환경에서 강사 PC 내부에서만 테스트할 때의 기본 서버 주소는 다음과 같습니다.

```text
ws://127.0.0.1:3000
```

실제 강의실 네트워크에서는 강사 PC의 로컬 IP 주소를 사용해야 합니다.

```text
ws://<강사-PC-IP>:3000
```

---

## 검증

```bash
cd Product/SPEC_commit_17
npm run check
```

자동 검증으로 확인할 수 있는 범위와 실제 강의실에서 확인해야 하는 범위는 다릅니다.

| 자동 검증            | 실측 필요                  |
| ---------------- | ---------------------- |
| 서버 단위 테스트        | 학생 5명 및 30명 동시 접속      |
| 학생 웹 상태 관리 테스트   | 학교 Wi-Fi의 외부 API 차단 여부 |
| 확장 프로그램 프로토콜 테스트 | 한국어 코딩 강의 STT 정확도      |
| 이벤트 순서 및 재접속 테스트 | 전사 및 코드 방송 지연 시간       |
| E2E 계약 테스트       | 수업 1회당 LLM 호출 횟수와 비용   |
| 위키 그래프 결정성 테스트   | 마이크 품질과 교실 소음          |
| 전사 저장 및 복구 테스트   | 학생 발화가 강사 음성에 혼입되는 비율  |
| 오디오 비저장 테스트      | 50분 연속 수업 안정성          |

---

## 보안 및 개인정보 고려사항

* `.env`, 인증서, 키 파일 등 민감 파일을 전송 대상에서 제외합니다.
* 파일 경로를 서버에서 다시 검증하여 경로 우회 접근을 방지합니다.
* 강사의 원본 음성을 영구 저장하지 않습니다.
* 확정 전사 텍스트는 강사 PC의 로컬 데이터베이스에만 저장합니다.
* 학생 LLM API 키는 수업 서버로 전송하지 않습니다.
* API 키를 로그와 오류 메시지에 출력하지 않습니다.
* API 키를 `localStorage`에 저장하지 않는 것을 기본 원칙으로 합니다.
* `CLASSROOM_ACCESS_CODE`는 간단한 접근 제한 수단이며 완전한 사용자 인증을 대신하지 않습니다.
* `ws://` 연결은 암호화되지 않으므로 신뢰할 수 있는 로컬 네트워크에서만 사용합니다.
* 클라우드 배포 또는 외부 네트워크 사용 시 HTTPS와 WSS를 적용해야 합니다.
* 수업 종료 후 전사 데이터와 코드 이벤트를 언제 삭제할지 보존 정책을 정의해야 합니다.

---

## 확정된 주요 결정

* 수업 서버는 강사 PC에서 실행되는 로컬 서버를 기준으로 합니다.
* 학생 전달 채널은 WebSocket으로 통일합니다.
* 학생은 별도 프로그램 설치 없이 브라우저로 접속합니다.
* 강사의 음성은 수업당 한 번만 전사합니다.
* 원본 음성은 저장하지 않고 전사 처리 후 폐기합니다.
* 확정 전사 텍스트는 로컬 DB에 저장하여 재접속 후에도 유지합니다.
* 발화 확정은 기본 5초 무음을 기준으로 합니다.
* STT는 Deepgram Nova-3를 1차 후보로 사용합니다.
* AI 설명은 학생별 BYOK 호출 구조를 MVP 기준으로 합니다.
* 자막은 표시할 수 있지만 기본값은 꺼짐입니다.
* AI 설명 검증은 세션 종료 시 한 번 실행합니다.

---

## 아직 남은 질문

* Deepgram Nova-3와 OpenAI Realtime 중 실제 강의 환경에서 어떤 STT가 더 적합한가?
* 설명 생성용 LLM과 검증용 LLM을 동일하게 사용할 것인가?
* BYOK API 키를 새로고침 이후에도 유지할 것인가?
* 학생 프로필을 자가 설정만 사용할 것인가, 진단 퀴즈와 질문 이력까지 활용할 것인가?
* 인터넷 연결이 끊긴 구간의 전사 누락을 어떻게 처리할 것인가?
* 전사 텍스트와 코드 이벤트를 수업 종료 후 언제 삭제할 것인가?
* 수업 접속 코드 외에 추가 인증이 필요한가?
* 실제 중·고등학교 및 코딩 교육기관에서 문제와 기능의 필요성을 어떻게 검증할 것인가?

---

## 로드맵

1. 기존 코드 방송 기능을 로컬 수업 서버 구조로 통합
2. 강사용 마이크 선택 및 STT API 키 입력 UI 구현
3. Deepgram 기반 실시간 전사 중계 구현
4. 5초 무음 기반 `transcript.final` 확정 처리
5. 확정 전사 텍스트의 SQLite 저장 및 재접속 복구
6. 코드 버전과 전사 문장 연결
7. 학생 프로필 기반 AI 설명 패널 구현
8. BYOK API 키 보호 및 삭제 기능 구현
9. 세션 종료 요약과 1회 검증 구현
10. 실제 강의실에서 학생 5명 동시 접속 테스트
11. 학생 30명 및 50분 연속 수업 부하 테스트
12. STT 정확도, 지연, LLM 호출 비용 실측
13. LLM 호출 경로와 캐싱 전략 재검토

---

## 참고 문서

이 README는 다음 자료를 기준으로 정리했습니다.

* `README.md`
* `SPEC/SPEC_commit_17.md`
* `SPEC/SPEC_commit_19_wiki-graph.md`
* `SPEC/SPEC_commit_19_architecture-poster.md`
* `Source/live-code-broadcast_and_ai-assistant.md`
* `Source/deepgram-stt-comparison.md`
* `Source/skill.md`

사용된 이미지:

* 실시간 강의 전달 흐름
* 기획 보드
* Git 커밋 히스토리
* 위키 그래프
