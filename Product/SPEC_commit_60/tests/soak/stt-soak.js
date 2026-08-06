#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const WebSocket = require('ws');

const { ClassroomServer } = require('../../server/src/classroom-server');
const { ClassroomStore } = require('../../server/src/store');

const minutes = Number(process.env.SOAK_MINUTES || 50);
if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('SOAK_MINUTES must be positive');

class SoakDeepgram {
  constructor() { this.connectCount = 0; this.chunkCount = 0; }
  connect() {
    this.connectCount += 1;
    return {
      sendAudio: () => { this.chunkCount += 1; return true; },
      finalize: () => {},
      close: () => {},
    };
  }
}

async function main() {
  const store = new ClassroomStore(':memory:');
  const deepgram = new SoakDeepgram();
  const server = new ClassroomServer({
    host: '127.0.0.1', port: 0, store, deepgramAdapter: deepgram,
  });
  const address = await server.start();
  const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws?role=instructor&sessionId=soak`);
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  socket.send(JSON.stringify({ type: 'audio.start', keyterms: ['useEffect', 'Tree-sitter'] }));

  const durationMs = minutes * 60_000;
  const started = Date.now();
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      socket.send(Buffer.alloc(320));
      if (Date.now() - started >= durationMs) {
        clearInterval(timer);
        resolve();
      }
    }, 250);
  });

  socket.send(JSON.stringify({ type: 'audio.stop' }));
  assert.equal(deepgram.connectCount, 1);
  assert.ok(deepgram.chunkCount > 0);
  socket.terminate();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await server.stop();
  store.close();
  console.log(`STT relay soak passed: ${minutes} minute(s), ${deepgram.chunkCount} chunks, one upstream connection`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
