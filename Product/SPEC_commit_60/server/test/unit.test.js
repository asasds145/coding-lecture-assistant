'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { buildDeepgramUrl, transcriptFromDeepgram } = require('../src/deepgram');
const { inspectPythonAst } = require('../src/python-ast');
const { isSecretPath, normalizeRelativePath, sanitizeTreeNodes } = require('../src/security');
const { ClassroomStore } = require('../src/store');

test('migration creates the four product tables', () => {
  const store = new ClassroomStore(':memory:');
  const tables = store.db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all().map((row) => row.name);
  assert.deepEqual(tables, ['ai_explanations', 'classes', 'code_versions', 'transcripts']);
  assert.equal(store.db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  store.close();
});

test('store persists final transcripts only with words and code version FK', () => {
  const store = new ClassroomStore(':memory:');
  store.ensureClass('class-a', '1234', '2026-08-05T00:00:00.000Z');
  const codeVersionId = store.saveCodeVersion({
    type: 'file.snapshot', sessionId: 'class-a', sequence: 1,
    timestamp: '2026-08-05T00:00:01.000Z', path: '0:main.py', fileName: 'main.py',
    languageId: 'python', content: 'print("hi")'
  });
  assert.equal(store.saveFinalTranscript({
    type: 'transcript.partial', is_final: false
  }, codeVersionId), false);

  for (const [sequence, itemId, text] of [[2, 'segment-1', '첫 문장'], [3, 'segment-2', '둘째 문장']]) {
    assert.equal(store.saveFinalTranscript({
      type: 'transcript.final', sessionId: 'class-a', sequence, itemId, text,
      is_final: true, speech_final: sequence === 3, elapsedSeconds: sequence,
      words: [{ word: text, start: sequence, end: sequence + 0.5, confidence: 0.93 }],
      timestamp: `2026-08-05T00:00:0${sequence}.000Z`
    }, codeVersionId), true);
  }
  const rows = store.db.prepare('SELECT * FROM transcripts ORDER BY sequence').all();
  assert.equal(rows.length, 2);
  assert.equal(Number(rows[0].code_version_id), codeVersionId);
  assert.equal(JSON.parse(rows[0].words_json)[0].confidence, 0.93);
  assert.equal(rows[1].speech_final, 1);
  store.close();
});

test('Deepgram Nova-3 URL repeats and caps keyterm parameters', () => {
  const keyterms = Array.from({ length: 105 }, (_, index) => `term-${index}`);
  const url = new URL(buildDeepgramUrl({ keyterms }));
  assert.equal(`${url.origin}${url.pathname}`, 'wss://api.deepgram.com/v1/listen');
  assert.equal(url.searchParams.get('model'), 'nova-3');
  assert.equal(url.searchParams.get('language'), 'multi');
  assert.equal(url.searchParams.get('interim_results'), 'true');
  assert.equal(url.searchParams.get('endpointing'), '300');
  assert.equal(url.searchParams.getAll('keyterm').length, 100);
});

test('Deepgram segment IDs differ across finals on one request and preserve final flags', () => {
  const base = {
    type: 'Results', metadata: { request_id: 'stream-request' },
    channel: { alternatives: [{ transcript: '설명', confidence: 0.91, words: [] }] },
    is_final: true
  };
  const first = transcriptFromDeepgram({ ...base, start: 1, duration: 0.5, speech_final: false });
  const second = transcriptFromDeepgram({ ...base, start: 2, duration: 0.7, speech_final: true });
  assert.notEqual(first.itemId, second.itemId);
  assert.equal(first.is_final, true);
  assert.equal(first.speech_final, false);
  assert.equal(second.speech_final, true);
});

test('secret paths include indexed workspace paths and malicious traversal', () => {
  for (const path of [
    '.env', '.env.local', '.git/config', '.venv/bin/python', 'node_modules/ws/index.js',
    '0:.env', '0:.git/config', '3:.venv/pyvenv.cfg', '2:node_modules/ws/index.js',
    '../.env', '0:../.env', '/etc/passwd', 'C:/secrets/file'
  ]) assert.equal(isSecretPath(path), true, path);
  assert.equal(isSecretPath('0:src/main.py'), false);
  assert.equal(normalizeRelativePath('0:src\\main.py'), '0:src/main.py');

  const roots = sanitizeTreeNodes([{ path: '0:', children: [
    { path: '0:src/main.py', name: 'main.py' },
    { path: '0:.env', name: '.env' },
    { path: '0:.git/config', name: 'config' }
  ] }]);
  assert.deepEqual(roots[0].children.map((node) => node.path), ['0:src/main.py']);
});

test('python ast.parse accepts complete code and rejects incomplete code', async () => {
  const complete = await inspectPythonAst('if ready:\n    value = 1\n');
  assert.equal(complete.unitKind, 'If');
  assert.deepEqual(complete.range, { startLine: 1, endLine: 2 });
  assert.equal(await inspectPythonAst('if ready:\n'), null);
});
