'use strict';

const os = require('os');

const OUTBOUND_TYPES = new Set([
  'tree',
  'file.snapshot',
  'runStart',
  'output',
  'runEnd',
  'audio.start',
  'audio.stop',
  'session.end',
]);

const SERVER_FIELDS = new Set(['sessionId', 'sequence', 'timestamp']);

function parseServerUrl(serverUrl) {
  let url;
  try {
    url = new URL(serverUrl);
  } catch (_) {
    throw new Error(`Invalid classroom server URL: ${serverUrl}`);
  }
  if (url.protocol === 'http:') url.protocol = 'ws:';
  else if (url.protocol === 'https:') url.protocol = 'wss:';
  else if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
    throw new Error('Classroom server URL must use http, https, ws, or wss.');
  }
  if (!url.hostname) throw new Error('Classroom server URL needs a host.');
  return url;
}

function buildInstructorUrl(serverUrl, sessionId, accessCode) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new Error('codingLecture.sessionId must not be empty.');
  }
  const url = parseServerUrl(serverUrl);
  url.pathname = '/ws';
  url.search = '';
  url.hash = '';
  url.searchParams.set('role', 'instructor');
  url.searchParams.set('sessionId', sessionId.trim());
  if (accessCode) url.searchParams.set('code', String(accessCode));
  return url.toString();
}

// Unlike the viewer URL, this one deliberately keeps a loopback host instead of
// swapping in the LAN address. getUserMedia only runs in a secure context, and
// plain http:// on a LAN IP is not one — handing the instructor 10.x.x.x here
// would reproduce the exact failure this console exists to fix.
function buildConsoleUrl(serverUrl, sessionId, accessCode) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new Error('codingLecture.sessionId must not be empty.');
  }
  const url = parseServerUrl(serverUrl);
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
  url.pathname = '/console.html';
  url.search = '';
  url.hash = '';
  url.searchParams.set('sessionId', sessionId.trim());
  if (accessCode) url.searchParams.set('code', String(accessCode));
  return url.toString();
}

function isSecureConsoleOrigin(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch (_) {
    return false;
  }
  return url.protocol === 'https:' || isLoopbackHostname(url.hostname);
}

function getLanAddress(networkInterfaces = os.networkInterfaces()) {
  const external = [];
  for (const entries of Object.values(networkInterfaces || {})) {
    for (const entry of entries || []) {
      const ipv4 = entry && (entry.family === 'IPv4' || String(entry.family) === '4');
      if (!ipv4 || entry.internal || typeof entry.address !== 'string') continue;
      if (entry.address.startsWith('169.254.')) continue;
      external.push(entry.address);
    }
  }
  const privateAddress = external.find((address) =>
    /^10\./.test(address) || /^192\.168\./.test(address) || /^172\.(1[6-9]|2\d|3[01])\./.test(address)
  );
  return privateAddress || external[0] || null;
}

function buildViewerUrl(serverUrl, sessionId, accessCode, networkInterfaces) {
  const url = parseServerUrl(serverUrl);
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]') {
    const lanAddress = getLanAddress(networkInterfaces);
    if (lanAddress) url.hostname = lanAddress;
  }
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  url.searchParams.set('sessionId', String(sessionId).trim());
  if (accessCode) url.searchParams.set('code', String(accessCode));
  return url.toString();
}

function normalizeViewerUrl(candidate, serverUrl, sessionId, accessCode, networkInterfaces) {
  const fallback = buildViewerUrl(serverUrl, sessionId, accessCode, networkInterfaces);
  if (typeof candidate !== 'string' || !candidate.trim()) return fallback;
  let candidateUrl;
  let fallbackUrl;
  try {
    candidateUrl = new URL(candidate);
    fallbackUrl = new URL(fallback);
  } catch (_) {
    return fallback;
  }
  if (candidateUrl.protocol !== 'http:' && candidateUrl.protocol !== 'https:') return fallback;
  if (isLoopbackHostname(candidateUrl.hostname)) candidateUrl.hostname = fallbackUrl.hostname;
  return candidateUrl.toString();
}

function isLoopbackHostname(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function sanitizeEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw new TypeError('Classroom events must be objects.');
  }
  if (!OUTBOUND_TYPES.has(event.type)) {
    throw new Error(`Unsupported instructor event type: ${event.type}`);
  }
  const clean = {};
  for (const [key, value] of Object.entries(event)) {
    if (!SERVER_FIELDS.has(key) && value !== undefined) clean[key] = value;
  }
  return clean;
}

function parseIncoming(data, maxBytes = 1024 * 1024) {
  if (Buffer.isBuffer(data)) {
    if (data.length > maxBytes) return null;
    data = data.toString('utf8');
  } else if (data instanceof ArrayBuffer) {
    if (data.byteLength > maxBytes) return null;
    data = Buffer.from(data).toString('utf8');
  }
  if (typeof data !== 'string' || Buffer.byteLength(data) > maxBytes) return null;
  try {
    const message = JSON.parse(data);
    if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') {
      return null;
    }
    return message;
  } catch (_) {
    return null;
  }
}

module.exports = {
  OUTBOUND_TYPES,
  SERVER_FIELDS,
  buildInstructorUrl,
  buildConsoleUrl,
  isSecureConsoleOrigin,
  buildViewerUrl,
  normalizeViewerUrl,
  getLanAddress,
  sanitizeEvent,
  parseIncoming,
};
