'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {
  CLASSROOM_HEALTH_PROTOCOL,
  CLASSROOM_HEALTH_SERVICE,
  healthUrl,
  candidateServerUrls,
  isClassroomHealth,
  probeClassroomServer,
  discoverClassroomServerUrl,
} = require('../src/serverDiscovery');

/** @param {import('node:http').RequestListener} handler */
async function listen(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test server did not bind to a TCP port');
  return {
    server,
    url: `http://127.0.0.1:${address.port}`,
  };
}

async function closeServer(server) {
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
}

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
  const classroomHealth = JSON.stringify({
    ok: true,
    service: CLASSROOM_HEALTH_SERVICE,
    protocol: CLASSROOM_HEALTH_PROTOCOL,
    sessions: 0,
  });
  assert.equal(isClassroomHealth(200, classroomHealth), true);
  assert.equal(isClassroomHealth(200, '{"ok":true,"sessions":0}'), false);
  assert.equal(isClassroomHealth(404, '{"ok":true,"sessions":0}'), false);
  assert.equal(isClassroomHealth(200, '<html>another app</html>'), false);
});

test('probe rejects a response that closes before its declared body completes', async (t) => {
  const { server, url } = await listen((_request, response) => {
    response.writeHead(200, {
      'content-type': 'application/json',
      'content-length': 512,
    });
    response.write('{"ok":true');
    setImmediate(() => response.destroy());
  });
  t.after(() => closeServer(server));

  assert.equal(await probeClassroomServer(url, 200), false);
});

test('probe enforces an absolute deadline for a streaming response', async (t) => {
  const { server, url } = await listen((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.write(JSON.stringify({
      ok: true,
      service: CLASSROOM_HEALTH_SERVICE,
      protocol: CLASSROOM_HEALTH_PROTOCOL,
      sessions: 0,
    }));
  });
  t.after(() => closeServer(server));

  const startedAt = Date.now();
  assert.equal(await probeClassroomServer(url, 40), false);
  assert.ok(Date.now() - startedAt < 500, 'probe should settle near its deadline');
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
