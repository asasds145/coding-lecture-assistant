# 수업 서버 구현 계약

이 디렉터리는 VS Code 확장과 학생 웹 사이의 별도 HTTP·WebSocket 수업 서버다.
CommonJS로 작성됐고 `ws`와 Node 내장 `node:sqlite`만 런타임 의존성으로 쓴다.
`node:sqlite` 때문에 최소 Node 버전은 22.5이며 Node 24 이상을 권장한다.

## 실행

`Product/SPEC_commit_17/` 폴더에서 워크스페이스 의존성을 설치한 뒤 실행한다.

```sh
cd Product/SPEC_commit_17
npm install
npm --workspace server start
```

서버 디렉터리만 사용할 때는 다음과 같다.

```sh
cd Product/SPEC_commit_17/server
npm install
npm start
```

기본 주소는 `http://0.0.0.0:3000`이다. 학생 정적 파일 루트는 기본적으로
저장소의 `web/`이며, 파일이 없으면 HTTP 404를 반환해도 WebSocket 서버는 계속
동작한다.

환경변수:

| 이름 | 기본값 | 의미 |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | HTTP·WebSocket bind 주소 |
| `PORT` | `3000` | bind 포트 |
| `LECTURE_DB_PATH` | `server/data/lecture.db` | SQLite 파일 |
| `WEB_ROOT` | `../web` | 학생 정적 파일 디렉터리 |
| `PUBLIC_BASE_URL` | 빈 값 | `session.ready.viewerUrl`의 공개 기준 URL. 빈 값이면 요청 Host 사용 |
| `CLASSROOM_ACCESS_CODE` | 빈 문자열 | 학생 페이지와 WebSocket 공통 접속 코드 |
| `MAX_STUDENTS` | `30` | 수업별 허용 학생 수. 30명은 허용하고 31번째부터 거부 |
| `REPLAY_LIMIT` | `512` | 수업별 메모리 replay 이벤트 수 |
| `DEEPGRAM_API_KEY` | 빈 값 | `audio.start` 때 필요한 Deepgram 키 |
| `DEEPGRAM_LANGUAGE` | `multi` | Nova-3 코드스위칭 언어 설정 |
| `DEEPGRAM_ENDPOINTING_MS` | `300` | 발화 종료 endpointing 밀리초 |
| `DEEPGRAM_KEYTERMS` | 빈 값 | 쉼표로 구분한 기본 용어. 실제 URL에는 반복 `keyterm`으로 전송 |

`CLASSROOM_ACCESS_CODE`가 설정되면 `/`와 `/session/...` HTML 진입은
`?code=...` 또는 `?accessCode=...`가 일치해야 한다. `/health`와
`/vendor/*` 같은 정적 의존 파일은 코드 없이 접근할 수 있다. WebSocket은 항상
수업별 코드를 검사하며 설정된 전역 코드가 있으면 그 값도 일치해야 한다.

## WebSocket 연결

엔드포인트는 `/ws` 하나다.

```text
/ws?role=instructor&sessionId=lesson-1&code=2468
/ws?role=student&sessionId=lesson-1&code=2468
```

- `role`: `instructor` 또는 `student`
- `sessionId`: 영문·숫자·`_`·`-` 1~128자
- `code`/`accessCode`: 접속 코드
- `afterSequence`/`lastSequence`: handshake 시 즉시 복구할 선택적 호환 파라미터

강사가 처음 연결하면 `classes` 행과 메모리 세션이 생긴다. 학생은 존재하는
세션에만 연결할 수 있다. 강사에게는 `session.connected`에 이어
`session.ready {viewerUrl, count}`가 전송된다. 표준 학생 URL은
`/?sessionId=<id>&code=<code>`다. LAN에서 request Host가 loopback이라면
`PUBLIC_BASE_URL=http://<강사-IP>:<PORT>`를 설정한다.

학생은 연결 직후 다음 메시지를 보내야 한다. `resume`은 호환 별칭이다.

```json
{"type":"session.resume","afterSequence":42}
```

작은 차이는 ring buffer에서 순서대로 replay한다. ring보다 큰 차이는 캐시된
`tree`와 최신 활성 `file.snapshot`을 `recovery:true`와 새로운 sequence로
전체 학생에게 재방송한다. 신규 학생에게는 resume 전 높은 sequence 이벤트를
보내지 않으므로 replay 순서가 역전되지 않는다.

## 이벤트 계약

서버가 방송하는 모든 이벤트는 payload envelope 없이 top-level 형태다.

```json
{
  "type": "file.snapshot",
  "path": "0:main.py",
  "content": "print('hello')",
  "sessionId": "lesson-1",
  "sequence": 17,
  "timestamp": "2026-08-05T12:34:56.000Z"
}
```

강사 입력 및 학생 방송 이벤트:

| 타입 | 주요 필드 | 동작 |
| --- | --- | --- |
| `tree` | `roots` | 비밀 경로를 재귀 제거한 뒤 방송·복구 캐시 |
| `file.snapshot` | `path`, `fileName`, `languageId`, `content`, `cursorLine`, `selection` | 활성 전문 저장·방송 |
| `runStart` | 실행 메타데이터 | 방송 |
| `output` | `data` 등 출력 필드 | 방송 |
| `runEnd` | 종료 코드 등 | 방송 |
| `audio.start` | `keyterms` | 수업당 하나의 Deepgram 연결 시작 |
| binary frame | 오디오 bytes | 열린 Deepgram 연결로 전달 |
| `audio.stop` | 없음 | Deepgram에 `Finalize`, `CloseStream` 전송 |
| `session.end` | 없음 | 최초 한 번만 `session.ended` 방송 |

학생의 `file.request {path, requestId}`는 sequence가 없는 private control로
강사에게 전달된다. 강사가 같은 `requestId`를 넣은 `file.snapshot`을 보내면 해당
학생에게 먼저 전달되지만 활성 파일, `code_versions`, AST 트리거는 바뀌지 않는다.
`{type:"file.snapshot", requestId, path:null, unavailable:true}`는 요청 학생에게
`file.unavailable`을 보낸다.

서버 생성 이벤트:

- `clients {count}`: 학생 접속·해제 때 방송하고 강사에게 private control도 보냄
- `transcript.partial`: `is_final:false`, DB에는 저장하지 않음
- `transcript.final`: `is_final:true`, `speech_final`을 별도 보존하고 단어별
  `start`·`end`·`confidence` 및 당시 활성 `code_version_id`와 저장
- `code.unit.completed`: 활성 Python 전문의 마지막 변경 후 1.5초가 지났고 실제
  `python3 ast.parse()`가 통과했을 때만 방송
- `session.ended`: 세션당 정확히 한 번. 이후 강사 방송·오디오 이벤트는
  `SESSION_ENDED` 오류로 거부

`.env`, `.env.*`, `.git`, `.venv`, `node_modules`, 절대 경로와 `..` 경로는
tree, snapshot, file request 모두에서 차단한다. `0:main.py`처럼 작업 폴더 인덱스가
붙은 경로도 인덱스를 제외한 실제 세그먼트 기준으로 검사한다.

## Deepgram 계약

실제 어댑터는 다음 URL과 헤더를 사용한다.

```text
wss://api.deepgram.com/v1/listen
Authorization: Token <DEEPGRAM_API_KEY>
model=nova-3&language=multi&interim_results=true&endpointing=300
```

Keyterm Prompting은 최대 100개이며 각 용어를 반복 `keyterm` 파라미터로 추가한다.
`is_final`은 확정 세그먼트, `speech_final`은 발화 종료 경계로 서로 합치지 않는다.
연결은 오직 `audio.start`가 만들며 마이크 테스트 UI는 서버로 메시지나 오디오를
보내지 않아야 한다. `ClassroomServer` 생성자의 `deepgramAdapter`에
`connect()`를 가진 fake를 주입하면 외부 네트워크 없이 테스트할 수 있다.

## SQLite

마이그레이션은 서버 시작 시 자동 실행되며 제품 테이블은 정확히 네 개다.

- `classes`: 접속 코드 해시, 상태, 마지막 sequence
- `code_versions`: 활성 파일 전문 버전
- `transcripts`: 확정 발화와 단어 정보, 코드 버전 FK
- `ai_explanations`: 이후 학생 설명 저장 경로

`PRAGMA foreign_keys=ON`, 파일 DB는 WAL 모드를 사용한다. 전사 `item_id`는
Deepgram request ID와 세그먼트 시간 정보의 조합으로 만들어 같은 연결의 여러
확정 세그먼트가 서로 덮어쓰지 않는다.

## 테스트

```sh
cd server
npm test
```

테스트는 실제 외부 API를 호출하지 않는다. 4테이블 migration, final-only 저장,
Nova-3 URL, indexed secret path, 실제 `ast.parse()`, 방송·replay·large-gap 복구,
private file request, 30명 접속과 31번째 거부, Deepgram binary relay, 종료 멱등성,
HTTP 접속 코드 정책을 검증한다.
