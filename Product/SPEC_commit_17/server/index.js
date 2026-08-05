#!/usr/bin/env node
'use strict';

const { resolve } = require('node:path');
const { ClassroomServer } = require('./src/classroom-server');

function numberFromEnv(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${name} must be a number`);
  return parsed;
}

function optionsFromEnvironment() {
  return {
    host: process.env.HOST || '0.0.0.0',
    port: numberFromEnv('PORT', 3000),
    databasePath: resolve(process.env.LECTURE_DB_PATH || resolve(__dirname, 'data', 'lecture.db')),
    webRoot: resolve(process.env.WEB_ROOT || resolve(__dirname, '..', 'web')),
    publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
    classroomAccessCode: process.env.CLASSROOM_ACCESS_CODE || '',
    replayLimit: numberFromEnv('REPLAY_LIMIT', 512),
    maxStudents: numberFromEnv('MAX_STUDENTS', 30),
    deepgram: {
      apiKey: process.env.DEEPGRAM_API_KEY || '',
      language: process.env.DEEPGRAM_LANGUAGE || 'multi',
      endpointingMs: numberFromEnv('DEEPGRAM_ENDPOINTING_MS', 300),
      keyterms: (process.env.DEEPGRAM_KEYTERMS || '').split(',').map((value) => value.trim()).filter(Boolean)
    }
  };
}

async function main() {
  const server = new ClassroomServer(optionsFromEnvironment());
  const address = await server.start();
  console.log(`[classroom-server] listening on ${address.url}`);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await server.stop();
  };
  process.once('SIGINT', () => stop().then(() => process.exit(0)));
  process.once('SIGTERM', () => stop().then(() => process.exit(0)));
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { ClassroomServer, optionsFromEnvironment };
