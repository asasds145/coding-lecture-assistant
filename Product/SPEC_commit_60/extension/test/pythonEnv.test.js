'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  findVenvPython,
  isVenvInterpreter,
  activatedEnv,
  tokenizeCommand,
} = require('../src/pythonEnv');

test('tokenizes interpreter commands with quoted paths and arguments', () => {
  assert.deepEqual(tokenizeCommand('py -3'), ['py', '-3']);
  assert.deepEqual(tokenizeCommand('"/a b/python" -X utf8'), ['/a b/python', '-X', 'utf8']);
  assert.deepEqual(tokenizeCommand("'/a b/python' -u"), ['/a b/python', '-u']);
});

test('finds a project virtual environment without searching above the boundary', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coding-lecture-python-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const nested = path.join(root, 'src', 'lesson');
  const venvRoot = path.join(root, '.venv');
  const binaryDirectory = process.platform === 'win32' ? path.join(venvRoot, 'Scripts') : path.join(venvRoot, 'bin');
  const executable = process.platform === 'win32' ? path.join(binaryDirectory, 'python.exe') : path.join(binaryDirectory, 'python3');
  fs.mkdirSync(nested, { recursive: true });
  fs.mkdirSync(binaryDirectory, { recursive: true });
  fs.writeFileSync(executable, '');
  fs.writeFileSync(path.join(venvRoot, 'pyvenv.cfg'), 'home = test');
  assert.equal(findVenvPython(nested, root), executable);
  assert.equal(isVenvInterpreter(executable), true);
  const environment = activatedEnv(executable, { PATH: '/usr/bin', PYTHONHOME: '/wrong' });
  assert.equal(environment.VIRTUAL_ENV, venvRoot);
  assert.equal(environment.PYTHONHOME, undefined);
  assert.match(environment.PATH, new RegExp(binaryDirectory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});
