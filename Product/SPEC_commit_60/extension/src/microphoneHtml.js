'use strict';

function nonce() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index++) value += alphabet[Math.floor(Math.random() * alphabet.length)];
  return value;
}

function microphoneHtml(cspSource, testMode, suppliedNonce) {
  const scriptNonce = suppliedNonce || nonce();
  const title = testMode ? '마이크 테스트' : '강사 마이크 캡처';
  const detail = testMode
    ? '소리는 이 패널 안에서만 측정됩니다. 서버·STT에는 어떤 메시지도 보내지 않습니다.'
    : '캡처를 시작하면 오디오가 수업 서버를 거쳐 STT로 전달됩니다.';
  const mode = testMode ? 'test' : 'capture';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${scriptNonce}'; media-src blob:;">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { padding: 24px; color: var(--vscode-foreground); background: var(--vscode-editor-background); font-family: var(--vscode-font-family); }
    .meter { height: 24px; margin: 20px 0; overflow: hidden; border: 1px solid var(--vscode-input-border); border-radius: 4px; background: var(--vscode-input-background); }
    .level { width: 0; height: 100%; background: var(--vscode-progressBar-background); transition: width 80ms linear; }
    button { margin-right: 8px; padding: 7px 14px; color: var(--vscode-button-foreground); background: var(--vscode-button-background); border: 0; border-radius: 2px; }
    button:disabled { opacity: .55; }
    .status { margin-top: 16px; color: var(--vscode-descriptionForeground); }
    .error { color: var(--vscode-errorForeground); }
  </style>
</head>
<body data-mode="${mode}">
  <h1>${title}</h1>
  <p>${detail}</p>
  <div class="meter" role="meter" aria-label="마이크 입력 레벨"><div id="level" class="level"></div></div>
  <button id="start">시작</button><button id="stop" disabled>정지</button>
  <div id="status" class="status">대기 중</div>
  <script nonce="${scriptNonce}">
    (() => {
      const vscode = acquireVsCodeApi();
      const testMode = document.body.dataset.mode === 'test';
      const startButton = document.getElementById('start');
      const stopButton = document.getElementById('stop');
      const status = document.getElementById('status');
      const level = document.getElementById('level');
      let stream = null;
      let recorder = null;
      let audioContext = null;
      let frame = null;

      function setStatus(text, error) {
        status.textContent = text;
        status.className = error ? 'status error' : 'status';
      }

      function meter(mediaStream) {
        audioContext = new AudioContext();
        const source = audioContext.createMediaStreamSource(mediaStream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const values = new Uint8Array(analyser.fftSize);
        const draw = () => {
          analyser.getByteTimeDomainData(values);
          let sum = 0;
          for (const value of values) { const centered = (value - 128) / 128; sum += centered * centered; }
          level.style.width = Math.min(100, Math.sqrt(sum / values.length) * 280) + '%';
          frame = requestAnimationFrame(draw);
        };
        draw();
      }

      function mimeType() {
        if (!window.MediaRecorder) return '';
        const choices = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
        return choices.find((value) => MediaRecorder.isTypeSupported(value)) || '';
      }

      function encode(bytes) {
        let binary = '';
        const size = 0x8000;
        for (let offset = 0; offset < bytes.length; offset += size) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + size));
        }
        return btoa(binary);
      }

      async function start() {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          meter(stream);
          startButton.disabled = true;
          stopButton.disabled = false;
          if (testMode) {
            setStatus('로컬 레벨 측정 중 — 서버 전송 없음', false);
            return;
          }
          const selectedMime = mimeType();
          if (!window.MediaRecorder) throw new Error('이 환경은 MediaRecorder를 지원하지 않습니다.');
          recorder = selectedMime ? new MediaRecorder(stream, { mimeType: selectedMime }) : new MediaRecorder(stream);
          recorder.addEventListener('dataavailable', async (event) => {
            if (!event.data || !event.data.size) return;
            const bytes = new Uint8Array(await event.data.arrayBuffer());
            vscode.postMessage({ type: 'capture.chunk', data: encode(bytes) });
          });
          recorder.addEventListener('stop', () => vscode.postMessage({ type: 'capture.stop' }));
          recorder.start(250);
          vscode.postMessage({ type: 'capture.start', mimeType: recorder.mimeType || selectedMime || 'audio/webm' });
          setStatus('수업 서버로 캡처 중', false);
        } catch (error) {
          setStatus(error && error.message ? error.message : String(error), true);
          await stop(false);
        }
      }

      async function stop(notify) {
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else if (notify && !testMode) {
          vscode.postMessage({ type: 'capture.stop' });
        }
        recorder = null;
        if (stream) stream.getTracks().forEach((track) => track.stop());
        stream = null;
        if (frame) cancelAnimationFrame(frame);
        frame = null;
        if (audioContext) await audioContext.close();
        audioContext = null;
        level.style.width = '0';
        startButton.disabled = false;
        stopButton.disabled = true;
        setStatus('정지됨', false);
      }

      startButton.addEventListener('click', start);
      stopButton.addEventListener('click', () => stop(true));
      window.addEventListener('beforeunload', () => {
        if (stream) stream.getTracks().forEach((track) => track.stop());
      });
      window.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'capture.rejected') {
          setStatus(event.data.message || '수업 서버에 연결되지 않았습니다.', true);
          stop(false);
        }
      });
    })();
  </script>
</body>
</html>`;
}

module.exports = { nonce, microphoneHtml };
