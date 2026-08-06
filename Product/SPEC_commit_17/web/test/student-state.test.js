import test from "node:test";
import assert from "node:assert/strict";

import {
  createStudentState,
  normalizeEvent,
  reconcileServerSequence,
  reduceStudentEvent,
  sequenceStorageKey,
  shouldAcceptEvent,
} from "../src/student-state.js";
import { MemoryStorage } from "./test-helpers.js";

test("payload envelope is accepted while top-level contract wins", () => {
  const event = normalizeEvent({
    type: "file.snapshot",
    sequence: 8,
    payload: { type: "wrong", sequence: 3, path: "0:main.py", content: "print(1)" },
  });
  assert.equal(event.type, "file.snapshot");
  assert.equal(event.sequence, 8);
  assert.equal(event.path, "0:main.py");
});

test("tree event consumes extension roots contract", () => {
  const state = createStudentState({ sessionId: "s", storage: new MemoryStorage() });
  const roots = [{ name: "demo", type: "dir", children: [] }];
  reduceStudentEvent(state, { type: "tree", roots });
  assert.deepEqual(state.tree, roots);
});

test("requestless file.snapshot is the instructor active snapshot", () => {
  const state = createStudentState({ sessionId: "s", storage: new MemoryStorage() });
  reduceStudentEvent(state, {
    type: "file.snapshot",
    path: "0:main.py",
    content: "x = 1",
    cursorLine: 0,
    selection: { startLine: 0, startChar: 0, endLine: 0, endChar: 1 },
  });
  state.follow = false;
  state.viewedPath = "0:notes.py";

  const outcome = reduceStudentEvent(state, {
    type: "file.snapshot",
    path: "0:utils.py",
    content: "def helper(): pass",
    cursorLine: 3,
    selection: null,
  });

  assert.equal(state.teacherPath, "0:utils.py");
  assert.equal(state.viewedPath, "0:notes.py", "Follow OFF keeps the student's file");
  assert.equal(state.currentLine, 3);
  assert.deepEqual(outcome.transition, { from: "0:main.py", to: "0:utils.py" });
});

test("requestId snapshot only fills student request cache", () => {
  const state = createStudentState({ sessionId: "s", storage: new MemoryStorage() });
  state.teacherPath = "0:main.py";
  state.currentLine = 2;
  const outcome = reduceStudentEvent(state, {
    type: "file.snapshot",
    requestId: "student-file-1",
    path: "0:notes.py",
    content: "notes = True",
    cursorLine: 99,
  });
  assert.equal(state.teacherPath, "0:main.py");
  assert.equal(state.currentLine, 2);
  assert.equal(state.files["0:notes.py"].content, "notes = True");
  assert.equal(outcome.changed, "snapshot");
});

test("runEnd reads server code and signal fields", () => {
  const state = createStudentState({ sessionId: "s", storage: new MemoryStorage() });
  state.runActive = true;
  reduceStudentEvent(state, { type: "runEnd", code: 7, signal: "SIGTERM" });
  assert.equal(state.runActive, false);
  assert.match(state.output.join(""), /종료 코드 7/);
  assert.match(state.output.join(""), /SIGTERM/);
});

test("recovery events bypass duplicate filtering without decreasing lastSequence", () => {
  const storage = new MemoryStorage({ [sequenceStorageKey("s")]: "20" });
  const state = createStudentState({ sessionId: "s", storage });
  assert.equal(shouldAcceptEvent(state, { sequence: 12, recovery: true }, storage), true);
  assert.equal(state.lastSequence, 20);
  assert.equal(storage.getItem(sequenceStorageKey("s")), "20");
  assert.equal(shouldAcceptEvent(state, { sequence: 20 }, storage), false);
  assert.equal(shouldAcceptEvent(state, { sequence: 21 }, storage), true);
  assert.equal(storage.getItem(sequenceStorageKey("s")), "21");
});

test("a restarted server resets a stale browser sequence watermark", () => {
  const storage = new MemoryStorage({ [sequenceStorageKey("s")]: "500" });
  const state = createStudentState({ sessionId: "s", storage });
  assert.equal(reconcileServerSequence(state, {
    type: "session.connected",
    currentSequence: 40,
  }, storage), true);
  assert.equal(state.lastSequence, 40);
  assert.equal(storage.getItem(sequenceStorageKey("s")), "40");
  assert.equal(shouldAcceptEvent(state, { type: "file.snapshot", sequence: 41 }, storage), true);
});

test("recovery advances the contiguous watermark across an intentionally skipped gap", () => {
  const storage = new MemoryStorage({ [sequenceStorageKey("s")]: "4" });
  const state = createStudentState({ sessionId: "s", storage });
  shouldAcceptEvent(state, { type: "clients", sequence: 9 }, storage);
  assert.equal(state.lastSequence, 4);
  assert.equal(shouldAcceptEvent(state, { type: "file.snapshot", sequence: 10, recovery: true }, storage), true);
  assert.equal(state.lastSequence, 10);
  assert.equal(storage.getItem(sequenceStorageKey("s")), "10");
  assert.equal(state.processedSequences.size, 0);
});

test("out-of-order resume replay is accepted after a newer clients event", () => {
  const storage = new MemoryStorage({ [sequenceStorageKey("s")]: "10" });
  const state = createStudentState({ sessionId: "s", storage });
  assert.equal(shouldAcceptEvent(state, { type: "clients", sequence: 15 }, storage), true);
  assert.equal(state.lastSequence, 10, "a gap must not advance the persisted watermark");
  assert.equal(storage.getItem(sequenceStorageKey("s")), "10");
  assert.equal(shouldAcceptEvent(state, { type: "tree", sequence: 11 }, storage), true);
  assert.equal(shouldAcceptEvent(state, { type: "tree", sequence: 11 }, storage), false);
  assert.equal(state.lastSequence, 11);
  for (let sequence = 12; sequence <= 14; sequence += 1) {
    assert.equal(shouldAcceptEvent(state, { type: "replay", sequence }, storage), true);
  }
  assert.equal(state.lastSequence, 15);
  assert.equal(storage.getItem(sequenceStorageKey("s")), "15");
});
