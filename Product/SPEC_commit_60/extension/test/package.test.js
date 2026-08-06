'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('manifest contributes every instructor command and required setting', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const commands = new Set(manifest.contributes.commands.map((item) => item.command));
  for (const command of [
    'codingLecture.start',
    'codingLecture.stop',
    'codingLecture.copyUrl',
    'codingLecture.pin',
    'codingLecture.unpin',
    'codingLecture.runPython',
    'codingLecture.stopRun',
    'codingLecture.openConsole',
  ]) assert.equal(commands.has(command), true, command);

  // The webview microphone commands are gone on purpose: VS Code blocks
  // getUserMedia for the vscode-webview:// origin, so shipping them would only
  // offer the instructor a button that can never work.
  for (const removed of ['codingLecture.captureMicrophone', 'codingLecture.microphoneTest']) {
    assert.equal(commands.has(removed), false, removed);
  }

  const settings = manifest.contributes.configuration.properties;
  for (const setting of ['serverUrl', 'sessionId', 'accessCode', 'throttleMs', 'exposeAll', 'pythonCommand', 'keyterms']) {
    assert.ok(settings[`codingLecture.${setting}`]);
  }
  assert.equal(settings['codingLecture.throttleMs'].default, 60);
  assert.equal(manifest.main, './src/extension.js');
  assert.equal(manifest.type, undefined);
});
