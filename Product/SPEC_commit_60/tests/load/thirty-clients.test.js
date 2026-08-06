'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { ClassroomServer } = require('../../server/src/classroom-server');
const { ClassroomStore } = require('../../server/src/store');
const { closeWebSockets, connectWebSocket } = require('../helpers/websocket-harness');

test('thirty students receive the same complete snapshot sequence', async (t) => {
  const store = new ClassroomStore(':memory:');
  const server = new ClassroomServer({
    host: '127.0.0.1',
    port: 0,
    store,
    maxStudents: 30,
    inspectPythonAst: async () => null,
    deepgramAdapter: { connect: () => { throw new Error('not used'); } },
  });
  const address = await server.start();
  const clients = [];
  t.after(async () => {
    closeWebSockets(clients);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await server.stop();
    store.close();
  });
  const url = (role) => `ws://127.0.0.1:${address.port}/ws?role=${role}&sessionId=load-30`;
  const instructor = connectWebSocket(url('instructor'));
  clients.push(instructor);
  await instructor.opened;
  await instructor.next('session.ready');

  const students = [];
  for (let index = 0; index < 30; index += 1) {
    const student = connectWebSocket(url('student'));
    clients.push(student);
    students.push(student);
    await student.opened;
    student.socket.send(JSON.stringify({ type: 'session.resume', afterSequence: 0 }));
  }
  await instructor.next('clients', (event) => event.count === 30);

  const content = 'print("thirty students")\n';
  const received = students.map((student) => student.next(
    'file.snapshot',
    (event) => event.path === '0:main.py' && event.content === content,
    5_000,
  ));
  instructor.socket.send(JSON.stringify({
    type: 'file.snapshot',
    path: '0:main.py',
    fileName: 'main.py',
    languageId: 'python',
    content,
    cursorLine: 0,
    selection: null,
  }));
  const snapshots = await Promise.all(received);
  const sequences = new Set(snapshots.map((event) => event.sequence));

  assert.equal(snapshots.length, 30);
  assert.equal(sequences.size, 1);
  for (const event of snapshots) {
    assert.equal(event.sessionId, 'load-30');
    assert.match(event.timestamp, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(event.content, content);
  }
});
