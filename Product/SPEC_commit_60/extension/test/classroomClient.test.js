'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { ClassroomClient } = require('../src/classroomClient');

class FakeWebSocket extends EventEmitter {
  static instances = [];

  constructor(url) {
    super();
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeWebSocket.instances.push(this);
  }

  open() {
    this.readyState = 1;
    this.emit('open');
  }

  send(data, callback) {
    if (this.readyState !== 1) throw new Error('socket is closed');
    this.sent.push(data);
    if (callback) callback();
  }

  receive(message) {
    this.emit('message', Buffer.from(JSON.stringify(message)), false);
  }

  drop() {
    this.readyState = 3;
    this.emit('close', 1006, Buffer.from('network'));
  }

  close(code, reason) {
    this.readyState = 3;
    this.emit('close', code, Buffer.from(reason || ''));
  }
}

function makeClient(options = {}) {
  FakeWebSocket.instances = [];
  return new ClassroomClient(Object.assign({
    serverUrl: 'ws://127.0.0.1:3000',
    sessionId: 'classroom',
    accessCode: 'code',
    WebSocketImpl: FakeWebSocket,
  }, options));
}

function decoded(socket) {
  return socket.sent.map((item) => Buffer.isBuffer(item) ? item : JSON.parse(item));
}

test('queues while connecting and coalesces tree and unsolicited snapshots', () => {
  const client = makeClient();
  client.sendEvent({ type: 'tree', roots: [{ name: 'old' }] });
  client.sendEvent({ type: 'tree', roots: [{ name: 'new' }] });
  client.sendEvent({ type: 'file.snapshot', path: '0:a.py', content: '1' });
  client.sendEvent({ type: 'file.snapshot', path: '0:a.py', content: '2' });
  client.connect();
  const socket = FakeWebSocket.instances[0];
  assert.match(socket.url, /role=instructor/);
  socket.open();
  assert.deepEqual(decoded(socket), [
    { type: 'tree', roots: [{ name: 'new' }] },
    { type: 'file.snapshot', path: '0:a.py', content: '2' },
  ]);
  client.close();
});

test('emits supported incoming server messages', async () => {
  const client = makeClient();
  client.connect();
  const socket = FakeWebSocket.instances[0];
  socket.open();
  const received = new Promise((resolve) => client.once('file.request', resolve));
  socket.receive({ type: 'file.request', path: '0:main.py', requestId: 'r1' });
  assert.deepEqual(await received, { type: 'file.request', path: '0:main.py', requestId: 'r1' });
  client.close();
});

test('automatically reconnects and restarts audio before queued binary chunks', () => {
  const timers = [];
  const client = makeClient({
    setTimer(callback, delay) {
      const timer = { callback, delay, cancelled: false };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) { timer.cancelled = true; },
  });
  client.connect();
  const first = FakeWebSocket.instances[0];
  first.open();
  client.startAudio('audio/webm;codecs=opus', ['Tree-sitter']);
  first.drop();
  client.sendBinary(Buffer.from([1, 2, 3]));
  assert.equal(timers.length, 1);
  timers[0].callback();
  const second = FakeWebSocket.instances[1];
  second.open();
  const sent = decoded(second);
  assert.deepEqual(sent[0], {
    type: 'audio.start',
    mimeType: 'audio/webm;codecs=opus',
    keyterms: ['Tree-sitter'],
  });
  assert.deepEqual(sent[1], Buffer.from([1, 2, 3]));
  client.close();
});

test('ending a session sends session.end exactly once and disables reconnect', async () => {
  const client = makeClient();
  client.connect();
  const socket = FakeWebSocket.instances[0];
  socket.open();
  await client.endSessionAndClose();
  assert.deepEqual(decoded(socket), [{ type: 'session.end' }]);
  assert.equal(client.shouldReconnect, false);
});

test('server-owned common fields are never serialized', () => {
  const client = makeClient();
  client.connect();
  const socket = FakeWebSocket.instances[0];
  socket.open();
  client.sendEvent({ type: 'runStart', fileName: 'main.py', sessionId: 'wrong', sequence: 99, timestamp: 1 });
  assert.deepEqual(decoded(socket), [{ type: 'runStart', fileName: 'main.py' }]);
  client.close();
});
