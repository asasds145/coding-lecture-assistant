'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { ClassroomServer } = require('../../server/src/classroom-server');
const { ClassroomStore } = require('../../server/src/store');
const { closeWebSockets, connectWebSocket } = require('../helpers/websocket-harness');

class FakeDeepgram {
  connect(options) {
    this.options = options;
    return {
      sendAudio: () => true,
      finalize: () => {},
      close: () => {},
    };
  }
}

async function fixture(t) {
  const store = new ClassroomStore(':memory:');
  const deepgram = new FakeDeepgram();
  const server = new ClassroomServer({
    host: '127.0.0.1',
    port: 0,
    store,
    deepgramAdapter: deepgram,
    astDebounceMs: 10,
  });
  const address = await server.start();
  const clients = [];
  t.after(async () => {
    closeWebSockets(clients);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await server.stop();
    store.close();
  });
  const open = async (role) => {
    const client = connectWebSocket(
      `ws://127.0.0.1:${address.port}/ws?role=${role}&sessionId=cross-layer&code=lecture`,
    );
    clients.push(client);
    await client.opened;
    return client;
  };
  return { address, deepgram, open };
}

test('extension-shaped events drive browser state and AI context end to end', async (t) => {
  const { address, deepgram, open } = await fixture(t);
  const page = await fetch(`http://127.0.0.1:${address.port}/?sessionId=cross-layer&code=lecture`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /코딩 강의 라이브/);
  const instructor = await open('instructor');
  await instructor.next('session.ready');
  const student = await open('student');
  student.socket.send(JSON.stringify({ type: 'session.resume', afterSequence: 0 }));
  await student.next('clients', (event) => event.count === 1);

  instructor.socket.send(JSON.stringify({
    type: 'tree',
    roots: [{ name: 'lesson', path: '0:', type: 'dir', children: [
      { name: 'main.py', path: '0:main.py', type: 'file' },
    ] }],
  }));
  const tree = await student.next('tree');
  instructor.socket.send(JSON.stringify({
    type: 'file.snapshot',
    path: '0:main.py',
    fileName: 'main.py',
    languageId: 'python',
    content: 'score = 80\nresult = score >= 80',
    cursorLine: 1,
    selection: { startLine: 1, startChar: 0, endLine: 1, endChar: 6 },
  }));
  const snapshot = await student.next('file.snapshot');
  const unit = await student.next('code.unit.completed');
  assert.equal(unit.sourceSequence, snapshot.sequence);

  instructor.socket.send(JSON.stringify({ type: 'runStart', fileName: 'main.py' }));
  instructor.socket.send(JSON.stringify({
    type: 'output', stream: 'stderr', text: 'Traceback: sample failure\n',
  }));
  const output = await student.next('output');

  instructor.socket.send(JSON.stringify({ type: 'audio.start', keyterms: ['Tree-sitter'] }));
  await instructor.next('audio.started');
  deepgram.options.onTranscript({
    itemId: 'utterance-1',
    text: '여기서 score 조건을 확인합니다',
    is_final: true,
    speech_final: true,
    words: [{ word: 'score', start: 1, end: 1.4, confidence: 0.97 }],
  });
  const transcript = await student.next('transcript.final');

  const stateModule = await import('../../web/src/student-state.js');
  const contextModule = await import('../../web/src/prompt-context.js');
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
  };
  const state = stateModule.createStudentState({ sessionId: 'cross-layer', storage });
  const context = new contextModule.PromptContextStore({ level: '초급', preference: '예제 중심' });
  for (const event of [tree, snapshot, output, transcript]) {
    stateModule.reduceStudentEvent(state, stateModule.normalizeEvent(event));
  }
  context.recordTree(state.tree);
  context.recordActive({
    path: state.teacherPath,
    content: state.files[state.teacherPath].content,
    changeRange: unit.range,
    version: unit.codeVersionId,
  });
  context.recordOutput(state.output.join(''));
  context.recordFinalTranscript(state.transcriptFinals.at(-1));
  const prompt = context.buildMessages({ unit })[1].content;

  assert.match(prompt, /수준=초급/);
  assert.match(prompt, /main\.py/);
  assert.match(prompt, /Traceback: sample failure/);
  assert.match(prompt, /score 조건을 확인/);
  assert.equal(state.currentLine, 1);
  assert.deepEqual(state.teacherSelection, snapshot.selection);
});

test('a reconnect receives every event after its contiguous sequence', async (t) => {
  const { open } = await fixture(t);
  const instructor = await open('instructor');
  await instructor.next('session.ready');
  const first = await open('student');
  first.socket.send(JSON.stringify({ type: 'session.resume', afterSequence: 0 }));
  const joined = await first.next('clients', (event) => event.count === 1);

  instructor.socket.send(JSON.stringify({ type: 'output', stream: 'stdout', text: 'before\n' }));
  const before = await first.next('output', (event) => event.text === 'before\n');
  first.socket.close();
  await new Promise((resolve) => first.socket.once('close', resolve));

  instructor.socket.send(JSON.stringify({ type: 'output', stream: 'stdout', text: 'missed-a\n' }));
  instructor.socket.send(JSON.stringify({ type: 'output', stream: 'stdout', text: 'missed-b\n' }));
  const second = await open('student');
  second.socket.send(JSON.stringify({ type: 'session.resume', afterSequence: before.sequence }));
  const replayA = await second.next('output', (event) => event.text === 'missed-a\n');
  const replayB = await second.next('output', (event) => event.text === 'missed-b\n');

  assert.ok(before.sequence > joined.sequence);
  assert.equal(replayB.sequence, replayA.sequence + 1);
  assert.equal(replayA.sessionId, 'cross-layer');
});
