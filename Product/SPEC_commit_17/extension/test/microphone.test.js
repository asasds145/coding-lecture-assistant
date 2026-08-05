'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { microphoneHtml, nonce } = require('../src/microphoneHtml');
const { handleMicrophoneMessage } = require('../src/microphonePolicy');

function spyClient() {
  const calls = [];
  return {
    calls,
    startAudio(...args) { calls.push(['startAudio', ...args]); },
    sendBinary(...args) { calls.push(['sendBinary', ...args]); },
    stopAudio(...args) { calls.push(['stopAudio', ...args]); },
  };
}

test('microphone test mode forwards zero audio or STT messages', () => {
  const client = spyClient();
  let active = false;
  for (const message of [
    { type: 'capture.start', mimeType: 'audio/webm' },
    { type: 'capture.chunk', data: 'AQID' },
    { type: 'capture.stop' },
  ]) {
    active = handleMicrophoneMessage({
      testMode: true,
      message,
      client,
      captureActive: active,
      keyterms: ['Tree-sitter'],
    }).captureActive;
  }
  assert.deepEqual(client.calls, []);
  assert.equal(active, false);
});

test('capture mode sends start, binary chunk, then stop', () => {
  const client = spyClient();
  let result = handleMicrophoneMessage({
    testMode: false,
    message: { type: 'capture.start', mimeType: 'audio/webm' },
    client,
    captureActive: false,
    keyterms: ['useEffect'],
  });
  result = handleMicrophoneMessage({
    testMode: false,
    message: { type: 'capture.chunk', data: 'AQID' },
    client,
    captureActive: result.captureActive,
  });
  result = handleMicrophoneMessage({
    testMode: false,
    message: { type: 'capture.stop' },
    client,
    captureActive: result.captureActive,
  });
  assert.deepEqual(client.calls, [
    ['startAudio', 'audio/webm', ['useEffect']],
    ['sendBinary', 'AQID'],
    ['stopAudio'],
  ]);
  assert.equal(result.captureActive, false);
});

test('microphone webview has a nonce CSP and explicit local-only test copy', () => {
  const value = nonce();
  assert.equal(value.length, 32);
  const html = microphoneHtml('vscode-webview:', true, 'fixedNonce');
  assert.match(html, /script-src 'nonce-fixedNonce'/);
  assert.match(html, /서버·STT에는 어떤 메시지도 보내지 않습니다/);
  assert.match(html, /data-mode="test"/);
});
