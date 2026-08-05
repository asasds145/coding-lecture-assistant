'use strict';

const vscode = require('vscode');
const { microphoneHtml } = require('./microphoneHtml');
const { handleMicrophoneMessage } = require('./microphonePolicy');

class MicrophonePanel {
  constructor(clientProvider, keytermsProvider) {
    this.clientProvider = clientProvider;
    this.keytermsProvider = keytermsProvider;
    this.panel = null;
    this.captureActive = false;
  }

  open(testMode) {
    if (this.panel) this.panel.dispose();
    const panel = vscode.window.createWebviewPanel(
      testMode ? 'codingLecture.microphoneTest' : 'codingLecture.microphoneCapture',
      testMode ? '마이크 테스트 (로컬 전용)' : '강사 마이크 캡처',
      vscode.ViewColumn.Beside,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    this.panel = panel;
    this.captureActive = false;
    panel.webview.html = microphoneHtml(panel.webview.cspSource, !!testMode);
    const messageDisposable = panel.webview.onDidReceiveMessage((message) => {
      const client = this.clientProvider();
      const result = handleMicrophoneMessage({
        testMode,
        message,
        client,
        captureActive: this.captureActive,
        keyterms: this.keytermsProvider(),
      });
      this.captureActive = result.captureActive;
      if (result.rejected) panel.webview.postMessage({ type: 'capture.rejected', message: '먼저 수업 방송을 시작하세요.' });
    });
    panel.onDidDispose(() => {
      messageDisposable.dispose();
      if (this.panel === panel) this.panel = null;
      if (!testMode) this._stopNetworkCapture();
    });
    return panel;
  }

  stopCapture() {
    this._stopNetworkCapture();
    if (this.panel) this.panel.dispose();
  }

  dispose() {
    this.stopCapture();
  }

  _stopNetworkCapture() {
    if (!this.captureActive) return;
    this.captureActive = false;
    const client = this.clientProvider();
    if (client) client.stopAudio();
  }
}

module.exports = { MicrophonePanel };
