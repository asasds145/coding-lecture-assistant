'use strict';

const http = require('http');
const https = require('https');

const FALLBACK_PORTS = ['3000', '3100'];
const CLASSROOM_HEALTH_SERVICE = 'coding-lecture-classroom';
const CLASSROOM_HEALTH_PROTOCOL = 1;
const MAX_HEALTH_BODY_BYTES = 4096;

function healthUrl(serverUrl) {
  const url = new URL(serverUrl);
  if (url.protocol === 'ws:') url.protocol = 'http:';
  else if (url.protocol === 'wss:') url.protocol = 'https:';
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Classroom server URL must use http, https, ws, or wss.');
  }
  url.pathname = '/health';
  url.search = '';
  url.hash = '';
  return url;
}

function candidateServerUrls(preferredUrl, fallbackPorts = FALLBACK_PORTS) {
  const preferred = new URL(preferredUrl);
  const candidates = [preferred.toString()];
  const loopback = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(preferred.hostname);
  if (!loopback) return candidates;

  for (const port of fallbackPorts) {
    const candidate = new URL(preferred);
    candidate.port = String(port);
    const value = candidate.toString();
    if (!candidates.includes(value)) candidates.push(value);
  }
  return candidates;
}

function isClassroomHealth(statusCode, body) {
  if (statusCode !== 200) return false;
  try {
    const payload = JSON.parse(body);
    return payload?.ok === true
      && payload.service === CLASSROOM_HEALTH_SERVICE
      && payload.protocol === CLASSROOM_HEALTH_PROTOCOL
      && Number.isInteger(payload.sessions)
      && payload.sessions >= 0;
  } catch (_) {
    return false;
  }
}

function probeClassroomServer(serverUrl, timeoutMs = 700) {
  return new Promise((resolve) => {
    let target;
    try {
      target = healthUrl(serverUrl);
    } catch (_) {
      resolve(false);
      return;
    }

    const transport = target.protocol === 'https:' ? https : http;
    let request = null;
    let response = null;
    let settled = false;
    let deadline = null;
    const settle = (available) => {
      if (settled) return;
      settled = true;
      if (deadline) clearTimeout(deadline);
      if (!available) {
        if (response && !response.destroyed) response.destroy();
        if (request && !request.destroyed) request.destroy();
      }
      resolve(available);
    };

    const deadlineMs = Number.isFinite(Number(timeoutMs)) ? Math.max(1, Number(timeoutMs)) : 700;
    deadline = setTimeout(() => settle(false), deadlineMs);
    try {
      request = transport.get(target, (incoming) => {
        response = incoming;
        let ended = false;
        let bodyBytes = 0;
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          bodyBytes += Buffer.byteLength(chunk);
          if (bodyBytes > MAX_HEALTH_BODY_BYTES) return settle(false);
          body += chunk;
        });
        response.once('end', () => {
          ended = true;
          settle(response.complete !== false && isClassroomHealth(response.statusCode, body));
        });
        response.once('aborted', () => settle(false));
        response.once('error', () => settle(false));
        response.once('close', () => {
          if (!ended) settle(false);
        });
      });
      request.once('error', () => settle(false));
      request.once('close', () => {
        if (!response) settle(false);
      });
    } catch (_) {
      settle(false);
    }
  });
}

async function discoverClassroomServerUrl(preferredUrl, options = {}) {
  const candidates = candidateServerUrls(preferredUrl, options.fallbackPorts);
  const probe = options.probe || probeClassroomServer;
  const results = await Promise.all(candidates.map(async (candidate) => ({
    candidate,
    available: await probe(candidate),
  })));
  return results.find((result) => result.available)?.candidate || null;
}

module.exports = {
  FALLBACK_PORTS,
  CLASSROOM_HEALTH_SERVICE,
  CLASSROOM_HEALTH_PROTOCOL,
  healthUrl,
  candidateServerUrls,
  isClassroomHealth,
  probeClassroomServer,
  discoverClassroomServerUrl,
};
