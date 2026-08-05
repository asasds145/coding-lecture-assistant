---
제목: 실시간 코딩 강의를 위한 음성 인식 기술 비교
작성자: 김한솔
종류: 자료
날짜: 2026-08-05
---

# 실시간 코딩 강의를 위한 음성 인식 기술 비교

## 조사 목적

선생님이 로컬 IDE에서 코드를 작성하며 설명하는 수업에서 다음 데이터를 학생에게
실시간으로 전달하려 한다.

- 선생님의 실시간 발화 자막
- 현재 작성 중인 코드
- 발화와 관련된 코드 문장·블록·함수
- 학생별 개인 LLM API가 생성한 맞춤 설명

이 문서에서는 음성 인식 후보를 비교하고, Deepgram을 MVP 후보로 선택할 이유와
검증해야 할 한계를 정리한다.

## 핵심 결론

> [!important]
> Deepgram을 추천하는 이유는 한국어 정확도가 무조건 가장 좋기 때문이 아니다.
> **WebSocket 실시간 전사, 단어별 시간·신뢰도, 발화 종료 감지, 코드 용어 힌트,
> 낮은 초기 비용**이 발화와 코드 변경 시점을 연결하는 현재 설계에 잘 맞기 때문이다.

MVP의 1차 후보는 Deepgram Nova-3로 두되, 실제 코딩 강의 녹음으로 OpenAI
GPT Live Transcribe와 비교한 후 확정한다. 외부 음성 전송이 허용되지 않거나 장기
운영비가 중요해지면 faster-whisper 기반 로컬 전사를 후속 후보로 검토한다.

## 현재 데이터 흐름

![실시간 코딩 강의 전달 흐름](realtime-lecture-flow@2x.png)

[SVG 원본](realtime-lecture-flow.svg)

```text
선생님 마이크
  → 수업 서버
  → Deepgram 실시간 전사
  → 발화 시간 정보
  → 코드 AST 의미 단위와 연결
  → 기존 WebSocket으로 학생에게 공통 수업 원본 방송
  → 학생별 개인 LLM API로 맞춤 설명 생성
```

서버는 공통 AI 설명을 생성하지 않는다. 서버가 관리하는 것은 다음과 같은 공통
수업 원본이다.

- `transcript.partial`: 수정될 수 있는 실시간 자막
- `transcript.final`: 확정된 발화
- `code.patch`: 코드 변경분
- `code.unit.completed`: 완성된 AST 문장·블록·함수
- `file.snapshot`: 최초 접속·재접속을 위한 현재 코드
- `session.ended`: 수업 종료

학생 화면은 이 데이터에 학생의 수준·선호·질문 기록을 더해 개인 LLM API를
호출한다.

## WebSocket 통신 결정

교사 측 데이터 수집과 학생 측 수업 이벤트 수신을 모두 WebSocket으로 통일한다.
학생이 서버에 질문이나 반응을 보내지 않더라도 이미 WebSocket 연결과 이벤트 처리
구조가 있으므로, 학생 전달만을 위한 별도 단방향 연결을 추가하지 않는다.

```text
선생님 VS Code ─WebSocket─▶ 수업 서버
선생님 마이크  ─WebSocket─▶ 수업 서버 ─WebSocket─▶ Deepgram
                                  │
                                  ├─WebSocket─▶ 학생 A
                                  ├─WebSocket─▶ 학생 B
                                  └─WebSocket─▶ 학생 C
```

수업 서버는 교사에게 받은 이벤트를 세션별 학생 WebSocket 연결에 방송한다. 학생은
받은 공통 수업 원본을 자신의 개인 LLM API에 전달하고, 생성된 설명을 자기 화면에만
표시한다.

WebSocket은 연결이 끊긴 동안의 메시지를 자동으로 복구하지 않으므로 모든 수업
이벤트에 `sessionId`, `sequence`, `timestamp`를 포함한다. 학생이 재접속하면 마지막으로
받은 `sequence` 이후 이벤트를 요청한다. 서버가 해당 구간을 보관하지 않았거나 차이가
크면 최신 `file.snapshot`과 최근 확정 발화를 다시 전송한다.

## 후보 기술 비교

| 기준 | Deepgram Nova-3 | OpenAI GPT Live Transcribe | Google STT V2 | Azure Speech | 로컬 faster-whisper |
| --- | --- | --- | --- | --- | --- |
| 한국어 | 지원 | 지원 가능 | 지원 | `ko-KR` 지원 | Whisper 다국어 모델 |
| 실시간 중간 자막 | 지원 | 지원 | 지원 | 지원 | 별도 구현 필요 |
| 단어별 시간 | 지원 | 미지원 | 지원 가능 | 지원 가능 | 지원 |
| 단어별 신뢰도 | 지원 | 미지원 | 지원 가능 | 지원 가능 | 제한적 |
| 발화 종료 감지 | 세밀하게 설정 | VAD·수동 commit | 지원 | 지원 | 직접 구현 |
| 코드 용어 보정 | Keyterm Prompting | Keywords | Phrase adaptation | Phrase list | 프롬프트·후처리 |
| 스트리밍 연결 | WebSocket | WebSocket·WebRTC | gRPC만 지원 | Speech SDK | 로컬 프로세스 |
| 운영 난이도 | 낮음 | 낮음 | 중간 | 중간 | 높음 |
| 외부 음성 전송 | 필요 | 필요 | 필요 | 필요 | 불필요 |
| 주요 장점 | 시간 정렬과 구현 편의 | 전사·LLM 생태계 통합 | 성숙한 클라우드 기능 | Microsoft 환경 통합 | API 비용·외부 전송 없음 |

한국어 정확도는 업체별 공식 문서만으로 공정하게 비교할 수 없다. 동일한 마이크,
강의자, 코드 용어, 소음 조건을 사용한 자체 평가가 필요하다.

## Deepgram이 현재 설계에 적합한 이유

### 1. 발화와 코드 변경 시점을 연결할 수 있다

Deepgram은 스트리밍 결과에 단어별 시작·종료 시간과 신뢰도를 포함한다.

```json
{
  "word": "확인합니다",
  "start": 12.31,
  "end": 12.84,
  "confidence": 0.96
}
```

서버는 다음 두 사건을 같은 수업 타임라인에서 비교할 수 있다.

```text
12.1초  선생님이 if 블록 작성 완료
12.3초  “여기서는 점수가 80 이상인지 확인합니다”
```

이 시간 정보는 발화를 방금 완성된 `if` 블록과 연결하는 근거가 된다. 반면 현재
OpenAI `gpt-live-transcribe`는 공식 문서상 단어별 시간, 화자 정보, 전사 신뢰도를
반환하지 않는다. OpenAI를 사용하면 발화 단위 연결은 가능하지만 정밀한 시간 정렬을
애플리케이션에서 별도로 보완해야 한다.

### 2. 자막 확정과 발화 종료를 구분한다

Deepgram은 다음 두 상태를 구분한다.

- `is_final`: 해당 자막 구간이 더 이상 수정되지 않음
- `speech_final`: 화자가 멈춰 하나의 발화가 끝났다고 판단

```text
“여기서는…”        is_final=true, speech_final=false
“점수를 비교합니다” is_final=true, speech_final=true
```

서버는 여러 확정 구간을 조립하다가 `speech_final=true`가 왔을 때 학생에게 하나의
완결된 발화로 보낼 수 있다. 학생 개인 LLM도 이 시점에만 호출하면 불필요한 요청을
줄일 수 있다. 강의 중간의 짧은 멈춤을 문장 종료로 오인하지 않도록 endpointing 값을
약 300~500ms에서 실험한다.

### 3. 서버에서 WebSocket으로 연결하기 쉽다

현재 구조는 선생님이 Deepgram에 직접 연결하지 않고 수업 서버가 오디오를 중계한다.

```text
선생님 마이크 → 우리 서버 → Deepgram WebSocket
```

이 구조는 Deepgram API 키를 서버에만 보관할 수 있다. Google Speech-to-Text의
실시간 스트리밍은 gRPC만 지원하므로 가벼운 WebSocket 중계 구조보다 설정 부담이
크다.

### 4. 프로그래밍 용어를 힌트로 제공할 수 있다

코딩 강의에서는 다음 단어가 일반 한국어 STT에서 잘못 인식될 수 있다.

```text
useEffect
Tree-sitter
async/await
props
calculateAverage
```

Deepgram Nova-3의 Keyterm Prompting에 현재 파일의 변수명, 함수명, 라이브러리명을
제공하면 해당 용어를 인식할 가능성을 높일 수 있다. 이 기능은 Deepgram만의 독점
기능은 아니다. OpenAI는 `keywords`, Google은 Phrase adaptation, Azure는 Phrase
list를 제공한다.

### 5. MVP 비용이 비교적 낮다

2026-08-05 공식 가격표 기준 참고값은 다음과 같다.

- Deepgram Nova-3 단일 언어 스트리밍: 약 0.29달러/시간
- Deepgram Keyterm Prompting: 약 0.078달러/시간 추가
- Google STT V2 표준 구간: 약 0.96달러/시간
- Deepgram 신규 계정: 200달러 무료 크레딧

가격은 변경될 수 있으므로 구현 시점에 다시 확인한다. Deepgram 비용에는 학생별
LLM API 비용, 수업 서버, 데이터베이스, 녹음 저장 비용이 포함되지 않는다.

## 다른 후보가 더 적합한 경우

### OpenAI GPT Live Transcribe

다음 조건이라면 유력하다.

- 단어별 정밀 정렬보다 발화 전체 연결이면 충분하다.
- 전사와 LLM 관련 기술을 같은 생태계로 통합하고 싶다.
- 한국어와 영어 코드 용어가 자주 섞인다.
- `prompt`, `keywords`, 복수 언어 힌트를 적극적으로 사용한다.

현재 설계에서 가장 큰 약점은 단어별 시간과 신뢰도 정보가 없다는 점이다.

### Google Speech-to-Text V2

다음 조건이라면 유력하다.

- 이미 Google Cloud와 IAM을 사용한다.
- 기업형 로깅·모니터링·권한 관리가 중요하다.
- Phrase adaptation과 상세 인식 결과가 필요하다.
- gRPC 운영이 부담되지 않는다.

기능은 충분하지만 현재 MVP 기준으로는 Deepgram보다 비용과 설정 부담이 크다.

### Azure Speech

다음 조건이라면 유력하다.

- 학교가 Azure·Microsoft 계정을 사용한다.
- Teams·Microsoft Entra와 연동한다.
- 한국어 Phrase List 또는 화자 구분이 필요하다.
- Speech SDK를 사용하는 것이 편하다.

Azure 기반 시스템이 아니라면 초기 계정·리소스·SDK 설정이 추가된다.

### faster-whisper

다음 조건이라면 유력하다.

- 강의 음성을 외부 서비스로 보낼 수 없다.
- 인터넷이 없는 교실에서도 작동해야 한다.
- NVIDIA GPU 서버가 이미 있다.
- 장기적으로 STT API 사용료를 없애고 싶다.

API 사용료가 없고 단어별 시간도 지원하지만 GPU·CUDA 설치, 오디오 분할, VAD,
중간 자막, 구간 중복 제거, 연결 복구와 확장을 직접 구현해야 한다. 기본 라이브러리는
파일·구간 전사 중심이므로 실시간 정책을 별도로 결합해야 한다.

## MVP 권장 구성

```text
model: nova-3
language: ko-KR
interim_results: true
punctuate: true
smart_format: true
endpointing: 300~500ms 범위에서 실험
keyterm: 현재 코드에서 추출한 함수명·변수명·라이브러리명
```

학생별 설명 생성은 서버에서 수행하지 않는다. 서버는 확정 발화와 관련 코드 단위를
기존 WebSocket 연결로 방송하고, 각 학생 환경이 자신의 LLM API로 설명을 생성한다.

## 최종 선정 전 비교 실험

같은 30~60분 분량의 실제 코딩 강의 음성을 Deepgram과 OpenAI에 입력한다. 가능하면
Google STT도 비교군에 포함한다.

| 측정 항목 | 측정 방법 |
| --- | --- |
| 한국어 오류율 | 사람이 작성한 정답 전사와 CER·WER 비교 |
| 코드 용어 인식률 | 함수명·변수명·라이브러리명의 정확한 인식 비율 |
| 중간 자막 지연 | 발화 후 첫 자막까지 p50·p95 시간 |
| 최종 자막 지연 | 발화 종료 후 확정 결과까지 p50·p95 시간 |
| 발화 종료 정확도 | 문장 중간 분리·여러 문장 합침 오류 수 |
| 코드 연결률 | 올바른 AST 의미 단위와 연결된 발화 비율 |
| 연결 안정성 | 긴 침묵·네트워크 재연결·장시간 수업 실패 횟수 |
| 비용 | 실제 처리 시간 기준 1시간당 비용 |

30~60분 테스트 결과로 다음 기준을 통과한 서비스를 선택한다.

1. 코드 핵심 용어를 학생이 이해할 수 있을 정도로 안정적으로 인식한다.
2. 발화와 코드 블록을 연결할 시간 정보가 충분하다.
3. 자막 확정 지연이 수업 흐름을 방해하지 않는다.
4. 1~2시간 연속 수업에서 연결이 안정적이다.
5. 예상 수업 수와 사용자 수에서 비용을 감당할 수 있다.

## 참고 자료

- [Deepgram 모델 및 한국어 지원](https://developers.deepgram.com/docs/models-languages-overview/)
- [Deepgram Endpointing과 Interim Results](https://developers.deepgram.com/docs/understand-endpointing-interim-results)
- [Deepgram 스트리밍 응답](https://developers.deepgram.com/docs/endpointing)
- [Deepgram Keyterm Prompting](https://developers.deepgram.com/docs/keyterm)
- [Deepgram 가격](https://deepgram.com/pricing)
- [OpenAI Realtime Transcription](https://developers.openai.com/api/docs/guides/realtime-transcription)
- [Google Streaming Recognition](https://cloud.google.com/speech-to-text/docs/streaming-recognize)
- [Google StreamingRecognitionResult](https://cloud.google.com/speech-to-text/v2/docs/reference/rest/v2/StreamingRecognitionResult)
- [Google Speech-to-Text 가격](https://cloud.google.com/speech-to-text/pricing)
- [Azure Speech-to-Text](https://learn.microsoft.com/ko-kr/azure/ai-services/speech-service/speech-to-text)
- [Azure Speech 언어 지원](https://learn.microsoft.com/ko-kr/azure/ai-services/speech-service/language-support)
- [faster-whisper 공식 저장소](https://github.com/SYSTRAN/faster-whisper)
