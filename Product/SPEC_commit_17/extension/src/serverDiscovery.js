'use strict';

const http = require('http');
const https = require('https');

const FALLBACK_PORTS = ['3000', '3100'];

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
    return payload?.ok === true && Number.isInteger(payload.sessions) && payload.sessions >= 0;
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
    const request = transport.get(target, { timeout: timeoutMs }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        if (body.length <= 4096) body += chunk;
      });
      response.on('end', () => resolve(isClassroomHealth(response.statusCode, body)));
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(false));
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
  healthUrl,
  candidateServerUrls,
  isClassroomHealth,
  probeClassroomServer,
  discoverClassroomServerUrl,
};
