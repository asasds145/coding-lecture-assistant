'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter: NodeEventEmitter } = require('events');
const { RunManager } = require('../src/runManager');

class VscodeEmitter {
  constructor() {
    this.emitter = new NodeEventEmitter();
    this.event = (listener) => {
      this.emitter.on('event', listener);
      return { dispose: () => this.emitter.off('event', listener) };
    };
  }

  fire(value) { this.emitter.emit('event', value); }
  dispose() { this.emitter.removeAllListeners(); }
}

class FakeChild extends NodeEventEmitter {
  constructor() {
    super();
    this.stdout = new NodeEventEmitter();
    this.stderr = new NodeEventEmitter();
    this.stdinWrites = [];
    this.stdin = { write: (value) => this.stdinWrites.push(value) };
  }

  kill() {
    this.emit('close', null, 'SIGTERM');
  }
}

function harness() {
  const events = [];
  const child = new FakeChild();
  let pseudoterminal;
  const terminal = { show() {}, dispose() {} };
  const vscode = {
    EventEmitter: VscodeEmitter,
    window: {
      createTerminal(options) {
        pseudoterminal = options.pty;
        return terminal;
      },
      onDidCloseTerminal() { return { dispose() {} }; },
    },
  };
  const client = { sendEvent: (event) => events.push(event) };
  const manager = new RunManager(client, { vscode, spawn: () => child });
  return { manager, child, events, getPseudoterminal: () => pseudoterminal };
}

test('interactive input is written to Python stdin and broadcast in protocol order', () => {
  const { manager, child, events, getPseudoterminal } = harness();
  manager.run('/workspace/main.py', { command: 'python3', env: {}, display: 'python3' });
  getPseudoterminal().handleInput('홍길동\r');
  child.stderr.emit('data', Buffer.from('Traceback: boom\n'));
  child.emit('close', 1, null);

  assert.deepEqual(child.stdinWrites, ['홍길동\n']);
  assert.deepEqual(events, [
    { type: 'runStart', fileName: 'main.py' },
    { type: 'output', stream: 'stdin', text: '홍길동\n' },
    { type: 'output', stream: 'stderr', text: 'Traceback: boom\n' },
    { type: 'runEnd', code: 1, signal: null },
  ]);
  manager.dispose();
});

test('backspace edits the pending input line before it reaches Python', () => {
  const { manager, child, getPseudoterminal } = harness();
  manager.run('/workspace/main.py', { command: 'python3', env: {}, display: 'python3' });
  getPseudoterminal().handleInput('abc\x7fZ\r');
  assert.deepEqual(child.stdinWrites, ['abZ\n']);
  manager.dispose();
});
