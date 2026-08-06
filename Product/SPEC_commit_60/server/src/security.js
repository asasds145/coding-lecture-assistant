'use strict';

const { timingSafeEqual } = require('node:crypto');

const BLOCKED_SEGMENTS = new Set(['.git', '.venv', 'node_modules']);

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function normalizeRelativePath(value) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) return null;
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '');
  if (normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) return null;
  const indexed = normalized.match(/^(\d+:)?(.*)$/);
  const logicalPath = indexed?.[2] ?? normalized;
  if (logicalPath.startsWith('/')) return null;
  const segments = logicalPath === '' ? [] : logicalPath.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) return null;
  return normalized;
}

function isSecretPath(value) {
  const normalized = normalizeRelativePath(value);
  if (!normalized) return true;
  const logicalPath = normalized.replace(/^\d+:/, '');
  return logicalPath.split('/').some((segment) => (
    BLOCKED_SEGMENTS.has(segment)
    || segment === '.env'
    || segment.startsWith('.env.')
  ));
}

function sanitizeTreeNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  const clean = [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidatePath = node.path || node.relativePath || node.name;
    if (isSecretPath(candidatePath)) continue;
    const copy = { ...node };
    if ('children' in copy) copy.children = sanitizeTreeNodes(copy.children);
    clean.push(copy);
  }
  return clean;
}

module.exports = {
  isSecretPath,
  normalizeRelativePath,
  safeEqual,
  sanitizeTreeNodes
};
