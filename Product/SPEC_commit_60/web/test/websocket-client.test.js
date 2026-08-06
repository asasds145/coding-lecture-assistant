import test from "node:test";
import assert from "node:assert/strict";

import { StudentWebSocketClient } from "../src/websocket-client.js";

class FakeWebSocket {
  static OPEN = 1;
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = new Map();
    this.sent = [];
    FakeWebSocket.instances.push(this);
  }

  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(listener);
  }

  emit(name, payload = {}) {
    if (name === "open") this.readyState = FakeWebSocket.OPEN;
    for (const listener of this.listeners.get(name) || []) listener(payload);
  }

  send(value) {
    this.sent.push(JSON.parse(value));
  }

  close() {
    this.readyState = 3;
  }
}

test("student WebSocket uses query contract and resumes after local sequence", () => {
  FakeWebSocket.instances = [];
  const client = new StudentWebSocketClient({
    baseUrl: "https://class.example/room",
    sessionId: "session 7",
    code: "4321",
    getAfterSequence: () => 41,
    WebSocketImpl: FakeWebSocket,
    reconnect: false,
  });
  const socket = client.connect();
  const url = new URL(socket.url);
  assert.equal(url.protocol, "wss:");
  assert.equal(url.pathname, "/ws");
  assert.equal(url.searchParams.get("role"), "student");
  assert.equal(url.searchParams.get("sessionId"), "session 7");
  assert.equal(url.searchParams.get("code"), "4321");

  socket.emit("open");
  assert.deepEqual(socket.sent[0], { type: "session.resume", afterSequence: 41 });
  const requestId = client.requestFile("0:notes.py");
  assert.equal(typeof requestId, "string");
  assert.deepEqual(socket.sent[1], { type: "file.request", path: "0:notes.py", requestId });
});

test("payload and top-level events are both delivered by the socket", () => {
  const received = [];
  const client = new StudentWebSocketClient({
    baseUrl: "http://localhost:3000",
    sessionId: "s",
    WebSocketImpl: FakeWebSocket,
    reconnect: false,
    onEvent: (event) => received.push(event),
  });
  const socket = client.connect();
  socket.emit("message", { data: JSON.stringify([{ type: "tree" }, { type: "active", payload: { path: "0:a.py" } }]) });
  assert.equal(received.length, 2);
});
