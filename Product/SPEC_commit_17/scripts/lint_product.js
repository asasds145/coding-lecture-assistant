#!/usr/bin/env node

const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PRODUCT_DIRS = ['server', 'extension', 'web', 'tests'];
const SKIP = new Set(['node_modules', 'vendor', 'coverage', 'dist']);

function collectJavaScript(dir, out = []) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJavaScript(absolute, out);
    else if (/\.(?:js|cjs|mjs)$/.test(entry.name)) out.push(absolute);
  }
  return out;
}

const files = PRODUCT_DIRS.flatMap((name) => collectJavaScript(path.join(ROOT, name)));
const failures = [];
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) failures.push(`${path.relative(ROOT, file)}\n${result.stderr.trim()}`);
}

if (failures.length) {
  console.error(`제품 JavaScript 구문 검사 실패 (${failures.length}개)`);
  console.error(failures.join('\n\n'));
  process.exit(1);
}

console.log(`제품 JavaScript 구문 검사 통과 — ${files.length}개 파일`);
