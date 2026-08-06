'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  isExcluded,
  relIsExcluded,
  parsePath,
  safeResolve,
  realPathWithin,
  buildTree,
  languageIdForFile,
  readForSnapshot,
} = require('../src/workspaceFiles');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coding-lecture-extension-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('default policy excludes secret and dependency path segments', () => {
  assert.equal(isExcluded('.env', false), true);
  assert.equal(isExcluded('.git', false), true);
  assert.equal(isExcluded('.venv', false), true);
  assert.equal(isExcluded('node_modules', false), true);
  assert.equal(relIsExcluded('src/.env.local', false), true);
  assert.equal(relIsExcluded('src\\node_modules\\pkg.js', false), true);
  assert.equal(relIsExcluded('src/main.py', false), false);
  assert.equal(isExcluded('.env', true), true);
  assert.equal(isExcluded('.git', true), true);
  assert.equal(isExcluded('.notes', true), false);
});

test('path parser and resolver reject traversal under both separators', () => {
  assert.deepEqual(parsePath('0:src/main.py'), { folderIndex: 0, rel: 'src/main.py' });
  assert.equal(parsePath('0:../outside'), null);
  assert.equal(parsePath('0:..\\outside'), null);
  assert.equal(parsePath('0:/absolute'), null);
  assert.equal(parsePath('-1:file'), null);
  assert.equal(safeResolve('/workspace', '../outside'), null);
});

test('tree excludes hidden and dependency entries and uses protocol paths', (t) => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, 'src'));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.writeFileSync(path.join(root, 'src', 'main.py'), 'print(1)');
  const tree = buildTree(root, 2);
  assert.equal(tree.path, '2:');
  assert.deepEqual(tree.children.map((item) => item.name), ['src']);
  assert.equal(tree.children[0].children[0].path, '2:src/main.py');
});

test('real path guard rejects symlinks that leave the workspace', (t) => {
  const root = fixture(t);
  const outside = fixture(t);
  fs.writeFileSync(path.join(outside, 'outside.txt'), 'not served');
  try {
    fs.symlinkSync(outside, path.join(root, 'linked'), 'dir');
  } catch (error) {
    if (process.platform === 'win32') return;
    throw error;
  }
  assert.equal(realPathWithin(root, path.join(root, 'linked', 'outside.txt')), false);
  assert.equal(buildTree(root, 0).children.length, 0);
});

test('snapshot reader handles text, binary, and oversized files', (t) => {
  const root = fixture(t);
  const text = path.join(root, 'main.py');
  const binary = path.join(root, 'image.bin');
  const large = path.join(root, 'large.txt');
  fs.writeFileSync(text, 'print("안녕")');
  fs.writeFileSync(binary, Buffer.from([1, 0, 2]));
  fs.writeFileSync(large, 'abcdef');
  assert.deepEqual(readForSnapshot(text), { content: 'print("안녕")', isText: true });
  assert.equal(readForSnapshot(binary).isText, false);
  assert.equal(readForSnapshot(large, 3).isText, false);
  assert.equal(languageIdForFile('main.py'), 'python');
});
