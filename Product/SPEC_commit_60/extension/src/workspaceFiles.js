'use strict';

const fs = require('fs');
const path = require('path');

const MAX_TREE_NODES = 4000;
const MAX_SERVE_BYTES = 1024 * 1024;
const DEFAULT_EXCLUDE_NAMES = new Set([
  'node_modules',
  '__pycache__',
  'dist',
  'build',
  'out',
  'coverage',
  'venv',
  '.venv',
  '.git',
]);

function isHardExcluded(name) {
  const lower = String(name || '').toLowerCase();
  return lower === '.git'
    || lower === '.venv'
    || lower === 'node_modules'
    || lower === '.env'
    || lower.startsWith('.env.');
}

function isExcluded(name, exposeAll) {
  if (typeof name !== 'string' || !name) return false;
  // These entries stay blocked even when exposeAll is enabled. The setting is
  // useful for teaching hidden config/build files, but must not override the
  // product's explicit secret-path contract.
  if (isHardExcluded(name)) return true;
  if (exposeAll) return false;
  if (name.startsWith('.')) return true;
  return DEFAULT_EXCLUDE_NAMES.has(name.toLowerCase());
}

function segmentsOf(relativePath) {
  return relativePath.split(/[\\/]/);
}

function relIsExcluded(relativePath, exposeAll) {
  if (exposeAll || !relativePath) return false;
  return segmentsOf(relativePath).some((segment) => segment && isExcluded(segment, false));
}

function parsePath(pathString) {
  if (typeof pathString !== 'string' || pathString.includes('\0')) return null;
  const colon = pathString.indexOf(':');
  if (colon <= 0) return null;
  const folderIndexText = pathString.slice(0, colon);
  if (!/^\d+$/.test(folderIndexText)) return null;
  const folderIndex = Number(folderIndexText);
  const relativePath = pathString.slice(colon + 1);
  if (!Number.isSafeInteger(folderIndex) || relativePath.startsWith('/') || relativePath.startsWith('\\')) return null;
  if (segmentsOf(relativePath).some((segment) => segment === '.' || segment === '..')) return null;
  return { folderIndex, rel: relativePath };
}

function safeResolve(rootFsPath, relativePath) {
  if (typeof rootFsPath !== 'string' || typeof relativePath !== 'string') return null;
  const root = path.resolve(rootFsPath);
  const resolved = path.resolve(root, relativePath);
  const normalizedRoot = process.platform === 'win32' ? root.toLowerCase() : root;
  const normalizedResolved = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  if (normalizedResolved !== normalizedRoot && !normalizedResolved.startsWith(normalizedRoot + path.sep)) return null;
  return resolved;
}

function realPathWithin(rootFsPath, absolutePath) {
  let root;
  let resolved;
  try { root = fs.realpathSync(rootFsPath); } catch (_) { return false; }
  try { resolved = fs.realpathSync(absolutePath); } catch (_) { return false; }
  if (process.platform === 'win32') {
    root = root.toLowerCase();
    resolved = resolved.toLowerCase();
  }
  return resolved === root || resolved.startsWith(root + path.sep);
}

function buildTree(rootFsPath, folderIndex, options = {}) {
  const exposeAll = !!options.exposeAll;
  const counter = {
    count: 0,
    max: Number.isSafeInteger(options.maxNodes) && options.maxNodes > 0 ? options.maxNodes : MAX_TREE_NODES,
    truncated: false,
  };
  const children = walkDirectory(rootFsPath, '', folderIndex, exposeAll, counter);
  return {
    name: path.basename(rootFsPath) || rootFsPath,
    path: `${folderIndex}:`,
    type: 'dir',
    children,
    truncated: counter.truncated,
  };
}

function walkDirectory(absoluteDirectory, relativeDirectory, folderIndex, exposeAll, counter) {
  let entries;
  try {
    entries = fs.readdirSync(absoluteDirectory, { withFileTypes: true });
  } catch (_) {
    return [];
  }
  const directories = [];
  const files = [];
  for (const entry of entries) {
    if (counter.count >= counter.max) {
      counter.truncated = true;
      break;
    }
    if (isExcluded(entry.name, exposeAll) || entry.isSymbolicLink()) continue;
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
    const itemPath = `${folderIndex}:${relativePath}`;
    if (entry.isDirectory()) {
      counter.count++;
      directories.push({
        name: entry.name,
        path: itemPath,
        type: 'dir',
        children: walkDirectory(path.join(absoluteDirectory, entry.name), relativePath, folderIndex, exposeAll, counter),
      });
    } else if (entry.isFile()) {
      counter.count++;
      files.push({ name: entry.name, path: itemPath, type: 'file' });
    }
  }
  const compare = (left, right) => left.name.localeCompare(right.name);
  directories.sort(compare);
  files.sort(compare);
  return [...directories, ...files];
}

const EXTENSION_LANGUAGES = {
  py: 'python', pyw: 'python',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', tsx: 'typescriptreact', jsx: 'javascriptreact',
  json: 'json', jsonc: 'jsonc',
  html: 'html', htm: 'html', xml: 'xml', svg: 'xml',
  css: 'css', scss: 'scss', less: 'less',
  md: 'markdown', markdown: 'markdown',
  sh: 'shellscript', bash: 'shellscript', zsh: 'shellscript',
  c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hxx: 'cpp',
  cs: 'csharp', java: 'java', go: 'go', rs: 'rust', rb: 'ruby', php: 'php',
  sql: 'sql', yml: 'yaml', yaml: 'yaml', toml: 'toml', ini: 'ini', cfg: 'ini',
  kt: 'kotlin', kts: 'kotlin', swift: 'swift', dart: 'dart', r: 'r', lua: 'lua',
  pl: 'perl', vue: 'vue', svelte: 'svelte', txt: 'plaintext',
};

function languageIdForFile(fileName) {
  const extension = path.extname(fileName).slice(1).toLowerCase();
  return EXTENSION_LANGUAGES[extension] || 'plaintext';
}

function readForSnapshot(absolutePath, maxBytes = MAX_SERVE_BYTES) {
  const stat = fs.statSync(absolutePath);
  if (!stat.isFile()) return { content: '(파일이 아닙니다.)', isText: false };
  if (stat.size > maxBytes) {
    return {
      content: `(이 파일은 너무 커서 미리볼 수 없습니다 — ${Math.round(stat.size / 1024)} KB)`,
      isText: false,
    };
  }
  const buffer = fs.readFileSync(absolutePath);
  const sample = buffer.subarray(0, Math.min(buffer.length, 8000));
  if (sample.includes(0)) return { content: '(바이너리 파일은 미리볼 수 없습니다.)', isText: false };
  return { content: buffer.toString('utf8'), isText: true };
}

module.exports = {
  MAX_TREE_NODES,
  MAX_SERVE_BYTES,
  DEFAULT_EXCLUDE_NAMES,
  isHardExcluded,
  isExcluded,
  relIsExcluded,
  parsePath,
  safeResolve,
  realPathWithin,
  buildTree,
  languageIdForFile,
  readForSnapshot,
};
