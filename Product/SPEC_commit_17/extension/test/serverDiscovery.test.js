'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  healthUrl,
  candidateServerUrls,
  isClassroomHealth,
  discoverClassroomServerUrl,
} = require('../src/serverDiscovery');

test('health URL converts websocket origins and removes classroom query parameters', () => {
  assert.equal(
    healthUrl('ws://127.0.0.1:3000/ws?role=instructor&sessionId=classroom3').toString(),
    'http://127.0.0.1:3000/health'
  );
});

test('loopback discovery keeps the preferred URL first and adds known fallback ports', () => {
  assert.deepEqual(candidateServerUrls('ws://127.0.0.1:3200'), [
    'ws://127.0.0.1:3200/',
    'ws://127.0.0.1:3000/',
    'ws://127.0.0.1:3100/',
  ]);
  assert.deepEqual(candidateServerUrls('wss://lecture.example.test'), ['wss://lecture.example.test/']);
});

test('health response must identify the classroom server', () => {
  assert.equal(isClassroomHealth(200, '{"ok":true,"sessions":0}'), true);
  assert.equal(isClassroomHealth(404, '{"ok":true,"sessions":0}'), false);
  assert.equal(isClassroomHealth(200, '<html>another app</html>'), false);
});

test('discovery skips another app and selects the active classroom port', async () => {
  const checked = [];
  const result = await discoverClassroomServerUrl('ws://127.0.0.1:3000', {
    probe: async (candidate) => {
      checked.push(candidate);
      return candidate === 'ws://127.0.0.1:3100/';
    },
  });
  assert.equal(result, 'ws://127.0.0.1:3100/');
  assert.deepEqual(checked, ['ws://127.0.0.1:3000/', 'ws://127.0.0.1:3100/']);
});
