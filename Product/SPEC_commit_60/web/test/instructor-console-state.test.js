import test from "node:test";
import assert from "node:assert/strict";

import {
  applyConsoleEvent,
  consoleSocketUrl,
  createBadgeState,
  instructorConsoleRoute,
  microphoneBlockedReason,
} from "../src/instructor-console-state.js";

test("console route reads sessionId and either access code spelling", () => {
  assert.deepEqual(instructorConsoleRoute("http://127.0.0.1:3000/console.html?sessionId=class-7&code=4321"), {
    sessionId: "class-7",
    code: "4321",
  });
  assert.deepEqual(instructorConsoleRoute("http://127.0.0.1:3000/console.html?sessionId=c&accessCode=z"), {
    sessionId: "c",
    code: "z",
  });
});

test("console socket url targets /ws with the console role", () => {
  assert.equal(
    consoleSocketUrl("http://127.0.0.1:3000/console.html?sessionId=class-7&code=4321"),
    "ws://127.0.0.1:3000/ws?role=console&sessionId=class-7&code=4321"
  );
  assert.equal(
    consoleSocketUrl("https://lecture.example/console.html?sessionId=c"),
    "wss://lecture.example/ws?role=console&sessionId=c"
  );
  assert.throws(() => consoleSocketUrl("http://127.0.0.1:3000/console.html"), /sessionId/);
});

test("a LAN http origin is rejected with the loopback instruction", () => {
  const reason = microphoneBlockedReason({
    isSecureContext: false,
    hasMediaDevices: true,
    hostname: "10.10.0.86",
    port: "3000",
  });
  assert.equal(reason.code, "INSECURE_CONTEXT");
  // The whole point of the guard: tell the instructor the exact URL that works
  // instead of letting getUserMedia fail with a bare TypeError.
  assert.match(reason.message, /127\.0\.0\.1:3000/);
});

test("a loopback origin with mediaDevices is allowed", () => {
  assert.equal(
    microphoneBlockedReason({ isSecureContext: true, hasMediaDevices: true, hostname: "127.0.0.1", port: "3000" }),
    null
  );
});

test("a secure context without mediaDevices reports the browser, not the URL", () => {
  const reason = microphoneBlockedReason({ isSecureContext: true, hasMediaDevices: false, hostname: "127.0.0.1" });
  assert.equal(reason.code, "NO_MEDIA_DEVICES");
});

test("badges follow the capture lifecycle", () => {
  let state = createBadgeState();
  assert.equal(state.broadcast.level, "idle");

  state = applyConsoleEvent(state, { type: "socket.open" });
  assert.equal(state.broadcast.level, "ok");

  state = applyConsoleEvent(state, { type: "console.ready", instructorOnline: true, count: 3, audioActive: false });
  assert.equal(state.students, 3);
  assert.equal(state.broadcast.text, "방송 중");

  state = applyConsoleEvent(state, { type: "mic.on", testMode: false });
  state = applyConsoleEvent(state, { type: "audio.started" });
  assert.equal(state.mic.level, "ok");
  assert.equal(state.deepgram.level, "ok");

  state = applyConsoleEvent(state, { type: "transcript.partial", transcript: "안녕" });
  assert.equal(state.transcript, "안녕");
  assert.equal(state.db.level, "idle", "a partial is never persisted, so DB stays unproven");

  state = applyConsoleEvent(state, { type: "transcript.final", transcript: "안녕하세요" });
  assert.equal(state.transcript, "");
  assert.equal(state.db.level, "ok");

  state = applyConsoleEvent(state, { type: "mic.off" });
  assert.equal(state.mic.level, "idle");
  assert.equal(state.deepgram.level, "idle");
});

test("console.ready without the extension warns instead of claiming broadcast", () => {
  const state = applyConsoleEvent(createBadgeState(), {
    type: "console.ready",
    instructorOnline: false,
    count: 0,
  });
  assert.equal(state.broadcast.level, "warn");
  assert.equal(state.broadcast.text, "강사 확장 미접속");
});

test("Deepgram errors land on the Deepgram badge only", () => {
  let state = applyConsoleEvent(createBadgeState(), { type: "socket.open" });
  state = applyConsoleEvent(state, { type: "error", code: "DEEPGRAM_ERROR", message: "키 없음" });
  assert.equal(state.deepgram.level, "error");
  assert.equal(state.deepgram.text, "키 없음");
  // Failure isolation: STT dying must not make the broadcast look dead.
  assert.equal(state.broadcast.level, "ok");
});

test("session end stops claiming an active transcription", () => {
  let state = applyConsoleEvent(createBadgeState(), { type: "socket.open" });
  state = applyConsoleEvent(state, { type: "audio.started" });
  state = applyConsoleEvent(state, { type: "session.ended" });
  assert.equal(state.ended, true);
  assert.equal(state.deepgram.level, "idle");
  assert.equal(state.broadcast.level, "warn");
});
