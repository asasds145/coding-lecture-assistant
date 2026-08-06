'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync, mkdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const WebSocket = require('ws');

const { ClassroomServer } = require('../src/classroom-server');
const { ClassroomStore } = require('../src/store');

class FakeDeepgramAdapter {
  constructor() {
    this.connectCalls = [];
    this.connections = [];
  }

  connect(options) {
    this.connectCalls.push(options);
    const connection = {
      audio: [], finalizeCalls: 0, closeCalls: 0,
      sendAudio(chunk) { this.audio.push(Buffer.from(chunk)); return true; },
      finalize() { this.finalizeCalls += 1; },
      close() { this.closeCalls += 1; }
    };
    this.connections.push(connection);
    return connection;
  }

  emit(index, transcript) {
    this.connectCalls[index].onTranscript(transcript);
  }
}

function openClient(url) {
  const ws = new WebSocket(url);
  const queue = [];
  const history = [];
  const waiters = [];

  function dispatch(message) {
    history.push(message);
    const waiterIndex = waiters.findIndex((waiter) => waiter.matches(message));
    if (waiterIndex >= 0) {
      const [waiter] = waiters.splice(waiterIndex, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else {
      queue.push(message);
    }
  }
  ws.on('message', (data) => dispatch(JSON.parse(data.toString())));

  const opened = new Promise((resolveOpen, reject) => {
    ws.once('open', resolveOpen);
    ws.once('error', reject);
  });

  function next(type, predicate = () => true, timeoutMs = 2_000) {
    const matches = (message) => message.type === type && predicate(message);
    const queuedIndex = queue.findIndex(matches);
    if (queuedIndex >= 0) return Promise.resolve(queue.splice(queuedIndex, 1)[0]);
    return new Promise((resolveNext, reject) => {
      const waiter = { matches, resolve: resolveNext };
      waiter.timer = setTimeout(() => {
        const index = waiters.indexOf(waiter);
        if (index >= 0) waiters.splice(index, 1);
        reject(new Error(`timed out waiting for ${type}; history=${JSON.stringify(history)}`));
      }, timeoutMs);
      waiters.push(waiter);
    });
  }

  return { ws, opened, next, history };
}

async function makeHarness(t, options = {}) {
  const store = new ClassroomStore(':memory:');
  const deepgram = new FakeDeepgramAdapter();
  const server = new ClassroomServer({
    host: '127.0.0.1', port: 0, store, deepgramAdapter: deepgram,
    astDebounceMs: 15,
    inspectPythonAst: async (content) => content.includes('incomplete') ? null : ({
      unitKind: 'Assign', range: { startLine: 1, endLine: 1 }
    }),
    ...options
  });
  const address = await server.start();
  const clients = [];
  t.after(async () => {
    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.CLOSED) client.ws.terminate();
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 5));
    await server.stop();
    store.close();
  });
  const wsBase = `ws://127.0.0.1:${address.port}/ws`;
  async function connect(role, sessionId = 'lesson-1', code = '2468', autoResume = true) {
    const client = openClient(`${wsBase}?role=${role}&sessionId=${sessionId}&code=${encodeURIComponent(code)}`);
    clients.push(client);
    await client.opened;
    if (role === 'student' && autoResume) {
      client.ws.send(JSON.stringify({ type: 'session.resume', afterSequence: 0 }));
    }
    return client;
  }
  return { server, store, deepgram, clients, connect, address };
}

function assertSequenced(event, sessionId = 'lesson-1') {
  assert.equal(event.sessionId, sessionId);
  assert.equal(Number.isSafeInteger(event.sequence), true);
  assert.match(event.timestamp, /^\d{4}-\d{2}-\d{2}T/);
}

test('broadcast, Deepgram, AST, persistence, and idempotent end work together', async (t) => {
  const { connect, deepgram, store } = await makeHarness(t);
  const instructor = await connect('instructor');
  const ready = await instructor.next('session.ready');
  assert.equal(ready.count, 0);
  assert.match(ready.viewerUrl, /\?sessionId=lesson-1&code=2468/);

  const student = await connect('student');
  const connected = await student.next('session.connected');
  assert.equal(Number.isSafeInteger(connected.currentSequence), true);
  assert.equal((await instructor.next('clients', (event) => event.count === 1)).count, 1);
  assertSequenced(await student.next('clients', (event) => event.count === 1));

  instructor.ws.send(JSON.stringify({ type: 'tree', roots: [{ path: '0:', children: [
    { path: '0:main.py', name: 'main.py' }, { path: '0:.env', name: '.env' }
  ] }] }));
  const tree = await student.next('tree');
  assertSequenced(tree);
  assert.deepEqual(tree.roots[0].children.map((node) => node.path), ['0:main.py']);

  instructor.ws.send(JSON.stringify({
    type: 'file.snapshot', path: '0:main.py', fileName: 'main.py', languageId: 'python',
    content: 'answer = 42', cursorLine: 1, selection: null
  }));
  const snapshot = await student.next('file.snapshot');
  assertSequenced(snapshot);
  const unit = await student.next('code.unit.completed');
  assertSequenced(unit);
  assert.equal(unit.sourceSequence, snapshot.sequence);
  assert.equal(unit.unitKind, 'Assign');

  instructor.ws.send(JSON.stringify({ type: 'file.snapshot', path: '0:.env', content: 'TOKEN=secret-value' }));
  assert.equal((await instructor.next('error', (event) => event.code === 'SECRET_PATH')).code, 'SECRET_PATH');
  assert.equal(student.history.some((event) => event.path === '0:.env'), false);

  instructor.ws.send(JSON.stringify({ type: 'audio.test' }));
  await instructor.next('error', (event) => event.code === 'UNSUPPORTED_EVENT');
  assert.equal(deepgram.connectCalls.length, 0);
  instructor.ws.send(JSON.stringify({ type: 'audio.start', keyterms: ['useEffect', 'Tree-sitter'] }));
  await instructor.next('audio.started');
  assert.equal(deepgram.connectCalls.length, 1);
  instructor.ws.send(Buffer.from([1, 2, 3]));
  await new Promise((resolveWait) => setTimeout(resolveWait, 5));
  assert.deepEqual([...deepgram.connections[0].audio[0]], [1, 2, 3]);
  instructor.ws.send(JSON.stringify({ type: 'audio.start' }));
  await instructor.next('error', (event) => event.code === 'AUDIO_ALREADY_STARTED');

  deepgram.emit(0, {
    itemId: 'partial-1', text: '설명 중', is_final: false, speech_final: false,
    words: [], elapsedSeconds: 1
  });
  assert.equal((await student.next('transcript.partial')).is_final, false);
  for (const [itemId, text, speechFinal] of [
    ['final-1', '첫 설명', false], ['final-2', '둘째 설명', true]
  ]) {
    deepgram.emit(0, {
      itemId, text, is_final: true, speech_final: speechFinal, elapsedSeconds: 2,
      words: [{ word: text, start: 2, end: 2.4, confidence: 0.95 }]
    });
    const final = await student.next('transcript.final', (event) => event.itemId === itemId);
    assertSequenced(final);
    assert.equal(final.speech_final, speechFinal);
  }
  assert.equal(store.countTranscripts('lesson-1'), 2);
  const stored = store.db.prepare('SELECT code_version_id, words_json FROM transcripts ORDER BY id').all();
  assert.equal(Number(stored[0].code_version_id), Number(unit.codeVersionId));
  assert.equal(JSON.parse(stored[0].words_json)[0].confidence, 0.95);

  instructor.ws.send(JSON.stringify({ type: 'session.end' }));
  const ended = await student.next('session.ended');
  assertSequenced(ended);
  assert.equal((await instructor.next('session.end.ack')).alreadyEnded, false);
  instructor.ws.send(JSON.stringify({ type: 'session.end' }));
  assert.equal((await instructor.next('session.end.ack')).alreadyEnded, true);
  instructor.ws.send(JSON.stringify({ type: 'output', data: 'too late' }));
  await instructor.next('error', (event) => event.code === 'SESSION_ENDED');
  await new Promise((resolveWait) => setTimeout(resolveWait, 10));
  assert.equal(student.history.filter((event) => event.type === 'session.ended').length, 1);
  assert.equal(store.getClass('lesson-1').status, 'ended');
});

test('file.request is private control and inactive snapshots do not replace active code', async (t) => {
  const { connect, store } = await makeHarness(t);
  const instructor = await connect('instructor');
  await instructor.next('session.ready');
  const student = await connect('student');
  await student.next('clients', (event) => event.count === 1);

  instructor.ws.send(JSON.stringify({
    type: 'file.snapshot', path: '0:main.py', fileName: 'main.py', languageId: 'python', content: 'active = True'
  }));
  await student.next('file.snapshot', (event) => !event.requestId);
  await student.next('code.unit.completed');

  student.ws.send(JSON.stringify({ type: 'file.request', path: '0:utils.py', requestId: 'request-1' }));
  const request = await instructor.next('file.request', (event) => event.requestId === 'request-1');
  assert.equal(request.path, '0:utils.py');
  assert.equal(request.sequence, undefined);
  instructor.ws.send(JSON.stringify({
    type: 'file.snapshot', requestId: 'request-1', path: '0:utils.py', fileName: 'utils.py',
    languageId: 'python', content: 'inactive = True'
  }));
  const requested = await student.next('file.snapshot', (event) => event.requestId === 'request-1');
  assertSequenced(requested);
  await new Promise((resolveWait) => setTimeout(resolveWait, 30));
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM code_versions').get().count, 1);
  assert.equal(student.history.some((event) => event.type === 'code.unit.completed' && event.path === '0:utils.py'), false);

  student.ws.send(JSON.stringify({ type: 'file.request', path: '0:missing.py', requestId: 'request-2' }));
  await instructor.next('file.request', (event) => event.requestId === 'request-2');
  instructor.ws.send(JSON.stringify({
    type: 'file.snapshot', requestId: 'request-2', path: null, unavailable: true
  }));
  assert.equal((await student.next('file.unavailable')).requestId, 'request-2');

  student.ws.send(JSON.stringify({ type: 'file.request', path: '0:.env', requestId: 'request-3' }));
  await student.next('error', (event) => event.code === 'SECRET_PATH');
  assert.equal(instructor.history.some((event) => event.requestId === 'request-3'), false);
});

test('resume replays a small gap and restores the latest tree plus active snapshot', async (t) => {
  const { connect } = await makeHarness(t, { replayLimit: 3 });
  const instructor = await connect('instructor');
  await instructor.next('session.ready');
  const first = await connect('student');
  await first.next('clients', (event) => event.count === 1);
  instructor.ws.send(JSON.stringify({ type: 'tree', roots: [{ path: '0:', children: [] }] }));
  const originalTree = await first.next('tree');
  instructor.ws.send(JSON.stringify({
    type: 'file.snapshot', path: '0:main.py', fileName: 'main.py', languageId: 'python', content: 'value = 1'
  }));
  const originalSnapshot = await first.next('file.snapshot');
  const originalUnit = await first.next('code.unit.completed');
  for (let index = 0; index < 5; index += 1) {
    instructor.ws.send(JSON.stringify({ type: 'output', data: String(index) }));
  }
  await first.next('output', (event) => event.data === '4');

  const reconnecting = await connect('student', 'lesson-1', '2468', false);
  reconnecting.ws.send(JSON.stringify({ type: 'session.resume', afterSequence: 0 }));
  const recoveredTree = await reconnecting.next('tree', (event) => event.recovery === true);
  const recoveredSnapshot = await reconnecting.next('file.snapshot', (event) => event.recovery === true);
  const recoveredUnit = await reconnecting.next('code.unit.completed', (event) => event.recovery === true);
  assert.equal(recoveredTree.recoveredFromSequence, originalTree.sequence);
  assert.equal(recoveredSnapshot.recoveredFromSequence, originalSnapshot.sequence);
  assert.equal(recoveredUnit.recoveredFromSequence, originalUnit.sequence);
  assert.equal(recoveredTree.sequence, originalTree.sequence);
  assert.equal(recoveredSnapshot.sequence, originalSnapshot.sequence);
  assert.equal(recoveredUnit.sequence, originalUnit.sequence);

  const currentSequence = Math.max(...reconnecting.history
    .map((event) => event.sequence)
    .filter(Number.isSafeInteger));
  const refreshed = await connect('student', 'lesson-1', '2468', false);
  refreshed.ws.send(JSON.stringify({ type: 'session.resume', afterSequence: currentSequence }));
  assert.equal((await refreshed.next('tree', (event) => event.recovery === true)).sequence, originalTree.sequence);
  assert.equal((await refreshed.next('file.snapshot', (event) => event.recovery === true)).sequence, originalSnapshot.sequence);
  assert.equal((await refreshed.next('code.unit.completed', (event) => event.recovery === true)).sequence, originalUnit.sequence);
});

test('thirty students connect and the thirty-first receives an explicit class-full close', async (t) => {
  const { connect, clients } = await makeHarness(t, { maxStudents: 30 });
  const instructor = await connect('instructor', 'load-class');
  await instructor.next('session.ready');
  const students = [];
  for (let index = 0; index < 30; index += 1) {
    const student = await connect('student', 'load-class');
    students.push(student);
    await student.next('session.connected');
  }
  assert.equal((await instructor.next('clients', (event) => event.count === 30)).count, 30);

  const extra = openClient(`ws://127.0.0.1:${clients[0].ws.url.match(/:(\d+)\//)[1]}/ws?role=student&sessionId=load-class&code=2468`);
  clients.push(extra);
  await extra.opened;
  const error = await extra.next('error');
  assert.equal(error.code, 'CLASS_FULL');
  const close = await new Promise((resolveClose) => extra.ws.once('close', (code, reason) => resolveClose({ code, reason: reason.toString() })));
  assert.equal(close.code, 4429);
  assert.match(close.reason, /class full/);
});

test('HTTP access code protects student pages but not health or vendor assets', async (t) => {
  const webRoot = mkdtempSync(join(tmpdir(), 'classroom-web-'));
  mkdirSync(join(webRoot, 'vendor'));
  writeFileSync(join(webRoot, 'index.html'), '<!doctype html><title>classroom</title>');
  writeFileSync(join(webRoot, 'vendor', 'app.js'), 'console.log("vendor")');
  t.after(() => rmSync(webRoot, { recursive: true, force: true }));
  const { address } = await makeHarness(t, { webRoot, classroomAccessCode: 'open-sesame' });
  const base = `http://127.0.0.1:${address.port}`;
  const healthResponse = await fetch(`${base}/health`);
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), {
    ok: true,
    service: 'coding-lecture-classroom',
    protocol: 1,
    sessions: 0,
  });
  assert.equal((await fetch(`${base}/`)).status, 401);
  assert.equal((await fetch(`${base}/?code=open-sesame`)).status, 200);
  assert.equal((await fetch(`${base}/session/lesson?code=open-sesame`)).status, 200);
  assert.equal((await fetch(`${base}/vendor/app.js`)).status, 200);
});

async function waitUntil(predicate, label, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolveWait) => setTimeout(resolveWait, 5));
  }
  throw new Error(`timed out waiting for ${label}`);
}

test('the instructor console streams audio beside the extension without taking a student slot', async (t) => {
  const { connect, deepgram } = await makeHarness(t);
  const instructor = await connect('instructor');
  await instructor.next('session.ready');

  // The extension holds the single instructor slot; the console is a second
  // privileged socket, because VS Code webviews cannot reach getUserMedia.
  const consoleClient = await connect('console');
  const ready = await consoleClient.next('console.ready');
  assert.equal(ready.instructorOnline, true);
  assert.equal(ready.count, 0);
  assert.equal(ready.audioActive, false);

  // Connecting the console must not inflate the class headcount.
  await connect('student');
  assert.equal((await instructor.next('clients', (event) => event.count === 1)).count, 1);
  assert.equal((await consoleClient.next('clients', (event) => event.count === 1)).count, 1);

  consoleClient.ws.send(JSON.stringify({ type: 'audio.start', mimeType: 'audio/webm', keyterms: ['useEffect'] }));
  await consoleClient.next('audio.started');
  assert.equal(deepgram.connectCalls.length, 1);
  assert.deepEqual(deepgram.connectCalls[0].keyterms, ['useEffect']);

  consoleClient.ws.send(Buffer.from([1, 2, 3]));
  await waitUntil(() => deepgram.connections[0].audio.length === 1, 'console audio chunk');

  deepgram.emit(0, { is_final: false, transcript: '안녕' });
  assert.equal((await consoleClient.next('transcript.partial')).transcript, '안녕');

  // Audio authority only. Code, run output, and session.end stay with the extension.
  consoleClient.ws.send(JSON.stringify({ type: 'file.snapshot', path: '0:x.py', content: 'x = 1' }));
  assert.equal((await consoleClient.next('error')).code, 'UNSUPPORTED_EVENT');
  consoleClient.ws.send(JSON.stringify({ type: 'session.end' }));
  assert.equal((await consoleClient.next('error')).code, 'UNSUPPORTED_EVENT');

  const second = await connect('console');
  assert.equal((await second.next('error')).code, 'CONSOLE_EXISTS');
});

test('students may not stream audio and the stream dies with its owner', async (t) => {
  const { connect, deepgram } = await makeHarness(t);
  const instructor = await connect('instructor');
  await instructor.next('session.ready');
  const consoleClient = await connect('console');
  await consoleClient.next('console.ready');

  const student = await connect('student');
  student.ws.send(Buffer.from([9]));
  assert.equal((await student.next('error')).code, 'BINARY_FORBIDDEN');

  consoleClient.ws.send(JSON.stringify({ type: 'audio.start', mimeType: 'audio/webm' }));
  await consoleClient.next('audio.started');

  // Losing the console must tear the Deepgram stream down; a stream left open
  // after the microphone is gone keeps billing.
  consoleClient.ws.close();
  await waitUntil(() => deepgram.connections[0].closeCalls === 1, 'deepgram close after console leaves');
});
