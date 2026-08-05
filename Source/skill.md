----
제목: (전사 기술)
작성자: (황희성)
종류: 설계
날짜: 2026-08-05
----
# OpenAI Realtime Transcription 활용 가이드
---

# 1. OpenAI Realtime Transcription이란?

OpenAI Realtime Transcription은 마이크, 통화 또는 실시간 오디오 스트림에서 들어오는 음성을 즉시 텍스트로 변환하는 기능이다.

일반적인 음성 파일 전사와 달리 녹음이 끝날 때까지 기다리지 않고, 강사가 말하는 동안 다음과 같이 전사 결과를 순차적으로 받을 수 있다.

```text
강사 발화
"여기서는 데이터프레임을 병합하겠습니다."

실시간 임시 결과
"여기서는 데이터..."

최종 결과
"여기서는 데이터프레임을 병합하겠습니다."
```

OpenAI는 마이크처럼 음성이 계속 들어오는 실시간 환경에서는 `gpt-live-transcribe` 모델을 권장한다. 브라우저에서는 WebRTC, 서버 중심 음성 처리에서는 WebSocket을 사용할 수 있다.

---

# 2. 프로젝트에 적용할 전체 구조

## 2.1 권장 구조

```text
┌───────────────────────────┐
│      강사 웹 브라우저      │
│                           │
│  마이크 + 코드 편집 화면   │
└─────────────┬─────────────┘
              │
              │ WebRTC
              ▼
┌───────────────────────────┐
│ OpenAI Realtime           │
│ Transcription             │
│                           │
│ - 실시간 음성 인식         │
│ - VAD                     │
│ - 노이즈 감소              │
│ - 개발 용어 힌트 적용      │
└─────────────┬─────────────┘
              │
              │ 전사 이벤트
              ▼
┌───────────────────────────┐
│      서비스 백엔드         │
│                           │
│ - 전사 결과 저장           │
│ - 코드 버전과 연결         │
│ - 학생들에게 방송          │
└─────────────┬─────────────┘
              │
              │ WebSocket 또는 SSE
              ▼
┌───────────────────────────┐
│      학생 웹 브라우저      │
│                           │
│ - 실시간 코드              │
│ - 강사 발언 자막           │
│ - AI 코드 설명             │
│ - 추가 질문                │
└───────────────────────────┘
```

중요한 점은 학생마다 OpenAI 전사 세션을 생성하지 않는 것이다.

강사의 음성을 한 번만 전사하고, 그 결과를 서비스의 WebSocket이나 SSE를 통해 학생 전체에게 전달해야 한다.

```text
잘못된 구조

강사 음성
 ├─ 학생 1의 OpenAI 연결
 ├─ 학생 2의 OpenAI 연결
 ├─ 학생 3의 OpenAI 연결
 └─ 학생 4의 OpenAI 연결
```

```text
권장 구조

강사 음성
    ↓
OpenAI 전사 1회
    ↓
서비스 서버
    ↓
학생 전체에게 전사 결과 방송
```

이렇게 구성하면 학생 수가 증가해도 동일한 강사 음성을 여러 번 전사하지 않으므로 STT 비용이 학생 수만큼 증가하지 않는다.

---

# 3. 사용할 모델

## 3.1 권장 모델

```text
gpt-live-transcribe
```

`gpt-live-transcribe`는 다음 상황에 맞는 모델이다.

* 브라우저 마이크 입력
* 실시간 강의 자막
* 지속적으로 들어오는 오디오
* 낮은 지연시간이 중요한 서비스
* 한국어와 영어가 섞인 코딩 강의
* 전문 용어와 라이브러리명이 등장하는 강의

OpenAI는 새 실시간 전사 구현에서 `gpt-live-transcribe`를 권장하며, 녹음 파일이나 이미 완료된 오디오에는 `gpt-transcribe`를 권장한다.

## 3.2 모델 선택 기준

| 상황                          | 권장 모델                       |
| --------------------------- | --------------------------- |
| 마이크 실시간 전사                  | `gpt-live-transcribe`       |
| 녹음 완료된 수업 파일 전사             | `gpt-transcribe`            |
| 오디오 구간을 직접 확정한 후 높은 정확도로 전사 | `gpt-transcribe`            |
| 화자 구분이 포함된 녹음 파일 전사         | `gpt-4o-transcribe-diarize` |
| 단어별 타임스탬프 또는 SRT/VTT 생성     | `whisper-1` 파일 전사           |

`gpt-live-transcribe`는 실시간 자막에 적합하지만, 화자 라벨이나 단어 단위 타임스탬프가 필요한 경우 다른 전사 방식을 검토해야 한다.

---

# 4. WebRTC와 WebSocket 선택

## 4.1 WebRTC

강사의 마이크를 웹 브라우저에서 직접 사용한다면 WebRTC가 적합하다.

```text
브라우저 마이크
    ↓
WebRTC
    ↓
OpenAI Realtime API
```

### 장점

* 브라우저 마이크와 연결하기 편리함
* 실시간 오디오 전송에 적합함
* 네트워크 지연과 끊김 처리에 유리함
* 오디오 인코딩과 전송을 WebRTC가 처리함
* 별도의 PCM 변환 코드를 줄일 수 있음

## 4.2 WebSocket

다음 상황에서는 WebSocket을 검토할 수 있다.

* 음성을 반드시 자체 서버를 거쳐 전송해야 하는 경우
* 서버에서 오디오를 녹음하거나 저장해야 하는 경우
* 오디오 형식을 직접 변환해야 하는 경우
* 여러 음성 처리 서비스를 함께 연결하는 경우
* 브라우저가 아니라 Python 서버에서 마이크를 처리하는 경우

```text
브라우저
    ↓
서비스 WebSocket
    ↓
백엔드 오디오 처리
    ↓
OpenAI WebSocket
```

OpenAI는 브라우저 음성에는 WebRTC, 서버 측 오디오 파이프라인에는 WebSocket을 권장한다.

## 4.3 프로젝트 권장안

```text
강사 브라우저 → OpenAI: WebRTC
OpenAI 전사 결과 → 서비스 서버: WebSocket 또는 HTTP
서비스 서버 → 학생 브라우저: WebSocket 또는 SSE
```

---

# 5. API 키 보안

## 5.1 브라우저에 일반 API 키를 넣으면 안 된다

다음 코드는 사용하면 안 된다.

```javascript
// 절대 사용 금지
const OPENAI_API_KEY = "sk-...";
```

브라우저 JavaScript는 사용자가 개발자 도구를 통해 확인할 수 있기 때문에 API 키가 그대로 노출된다.

`.env` 파일에 키를 넣더라도 React 또는 프론트엔드 빌드 과정에서 브라우저 코드에 포함하면 안전하지 않다.

## 5.2 올바른 구조

```text
브라우저
    ↓ 임시 토큰 요청
서비스 백엔드
    ↓ 일반 OpenAI API 키 사용
OpenAI
    ↓ 짧은 수명의 임시 토큰 반환
서비스 백엔드
    ↓
브라우저
    ↓ 임시 토큰으로 WebRTC 연결
OpenAI Realtime API
```

일반 API 키는 백엔드 서버에서만 사용하고, 브라우저에는 짧은 수명의 client secret을 전달한다.

OpenAI의 Realtime client secret은 웹이나 모바일 클라이언트가 일반 API 키를 노출하지 않고 Realtime API에 접속하도록 설계된 단기 토큰이다.

---

# 6. 개발 준비

## 6.1 OpenAI API 설정

필요한 작업은 다음과 같다.

1. OpenAI API 프로젝트 생성
2. API 결제 수단 등록
3. 프로젝트용 API 키 생성
4. API 키를 백엔드 환경변수로 저장
5. 사용량 및 예산 제한 설정

## 6.2 환경변수

```env
OPENAI_API_KEY=발급받은_API_키
PORT=3000
```

`.env` 파일은 GitHub에 업로드하면 안 된다.

`.gitignore`에 다음 내용을 추가한다.

```gitignore
.env
.env.local
node_modules/
```

## 6.3 Node.js 패키지 설치 예시

```bash
npm init -y
npm install express dotenv cors
```

---

# 7. 백엔드에서 임시 토큰 발급하기

다음은 개념을 보여주기 위한 Node.js와 Express 예시이다.

```javascript
import "dotenv/config";
import express from "express";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/realtime-token", async (req, res) => {
  try {
    const response = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expires_after: {
            anchor: "created_at",
            seconds: 600,
          },
          session: {
            type: "transcription",
            audio: {
              input: {
                transcription: {
                  model: "gpt-live-transcribe",

                  // 전체 수업의 배경 설명
                  prompt:
                    "한국어로 진행되는 Python 코딩 수업이다. " +
                    "강사는 Python 문법, Streamlit, LangChain, " +
                    "FastAPI와 데이터 분석을 설명한다.",

                  // 정확하게 등장할 가능성이 높은 전문 용어
                  keywords: [
                    "Python",
                    "print",
                    "def",
                    "return",
                    "for",
                    "while",
                    "list",
                    "dictionary",
                    "DataFrame",
                    "Pandas",
                    "Streamlit",
                    "LangChain",
                    "FastAPI",
                    "OpenAI",
                    "Neo4j",
                    "GraphRAG",
                  ],

                  // 한국어와 영어가 섞이는 강의
                  languages: ["ko", "en"],

                  // 낮은 지연시간 우선
                  delay: "low",
                },

                // 핀마이크 또는 헤드셋 마이크
                noise_reduction: {
                  type: "near_field",
                },

                // 서버 측 음성 구간 감지
                turn_detection: {
                  type: "server_vad",
                  threshold: 0.5,
                  prefix_padding_ms: 300,
                  silence_duration_ms: 700,
                },
              },
            },
          },
        }),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error("OpenAI token error:", errorText);

      return res.status(response.status).json({
        error: "OpenAI 임시 토큰 발급에 실패했습니다.",
      });
    }

    const data = await response.json();

    return res.json(data);
  } catch (error) {
    console.error("Realtime token server error:", error);

    return res.status(500).json({
      error: "Realtime 토큰 서버 오류가 발생했습니다.",
    });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log("Server started");
});
```

임시 토큰은 세션을 생성하기 위한 짧은 수명의 인증 정보이며, 일반 API 키는 반드시 신뢰할 수 있는 백엔드 서버에 보관해야 한다.

---

# 8. 브라우저에서 WebRTC 연결하기

## 8.1 마이크 권한 요청

```javascript
const mediaStream = await navigator.mediaDevices.getUserMedia({
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
});
```

브라우저에서 마이크를 사용하려면 일반적으로 HTTPS 환경이 필요하다. 로컬 개발에서는 `localhost` 환경에서 테스트할 수 있다.

## 8.2 WebRTC 세션 생성

```javascript
let peerConnection = null;
let dataChannel = null;
let microphoneStream = null;

async function startTranscription() {
  // 1. 백엔드에서 임시 토큰 요청
  const tokenResponse = await fetch("/api/realtime-token");

  if (!tokenResponse.ok) {
    throw new Error("임시 토큰을 발급받지 못했습니다.");
  }

  const tokenData = await tokenResponse.json();
  const ephemeralKey = tokenData.value;

  // 2. WebRTC 연결 객체 생성
  peerConnection = new RTCPeerConnection();

  // 3. 마이크 권한 요청
  microphoneStream =
    await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

  // 4. 마이크 트랙을 WebRTC에 추가
  const audioTrack = microphoneStream.getAudioTracks()[0];

  peerConnection.addTrack(audioTrack, microphoneStream);

  // 5. 전사 이벤트를 받을 DataChannel 생성
  dataChannel =
    peerConnection.createDataChannel("oai-events");

  dataChannel.addEventListener(
    "open",
    () => {
      console.log("Realtime data channel connected");
    },
  );

  dataChannel.addEventListener(
    "message",
    handleRealtimeEvent,
  );

  dataChannel.addEventListener(
    "close",
    () => {
      console.log("Realtime data channel closed");
    },
  );

  // 6. WebRTC SDP Offer 생성
  const offer =
    await peerConnection.createOffer();

  await peerConnection.setLocalDescription(offer);

  // 7. OpenAI Realtime API에 연결
  const sdpResponse = await fetch(
    "https://api.openai.com/v1/realtime/calls",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ephemeralKey}`,
        "Content-Type": "application/sdp",
      },
      body: offer.sdp,
    },
  );

  if (!sdpResponse.ok) {
    throw new Error("OpenAI Realtime 연결에 실패했습니다.");
  }

  // 8. OpenAI가 반환한 SDP Answer 적용
  const answer = {
    type: "answer",
    sdp: await sdpResponse.text(),
  };

  await peerConnection.setRemoteDescription(answer);

  console.log("실시간 전사를 시작했습니다.");
}
```

OpenAI의 공식 WebRTC 흐름은 브라우저에서 마이크 트랙과 DataChannel을 생성하고, SDP Offer를 전송한 뒤 반환된 SDP Answer를 적용하는 방식이다.

---

# 9. 전사 이벤트 처리

## 9.1 주요 이벤트

실시간 전사에서는 다음 두 이벤트가 중요하다.

### 임시 전사 결과

```text
conversation.item.input_audio_transcription.delta
```

아직 강사의 발화가 끝나지 않은 상태에서 새롭게 인식된 텍스트가 전달된다.

### 최종 전사 결과

```text
conversation.item.input_audio_transcription.completed
```

하나의 발화 구간이 끝났을 때 확정된 텍스트가 전달된다.

OpenAI는 실시간 전사에서 `delta` 이벤트와 `completed` 이벤트를 구분해 제공한다.

## 9.2 이벤트 처리 예시

```javascript
const transcriptState = new Map();

function handleRealtimeEvent(event) {
  const data = JSON.parse(event.data);

  switch (data.type) {
    case "conversation.item.input_audio_transcription.delta":
      handleTranscriptDelta(data);
      break;

    case "conversation.item.input_audio_transcription.completed":
      handleTranscriptCompleted(data);
      break;

    case "input_audio_buffer.speech_started":
      console.log("강사 발화 시작");
      break;

    case "input_audio_buffer.speech_stopped":
      console.log("강사 발화 종료");
      break;

    case "error":
      console.error("OpenAI Realtime 오류:", data);
      break;

    default:
      break;
  }
}
```

## 9.3 임시 결과 처리

```javascript
function handleTranscriptDelta(event) {
  const itemId = event.item_id;

  const previousText =
    transcriptState.get(itemId)?.text ?? "";

  const updatedText =
    previousText + event.delta;

  transcriptState.set(itemId, {
    text: updatedText,
    isFinal: false,
  });

  updateLiveCaption(updatedText);
}
```

## 9.4 최종 결과 처리

```javascript
function handleTranscriptCompleted(event) {
  const itemId = event.item_id;
  const finalText = event.transcript.trim();

  transcriptState.set(itemId, {
    text: finalText,
    isFinal: true,
  });

  updateFinalCaption(finalText);

  saveTranscript({
    itemId,
    transcript: finalText,
    createdAt: new Date().toISOString(),
  });
}
```

## 9.5 임시 결과와 최종 결과를 구분해야 하는 이유

임시 결과는 음성 인식이 진행되면서 계속 수정될 수 있다.

```text
임시 결과 1
"여기서는 리스트를"

임시 결과 2
"여기서는 리스트를 사용해서"

최종 결과
"여기서는 리스트를 사용해서 데이터를 저장합니다."
```

따라서 데이터베이스에는 일반적으로 `completed` 이벤트의 최종 결과만 저장하는 것이 적절하다.

임시 결과는 학생에게 실시간 자막을 보여주기 위한 용도로 사용한다.

---

# 10. 전사 순서 관리

서로 다른 발화 구간의 `completed` 이벤트가 항상 수신 순서대로 도착한다는 보장은 없다.

따라서 단순히 이벤트가 도착한 순서대로 저장하면 문장 순서가 뒤바뀔 수 있다. OpenAI는 `item_id`를 이용해 전사 이벤트와 입력 발화를 연결하도록 안내한다.

권장 저장 구조는 다음과 같다.

```json
{
  "class_id": 15,
  "item_id": "item_003",
  "sequence": 128,
  "started_at_ms": 124320,
  "completed_at_ms": 127850,
  "transcript": "여기서는 데이터프레임을 병합합니다.",
  "is_final": true
}
```

서비스 서버에서 다음 정보를 추가로 관리하는 것이 좋다.

* `class_id`
* `item_id`
* 자체 발화 순서 `sequence`
* 수업 시작 후 경과 시간
* 전사 완료 시간
* 해당 시점의 코드 버전
* 강사가 선택한 코드 줄
* AI 설명 생성 여부

---

# 11. VAD 설정

## 11.1 VAD란?

VAD는 Voice Activity Detection의 약자로, 음성이 시작되고 끝나는 시점을 감지하는 기능이다.

OpenAI Realtime Transcription에는 서버 기반 VAD를 적용할 수 있으므로, 기본 구현에서는 별도의 Silero VAD를 반드시 추가할 필요가 없다.

```json
{
  "turn_detection": {
    "type": "server_vad",
    "threshold": 0.5,
    "prefix_padding_ms": 300,
    "silence_duration_ms": 700
  }
}
```

## 11.2 주요 설정

### `threshold`

음성으로 판단하는 민감도와 관련된 값이다.

```text
낮은 값
→ 작은 소리도 음성으로 인식
→ 교실 잡음이 감지될 가능성 증가

높은 값
→ 비교적 큰 소리만 음성으로 인식
→ 강사의 작은 목소리를 놓칠 가능성 증가
```

초기값으로 다음을 권장한다.

```json
{
  "threshold": 0.5
}
```

### `prefix_padding_ms`

음성이 감지되기 직전의 오디오를 얼마나 포함할지 결정한다.

```json
{
  "prefix_padding_ms": 300
}
```

너무 낮게 설정하면 강사가 말한 첫 음절이 잘릴 수 있다.

### `silence_duration_ms`

얼마 동안 침묵하면 강사의 발화가 끝났다고 판단할지 결정한다.

```json
{
  "silence_duration_ms": 700
}
```

코딩 수업에서는 강사가 설명 중 잠시 멈추는 일이 많기 때문에 지나치게 낮게 설정하면 문장이 잘게 분리될 수 있다.

OpenAI의 server VAD는 음량을 바탕으로 발화 시작과 종료를 감지하며, 기본 임계값과 침묵 시간 등을 조정할 수 있다.

---

# 12. 노이즈 감소 설정

OpenAI Realtime API는 입력 오디오에 노이즈 감소 설정을 적용할 수 있다.

## 12.1 핀마이크 또는 헤드셋

강사의 입 가까이에 마이크가 있다면 다음 설정을 사용한다.

```json
{
  "noise_reduction": {
    "type": "near_field"
  }
}
```

## 12.2 노트북 또는 회의실 마이크

마이크가 강사와 멀리 있다면 다음 설정을 사용할 수 있다.

```json
{
  "noise_reduction": {
    "type": "far_field"
  }
}
```

OpenAI는 가까이에서 말하는 마이크에는 `near_field`, 노트북이나 회의실처럼 거리가 있는 마이크에는 `far_field`를 제공한다. 노이즈 감소는 VAD의 잘못된 감지와 전사 품질 개선에 도움을 줄 수 있다.

## 12.3 강의실 권장

```text
1순위: 강사용 헤드셋 마이크
2순위: 강사용 핀마이크
3순위: 지향성 USB 마이크
비추천: 노트북 내장 마이크
```

VAD는 사람이 말하는지 판단하는 기능일 뿐, 선생님과 학생의 목소리를 정확하게 구분하는 기능은 아니다.

따라서 학생 목소리가 함께 전사되는 문제는 VAD보다 강사 전용 마이크를 사용해 해결하는 것이 우선이다.

---

# 13. 코딩 용어 정확도 높이기

## 13.1 `prompt`

`prompt`에는 수업 전체의 배경을 설명한다.

```json
{
  "prompt":
    "한국어로 진행되는 Python 초급 수업이다. " +
    "강사는 변수, 리스트, 딕셔너리, 함수, " +
    "Streamlit과 OpenAI API를 설명한다."
}
```

## 13.2 `keywords`

`keywords`에는 실제 수업에서 정확하게 등장할 가능성이 높은 단어를 넣는다.

```json
{
  "keywords": [
    "Python",
    "print",
    "def",
    "return",
    "for",
    "while",
    "DataFrame",
    "Pandas",
    "Streamlit",
    "LangChain",
    "OpenAI",
    "FastAPI"
  ]
}
```

## 13.3 `languages`

한국어 설명 중 영어 개발 용어가 등장한다면 다음과 같이 설정한다.

```json
{
  "languages": ["ko", "en"]
}
```

`gpt-live-transcribe`에서는 기존의 단일 `language` 필드가 아니라 `languages` 배열을 사용한다. `prompt`는 전체 상황 설명, `keywords`는 제품명·약어·전문 용어와 같은 정확한 단어 힌트에 사용한다.

## 13.4 알아야 할 점

키워드는 반드시 그 단어를 출력하라는 강제 명령이 아니다.

```text
keywords는 인식 힌트
≠
무조건 출력되는 사용자 사전
```

수업마다 모든 개발 용어를 한꺼번에 넣기보다 해당 수업에서 실제로 사용하는 용어만 넣는 것이 좋다.

```text
Python 수업
→ print, def, return, list, dictionary

데이터 분석 수업
→ Pandas, DataFrame, merge, concat

LangChain 수업
→ invoke, chain, prompt, tool, agent

Neo4j 수업
→ node, relationship, Cypher, GraphRAG
```

OpenAI는 키워드를 필수 출력이 아닌 힌트로 처리하며, 지원하지 않는 언어 코드나 잘못된 키워드 형식은 세션 업데이트 오류를 일으킬 수 있다고 안내한다.

---

# 14. 지연시간 설정

`gpt-live-transcribe`에서는 전사 결과를 얼마나 빠르게 출력할지 조정할 수 있다.

```json
{
  "delay": "low"
}
```

낮은 delay는 더 빠르게 임시 결과를 제공하고, 높은 delay는 기다리는 시간이 늘어나는 대신 전사 품질이 개선될 가능성이 있다. 실제 강의 음성, 억양, 전문 용어와 소음 환경으로 테스트한 후 선택해야 한다.

## 권장 테스트 순서

```text
1. low
2. medium
3. minimal
```

코딩 수업 AI 도우미의 초기값으로는 다음을 권장한다.

```json
{
  "delay": "low"
}
```

학생에게 즉시 자막을 보여주는 것이 중요하지만, 지나치게 빠른 임시 결과로 인해 문장이 자주 수정되는 것도 피해야 하기 때문이다.

---

# 15. 50분 강의 세션 관리

## 15.1 세션 제한

OpenAI Realtime 세션은 최대 60분까지 유지될 수 있다. 따라서 50분 수업 자체는 제한 안에 들어가지만, 수업 전 마이크 테스트와 수업 연장을 포함하면 60분에 근접할 수 있다.

예를 들어 다음 상황에서는 제한을 초과할 수 있다.

```text
마이크 테스트: 5분
정규 수업: 50분
질의응답: 10분

총 사용 시간: 65분
```

## 15.2 세션 시작 시점

페이지에 접속하자마자 전사 세션을 시작하면 안 된다.

다음과 같이 강사가 직접 시작하도록 한다.

```text
페이지 접속
    ↓
마이크 장치 선택
    ↓
마이크 테스트
    ↓
[수업 전사 시작] 버튼 클릭
    ↓
Realtime 세션 생성
```

## 15.3 권장 세션 전략

### MVP

```text
강의 시작 시 세션 생성
→ 50분 수업 진행
→ 강의 종료 시 세션 종료
```

### 실제 서비스

```text
0분: 세션 A 시작
45분: 세션 만료 경고 및 상태 점검
50~55분: 필요하면 세션 B로 교체
60분 이전: 세션 A 완전 종료
```

수업이 자주 연장된다면 새 세션을 미리 발급받아 교체하는 로직이 필요하다.

## 15.4 세션 교체 시 저장해야 할 데이터

```json
{
  "class_id": 15,
  "realtime_session_index": 2,
  "started_at": "2026-08-05T15:50:00+09:00",
  "previous_session_index": 1,
  "last_sequence": 482,
  "last_code_version": 127
}
```

OpenAI 세션 자체에만 수업 상태를 의존하면 연결 종료 시 데이터가 사라질 수 있다.

다음 데이터는 반드시 자체 서버와 데이터베이스에서 관리한다.

* 전체 전사문
* 발화 순서
* 수업 시작 시간
* 현재 코드
* 코드 변경 버전
* 전사와 코드의 연결 관계
* AI 설명
* 학생 질문 기록

---

# 16. 전사 결과와 코드 연결

코딩 수업 AI 도우미의 핵심은 음성을 텍스트로 바꾸는 것만이 아니다.

강사가 설명할 당시의 코드와 전사 결과를 연결해야 한다.

## 저장 예시

```json
{
  "transcript_id": 308,
  "class_id": 15,
  "item_id": "item_003",
  "sequence": 128,
  "elapsed_ms": 124320,
  "transcript":
    "여기서는 데이터프레임을 id 기준으로 병합합니다.",
  "code_version_id": 47,
  "selected_line_start": 12,
  "selected_line_end": 16,
  "created_at": "2026-08-05T15:32:14+09:00"
}
```

학생이 전사 문장을 클릭하면 다음 정보를 보여줄 수 있다.

```text
강사 설명

"여기서는 데이터프레임을 id 기준으로 병합합니다."

당시 코드

result = pd.merge(
    left_df,
    right_df,
    on="id",
)
```

## 추천 연결 방식

```text
강사 발화 완료 이벤트 발생
    ↓
현재 코드 버전 ID 확인
    ↓
전사문과 코드 버전 연결
    ↓
DB 저장
    ↓
학생 화면으로 전송
```

---

# 17. AI 코드 설명과의 연결

Realtime Transcription은 음성을 전사하는 역할만 담당한다.

코드에 대한 AI 설명은 별도의 텍스트 모델 호출로 처리하는 것이 좋다.

```text
현재 코드
+
강사 최종 전사문
+
수업 주제
    ↓
텍스트 생성 모델
    ↓
학생용 코드 설명
```

예시 입력 데이터는 다음과 같다.

```json
{
  "topic": "Pandas 데이터 병합",
  "teacher_transcript":
    "여기서는 두 데이터프레임을 id 기준으로 병합합니다.",
  "code": "result = pd.merge(left_df, right_df, on='id')",
  "student_level": "beginner"
}
```

주의해야 할 점은 `delta` 임시 결과가 발생할 때마다 AI 설명 API를 호출하지 않는 것이다.

```text
잘못된 방식

delta 1 → AI 호출
delta 2 → AI 호출
delta 3 → AI 호출
completed → AI 호출
```

이 방식은 비용이 증가하고 중복 설명이 생성될 수 있다.

```text
권장 방식

delta → 화면 자막만 갱신
completed → DB 저장
completed + 코드 변경 확정 → AI 설명 생성
```

---

# 18. 전사 종료 처리

```javascript
function stopTranscription() {
  if (microphoneStream) {
    microphoneStream
      .getTracks()
      .forEach((track) => track.stop());

    microphoneStream = null;
  }

  if (dataChannel) {
    dataChannel.close();
    dataChannel = null;
  }

  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }

  console.log("실시간 전사를 종료했습니다.");
}
```

다음 상황에서도 종료 처리가 필요하다.

```javascript
window.addEventListener("beforeunload", () => {
  stopTranscription();
});
```

수업 종료 버튼을 누르면 다음 순서로 처리한다.

```text
1. 마이크 입력 중지
2. 남은 최종 전사 이벤트 처리
3. 전사 기록 저장
4. WebRTC 연결 종료
5. 수업 상태를 종료로 변경
6. 수업 요약 생성
```

---

# 19. 네트워크 오류 및 재연결

## 19.1 감지해야 하는 상태

```javascript
peerConnection.addEventListener(
  "connectionstatechange",
  () => {
    const state = peerConnection.connectionState;

    console.log("WebRTC state:", state);

    if (
      state === "failed" ||
      state === "disconnected"
    ) {
      handleConnectionFailure();
    }
  },
);
```

## 19.2 재연결 정책 예시

```text
1차 실패
→ 즉시 재연결

2차 실패
→ 2초 후 재연결

3차 실패
→ 5초 후 재연결

계속 실패
→ 강사에게 네트워크 오류 표시
```

## 19.3 연결이 끊겼을 때 화면

```text
실시간 전사 연결이 일시적으로 끊겼습니다.
자동으로 다시 연결하고 있습니다.

[다시 연결]
```

## 19.4 반드시 고려할 문제

연결이 끊긴 동안의 음성은 OpenAI에 전달되지 않으므로 전사문이 누락될 수 있다.

실제 서비스에서는 다음 중 하나를 검토한다.

* 브라우저에서 짧은 오디오 버퍼 유지
* 수업 전체 오디오를 별도로 로컬 녹음
* 연결 복구 후 누락 구간을 파일 전사
* 강사가 누락된 전사문을 직접 수정할 수 있는 기능

---

# 20. 비용

`gpt-live-transcribe`의 공식 가격은 현재 오디오 1분당 약 `$0.017`이다.

## 20.1 50분 수업 비용

```text
$0.017 × 50분 = 약 $0.85
```

| 수업 횟수 |  전사 시간 | 예상 STT 비용 |
| ----: | -----: | --------: |
|    1회 |    50분 |   약 $0.85 |
|   10회 |   500분 |   약 $8.50 |
|   20회 | 1,000분 |  약 $17.00 |
|  100회 | 5,000분 |  약 $85.00 |

위 계산은 음성 전사 비용만 포함한다.

다음 비용은 별도로 발생할 수 있다.

* 코드 설명 생성
* 학생의 AI 질문
* 수업 요약 생성
* 백엔드 서버
* 데이터베이스
* 오디오 및 전사문 저장
* 모니터링과 로그 관리

## 20.2 비용 절감 방법

* 강사 음성을 한 번만 전사한다.
* 학생마다 OpenAI 세션을 생성하지 않는다.
* 수업 전 마이크 테스트 중에는 세션을 시작하지 않는다.
* 쉬는 시간에는 마이크 전송을 일시 중지한다.
* 임시 `delta`마다 AI 설명을 생성하지 않는다.
* 확정된 문장만 데이터베이스에 저장한다.
* 학생 질문에 입력 길이와 사용량 제한을 적용한다.
* 프로젝트별 예산과 사용량 경고를 설정한다.

---

# 21. 개인정보와 운영 시 주의사항

강사의 음성은 외부 API로 전송되므로 서비스 도입 전에 다음 사항을 확인해야 한다.

* 강사에게 음성 전사 사실 안내
* 수업 전사 동의 절차
* 학생 목소리가 함께 들어갈 가능성 안내
* 전사문 저장 기간 결정
* 원본 오디오 저장 여부 결정
* 전사문 열람 권한 설정
* 수업 종료 후 삭제 정책 수립
* 학교 또는 기관의 개인정보 처리 정책 확인
* 적용되는 법률과 계약 조건 검토

필요하지 않다면 원본 음성을 저장하지 않고 최종 전사문만 저장하는 방식도 검토할 수 있다.

---

# 22. 기능적 한계

## 22.1 전사 결과가 항상 정확한 것은 아니다

다음 상황에서는 오류가 발생할 수 있다.

* 교실 소음
* 학생들의 동시 발화
* 강사가 마이크에서 멀어짐
* 영어 개발 용어가 연속해서 등장
* 코드명과 일반 단어의 발음이 유사함
* 마이크 품질이 낮음
* 네트워크가 불안정함

## 22.2 키워드는 강제 사전이 아니다

`keywords`에 용어를 입력해도 해당 단어가 반드시 정확하게 출력되는 것은 아니다.

## 22.3 VAD는 화자 구분이 아니다

VAD는 음성의 시작과 끝을 감지하지만 선생님과 학생을 구분하지 않는다.

## 22.4 실시간 결과는 수정될 수 있다

임시 전사 결과는 최종 결과가 나오기 전까지 바뀔 수 있다.

## 22.5 60분 세션 제한

50분 수업은 가능하지만 수업 준비와 연장을 포함하면 새 세션이 필요할 수 있다.

## 22.6 실시간 화자 분리 제한

실시간 강의에서 여러 화자를 자동으로 정확하게 구분해야 한다면 별도의 녹음 후처리 또는 다른 전사 모델을 검토해야 한다.

---

# 23. 권장 데이터베이스 구조

## `classes`

```sql
CREATE TABLE classes (
    class_id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    teacher_id INTEGER NOT NULL,
    started_at TEXT,
    ended_at TEXT,
    status TEXT NOT NULL DEFAULT 'ready'
);
```

## `code_versions`

```sql
CREATE TABLE code_versions (
    code_version_id INTEGER PRIMARY KEY,
    class_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    language TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (class_id)
        REFERENCES classes(class_id)
);
```

## `transcripts`

```sql
CREATE TABLE transcripts (
    transcript_id INTEGER PRIMARY KEY,
    class_id INTEGER NOT NULL,
    item_id TEXT NOT NULL,
    sequence INTEGER NOT NULL,
    transcript TEXT NOT NULL,
    code_version_id INTEGER,
    elapsed_ms INTEGER,
    created_at TEXT NOT NULL,

    FOREIGN KEY (class_id)
        REFERENCES classes(class_id),

    FOREIGN KEY (code_version_id)
        REFERENCES code_versions(code_version_id)
);
```

## `ai_explanations`

```sql
CREATE TABLE ai_explanations (
    explanation_id INTEGER PRIMARY KEY,
    class_id INTEGER NOT NULL,
    transcript_id INTEGER,
    code_version_id INTEGER NOT NULL,
    explanation TEXT NOT NULL,
    created_at TEXT NOT NULL,

    FOREIGN KEY (class_id)
        REFERENCES classes(class_id),

    FOREIGN KEY (transcript_id)
        REFERENCES transcripts(transcript_id),

    FOREIGN KEY (code_version_id)
        REFERENCES code_versions(code_version_id)
);
```

---

# 24. 구현 우선순위

## 1단계: 기본 실시간 전사

* 강사 마이크 권한 요청
* 임시 토큰 발급
* WebRTC 연결
* `gpt-live-transcribe` 사용
* 임시 자막 출력
* 최종 전사문 출력

## 2단계: 전사 결과 저장

* 수업 ID 생성
* 최종 전사문 저장
* 발화 순서 저장
* 수업 경과 시간 저장

## 3단계: 학생 화면 방송

* 백엔드 WebSocket 구축
* 학생들에게 임시 자막 전달
* 최종 전사문 전달
* 연결 상태 표시

## 4단계: 코드와 연결

* 코드 변경 버전 저장
* 전사 시점의 코드 버전 연결
* 전사문 클릭 시 당시 코드 표시

## 5단계: AI 설명 생성

* 최종 전사문과 코드 결합
* 학생 수준에 맞는 설명 생성
* AI 탭에 결과 표시

## 6단계: 50분 운영 안정화

* 연결 상태 모니터링
* 자동 재연결
* 세션 시간 표시
* 45분 이후 세션 교체 준비
* 누락 전사 처리
* 비용과 사용량 모니터링

---

# 25. 최종 권장 설정

```json
{
  "type": "transcription",
  "audio": {
    "input": {
      "transcription": {
        "model": "gpt-live-transcribe",
        "prompt":
          "한국어로 진행되는 코딩 수업이다. " +
          "Python과 관련 라이브러리를 설명한다.",
        "keywords": [
          "Python",
          "print",
          "def",
          "return",
          "DataFrame",
          "Streamlit",
          "LangChain",
          "OpenAI",
          "FastAPI"
        ],
        "languages": ["ko", "en"],
        "delay": "low"
      },
      "noise_reduction": {
        "type": "near_field"
      },
      "turn_detection": {
        "type": "server_vad",
        "threshold": 0.5,
        "prefix_padding_ms": 300,
        "silence_duration_ms": 700
      }
    }
  }
}
```

---

# 26. 최종 체크리스트

## 보안

* [ ] 일반 API 키를 브라우저에 넣지 않았다.
* [ ] 일반 API 키는 백엔드 환경변수에 저장했다.
* [ ] 브라우저에는 임시 client secret만 전달한다.
* [ ] `.env`를 `.gitignore`에 추가했다.
* [ ] API 프로젝트별 예산 제한을 설정했다.

## 실시간 전사

* [ ] `gpt-live-transcribe`를 사용한다.
* [ ] 브라우저에서는 WebRTC를 사용한다.
* [ ] `delta`와 `completed`를 구분한다.
* [ ] 최종 전사문만 영구 저장한다.
* [ ] `item_id`를 기준으로 이벤트를 관리한다.
* [ ] 한국어와 영어를 `languages`에 등록했다.
* [ ] 수업별 개발 용어를 `keywords`에 등록했다.

## 강의실 환경

* [ ] 강사용 핀마이크 또는 헤드셋을 사용한다.
* [ ] `near_field` 또는 `far_field`를 환경에 맞게 설정했다.
* [ ] 키보드 소음 환경에서 테스트했다.
* [ ] 학생 발화가 함께 들어오는지 테스트했다.
* [ ] VAD 민감도와 침묵 시간을 조정했다.

## 50분 수업

* [ ] 수업 시작 버튼을 눌렀을 때만 세션을 생성한다.
* [ ] 세션 실행 시간을 화면에 표시한다.
* [ ] 45분 이후 세션 상태를 확인한다.
* [ ] 수업 연장에 대비한 재연결 방식을 마련했다.
* [ ] 연결 종료 후 마이크 트랙을 정리한다.
* [ ] 네트워크 오류 시 자동 재연결한다.

## 비용

* [ ] 강사 음성을 한 번만 전사한다.
* [ ] 학생마다 OpenAI 세션을 생성하지 않는다.
* [ ] 임시 자막마다 AI 설명을 호출하지 않는다.
* [ ] 사용량과 비용을 주기적으로 확인한다.
* [ ] 수업 1회당 예상 비용을 계산했다.

---

# 27. 결론

OpenAI Realtime Transcription을 코딩 수업 AI 도우미에 적용할 때는 다음 구성이 가장 적합하다.

```text
실시간 전사 모델
→ gpt-live-transcribe

강사 브라우저 연결
→ WebRTC

인증
→ 백엔드에서 client secret 발급

음성 구간 감지
→ OpenAI server VAD

노이즈 감소
→ 핀마이크: near_field

언어
→ ko + en

개발 용어
→ 수업별 keywords 적용

학생 전달
→ 자체 WebSocket 또는 SSE

저장
→ completed 이벤트만 영구 저장

50분 수업
→ 수업 시작 시 연결하고 연장 시 세션 교체

예상 STT 비용
→ 50분당 약 $0.85
```

핵심은 음성을 단순히 텍스트로 변환하는 것이 아니라, 다음 세 가지 데이터를 함께 관리하는 것이다.

```text
강사의 최종 전사문
+
전사 당시의 코드 버전
+
수업 시작 후 경과 시간
```

이 구조를 적용하면 학생은 강사의 설명을 실시간 자막으로 확인할 수 있고, 나중에는 특정 설명을 클릭해 당시 코드와 AI의 상세 설명까지 함께 확인할 수 있다.
