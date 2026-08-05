'use strict';

const path = require('path');
const childProcess = require('child_process');
const { StringDecoder } = require('string_decoder');

class RunManager {
  constructor(client, dependencies = {}) {
    this.vscode = dependencies.vscode || require('vscode');
    this.spawn = dependencies.spawn || childProcess.spawn;
    this.client = client || null;
    this.child = null;
    this.activeChild = null;
    this.terminal = null;
    this.writeEmitter = new this.vscode.EventEmitter();
    this.inputBuffer = '';
    this.terminalDisposable = null;
  }

  setClient(client) {
    this.client = client || null;
  }

  isRunning() {
    return !!this.child;
  }

  run(filePath, options = {}) {
    const command = options.command || (process.platform === 'win32' ? 'python' : 'python3');
    const args = Array.isArray(options.args) ? options.args : [];
    const environment = options.env || Object.assign({}, process.env, { PYTHONUNBUFFERED: '1' });
    const display = options.display || command;
    const workingDirectory = path.dirname(filePath);
    const fileName = path.basename(filePath);
    this.kill();
    this._ensureTerminal();
    this.terminal.show(true);
    this._spawn(command, args.concat([filePath]), workingDirectory, fileName, environment, display);
  }

  kill() {
    if (this.child) {
      try { this.child.kill(); } catch (_) { /* process already stopped */ }
      this.child = null;
    }
    this.inputBuffer = '';
  }

  dispose() {
    this.kill();
    if (this.terminalDisposable) this.terminalDisposable.dispose();
    this.terminalDisposable = null;
    if (this.terminal) this.terminal.dispose();
    this.terminal = null;
    if (this.writeEmitter) this.writeEmitter.dispose();
    this.writeEmitter = null;
  }

  _ensureTerminal() {
    if (this.terminal) return;
    if (this.terminalDisposable) this.terminalDisposable.dispose();
    const pseudoterminal = {
      onDidWrite: this.writeEmitter.event,
      open: () => {},
      close: () => this.kill(),
      handleInput: (data) => this._handleInput(data),
    };
    this.terminal = this.vscode.window.createTerminal({ name: 'Live Run', pty: pseudoterminal });
    this.terminalDisposable = this.vscode.window.onDidCloseTerminal((terminal) => {
      if (terminal !== this.terminal) return;
      this.kill();
      this.terminal = null;
    });
  }

  _spawn(command, argv, workingDirectory, fileName, environment, display) {
    this._write(`\r\n\x1b[36m> Running ${fileName}\x1b[0m\x1b[90m  (${display})\x1b[0m\r\n`);
    this._event({ type: 'runStart', fileName });
    const stdoutDecoder = new StringDecoder('utf8');
    const stderrDecoder = new StringDecoder('utf8');
    let ended = false;
    const child = this.spawn(command, argv, { cwd: workingDirectory, env: environment });
    this.child = child;
    this.activeChild = child;

    child.stdout.on('data', (buffer) => {
      if (this.activeChild === child) this._emitOutput('stdout', stdoutDecoder.write(buffer));
    });
    child.stderr.on('data', (buffer) => {
      if (this.activeChild === child) this._emitOutput('stderr', stderrDecoder.write(buffer));
    });
    child.on('error', (error) => {
      if (this.activeChild !== child || ended) return;
      ended = true;
      this.child = null;
      const message = error && error.code === 'ENOENT'
        ? `Could not find Python at '${display}'. Set codingLecture.pythonCommand or select a project interpreter.`
        : (error && error.message ? error.message : String(error));
      this._write(`\x1b[31m${message}\x1b[0m\r\n`);
      this._event({ type: 'output', stream: 'stderr', text: `${message}\n` });
      this._event({ type: 'runEnd', code: null, signal: null });
    });
    child.on('close', (code, signal) => {
      if (this.activeChild !== child) return;
      this.child = null;
      this._emitOutput('stdout', stdoutDecoder.end());
      this._emitOutput('stderr', stderrDecoder.end());
      if (ended) return;
      ended = true;
      const succeeded = code === 0;
      const result = signal ? `stopped (${signal})` : `exited with code ${code}`;
      this._write(`\x1b[${succeeded ? 32 : 31}m${succeeded ? 'v' : 'x'} Process ${result}\x1b[0m\r\n`);
      this._event({ type: 'runEnd', code, signal: signal || null });
    });
  }

  _emitOutput(stream, text) {
    if (!text) return;
    this._write(text.replace(/\r?\n/g, '\r\n'));
    this._event({ type: 'output', stream, text });
  }

  _handleInput(data) {
    if (!this.child) return;
    for (const character of data) {
      if (character === '\r' || character === '\n') {
        this._write('\r\n');
        const line = `${this.inputBuffer}\n`;
        try { this.child.stdin.write(line); } catch (_) { /* stdin already closed */ }
        this._event({ type: 'output', stream: 'stdin', text: line });
        this.inputBuffer = '';
      } else if (character === '\x7f') {
        if (!this.inputBuffer.length) continue;
        const codePoints = [...this.inputBuffer];
        codePoints.pop();
        this.inputBuffer = codePoints.join('');
        this._write('\b \b');
      } else if (character === '\x03') {
        this._write('^C\r\n');
        this.kill();
      } else {
        this.inputBuffer += character;
        this._write(character);
      }
    }
  }

  _event(event) {
    if (this.client) this.client.sendEvent(event);
  }

  _write(text) {
    if (this.writeEmitter) this.writeEmitter.fire(text);
  }
}

module.exports = { RunManager };
