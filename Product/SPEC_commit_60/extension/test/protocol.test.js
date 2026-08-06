'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildInstructorUrl,
  buildConsoleUrl,
  isSecureConsoleOrigin,
  buildViewerUrl,
  normalizeViewerUrl,
  getLanAddress,
  sanitizeEvent,
  parseIncoming,
} = require('../src/protocol');

/** @type {Record<string, import('os').NetworkInterfaceInfo[]>} */
const NETWORKS = {
  lo0: [{
    address: '127.0.0.1', family: 'IPv4', internal: true,
    netmask: '255.0.0.0', mac: '00:00:00:00:00:00', cidr: '127.0.0.1/8',
  }],
  en0: [{
    address: '192.168.20.44', family: 'IPv4', internal: false,
    netmask: '255.255.255.0', mac: '00:00:00:00:00:01', cidr: '192.168.20.44/24',
  }],
};

test('instructor URL always uses /ws and encoded instructor query parameters', () => {
  const result = new URL(buildInstructorUrl('http://localhost:4100/old?x=1', '수업 A', 'a&b'));
  assert.equal(result.protocol, 'ws:');
  assert.equal(result.pathname, '/ws');
  assert.equal(result.searchParams.get('role'), 'instructor');
  assert.equal(result.searchParams.get('sessionId'), '수업 A');
  assert.equal(result.searchParams.get('code'), 'a&b');
  assert.equal(result.searchParams.has('x'), false);
});

test('viewer URL replaces loopback with a private LAN IPv4 address', () => {
  assert.equal(getLanAddress(NETWORKS), '192.168.20.44');
  const result = new URL(buildViewerUrl('ws://127.0.0.1:3000', 'classroom', '1234', NETWORKS));
  assert.equal(result.href, 'http://192.168.20.44:3000/?sessionId=classroom&code=1234');
});

test('viewer URL preserves an explicitly configured remote host', () => {
  const result = new URL(buildViewerUrl('wss://lecture.example.test/base', 's1', '', NETWORKS));
  assert.equal(result.protocol, 'https:');
  assert.equal(result.hostname, 'lecture.example.test');
  assert.equal(result.searchParams.get('sessionId'), 's1');
});

test('session.ready loopback viewer URL is normalized back to the LAN host', () => {
  const result = new URL(normalizeViewerUrl(
    'http://127.0.0.1:3000/?sessionId=classroom',
    'ws://127.0.0.1:3000',
    'classroom',
    '',
    NETWORKS
  ));
  assert.equal(result.hostname, '192.168.20.44');
  assert.equal(result.searchParams.get('sessionId'), 'classroom');
});

test('outbound events omit fields assigned by the server', () => {
  assert.deepEqual(
    sanitizeEvent({ type: 'output', stream: 'stdout', text: 'ok', sessionId: 'bad', sequence: 3, timestamp: 4 }),
    { type: 'output', stream: 'stdout', text: 'ok' }
  );
  assert.throws(() => sanitizeEvent({ type: 'unknown' }), /Unsupported/);
});

test('incoming JSON parser rejects malformed and oversized messages', () => {
  assert.deepEqual(parseIncoming(Buffer.from('{"type":"clients","count":2}')), { type: 'clients', count: 2 });
  assert.equal(parseIncoming('{not json'), null);
  assert.equal(parseIncoming(JSON.stringify({ count: 2 })), null);
  assert.equal(parseIncoming('x'.repeat(20), 10), null);
});

test('console URL keeps the loopback host that the viewer URL deliberately swaps out', () => {
  assert.equal(
    buildConsoleUrl('ws://127.0.0.1:3000', 'class-7', ''),
    'http://127.0.0.1:3000/console.html?sessionId=class-7'
  );
  assert.equal(
    buildConsoleUrl('http://127.0.0.1:3000', 'class-7', '4321'),
    'http://127.0.0.1:3000/console.html?sessionId=class-7&code=4321'
  );
  assert.equal(
    buildConsoleUrl('wss://lecture.example', 'class-7', ''),
    'https://lecture.example/console.html?sessionId=class-7'
  );
  assert.throws(() => buildConsoleUrl('ws://127.0.0.1:3000', '  ', ''), /sessionId/);
});

test('only loopback or https origins can reach getUserMedia', () => {
  assert.equal(isSecureConsoleOrigin('http://127.0.0.1:3000/console.html'), true);
  assert.equal(isSecureConsoleOrigin('http://localhost:3000/console.html'), true);
  assert.equal(isSecureConsoleOrigin('https://lecture.example/console.html'), true);
  // The LAN address that buildViewerUrl hands to students is exactly the case
  // that must not be offered to the instructor console.
  assert.equal(isSecureConsoleOrigin('http://10.10.0.86:3000/console.html'), false);
  assert.equal(isSecureConsoleOrigin('not a url'), false);
});
