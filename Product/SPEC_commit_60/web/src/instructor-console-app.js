import {
  applyConsoleEvent,
  consoleSocketUrl,
  createBadgeState,
  instructorConsoleRoute,
  microphoneBlockedReason,
} from "./instructor-console-state.js";

const KEYTERM_STORAGE_KEY = "codingLecture.console.keyterms";
const DEVICE_STORAGE_KEY = "codingLecture.console.deviceId";

const dom = {
  session: document.getElementById("session-label"),
  viewer: document.getElementById("viewer-url"),
  blocker: document.getElementById("blocker"),
  blockerText: document.getElementById("blocker-text"),
  device: document.getElementById("device"),
  keyterms: document.getElementById("keyterms"),
  level: document.getElementById("level"),
  test: document.getElementById("test"),
  capture: document.getElementById("capture"),
  stop: document.getElementById("stop"),
  status: document.getElementById("status"),
  transcript: document.getElementById("transcript"),
  students: document.getElementById("students"),
  badges: {
    mic: document.getElementById("badge-mic"),
    deepgram: document.getElementById("badge-deepgram"),
    db: document.getElementById("badge-db"),
    broadcast: document.getElementById("badge-broadcast"),
  },
};

const route = instructorConsoleRoute(window.location.href);
let state = createBadgeState();
let socket = null;
let stream = null;
let recorder = null;
let audioContext = null;
let frame = null;
let mode = "idle";

function dispatch(event) {
  state = applyConsoleEvent(state, event);
  render();
}

function render() {
  for (const [key, node] of Object.entries(dom.badges)) {
    const badge = state[key];
    node.dataset.level = badge.level;
    node.querySelector(".badge-text").textContent = badge.text;
  }
  dom.students.textContent = String(state.students);
  dom.transcript.textContent = state.transcript || "—";
}

function setStatus(text, isError) {
  dom.status.textContent = text;
  dom.status.className = isError ? "status error" : "status";
}

function blockPage(reason) {
  dom.blockerText.textContent = reason.message;
  dom.blocker.hidden = false;
  dom.test.disabled = true;
  dom.capture.disabled = true;
  dom.stop.disabled = true;
  dispatch({ type: "mic.error", message: "사용 불가" });
}

// ---------------------------------------------------------------- websocket

function ensureSocket() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return socket;
  const url = consoleSocketUrl(window.location.href);
  socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  socket.addEventListener("open", () => dispatch({ type: "socket.open" }));
  socket.addEventListener("close", () => {
    socket = null;
    dispatch({ type: "socket.close" });
  });
  socket.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!message || typeof message.type !== "string") return;
    dispatch(message);
    if (message.type === "error") setStatus(`${message.code}: ${message.message}`, true);
  });
  return socket;
}

function sendJson(payload) {
  const active = ensureSocket();
  if (active.readyState === WebSocket.OPEN) {
    active.send(JSON.stringify(payload));
    return true;
  }
  active.addEventListener("open", () => active.send(JSON.stringify(payload)), { once: true });
  return false;
}

// ---------------------------------------------------------------- microphone

async function listDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs = devices.filter((device) => device.kind === "audioinput");
  const saved = window.localStorage.getItem(DEVICE_STORAGE_KEY) || "";
  dom.device.innerHTML = "";
  for (const device of inputs) {
    const option = document.createElement("option");
    option.value = device.deviceId;
    // Labels stay empty until the user grants permission once; that is a
    // browser privacy rule, not a bug, so fall back to a stable placeholder.
    option.textContent = device.label || `마이크 ${dom.device.length + 1}`;
    if (device.deviceId === saved) option.selected = true;
    dom.device.append(option);
  }
  if (!inputs.length) {
    const option = document.createElement("option");
    option.textContent = "입력 장치 없음";
    dom.device.append(option);
  }
}

function meter(mediaStream) {
  audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(mediaStream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const values = new Uint8Array(analyser.fftSize);
  const draw = () => {
    analyser.getByteTimeDomainData(values);
    let sum = 0;
    for (const value of values) {
      const centered = (value - 128) / 128;
      sum += centered * centered;
    }
    dom.level.style.width = `${Math.min(100, Math.sqrt(sum / values.length) * 280)}%`;
    frame = requestAnimationFrame(draw);
  };
  draw();
}

function pickMimeType() {
  if (!window.MediaRecorder) return "";
  const choices = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  return choices.find((value) => MediaRecorder.isTypeSupported(value)) || "";
}

function keyterms() {
  return dom.keyterms.value
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean);
}

async function openStream() {
  const deviceId = dom.device.value;
  const audio = deviceId ? { deviceId: { exact: deviceId } } : true;
  stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
  if (deviceId) window.localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
  meter(stream);
  // Device labels only become readable after the first successful grant.
  await listDevices();
}

async function startTest() {
  try {
    mode = "test";
    await openStream();
    // R-STT-4: a level check must not open a Deepgram session — no audio.start
    // is sent here, so this costs nothing.
    dispatch({ type: "mic.on", testMode: true });
    setStatus("로컬 레벨 측정 중 — 서버로 오디오를 보내지 않습니다.", false);
    toggleButtons(true);
  } catch (error) {
    failMicrophone(error);
  }
}

async function startCapture() {
  try {
    mode = "capture";
    await openStream();
    const mimeType = pickMimeType();
    if (!window.MediaRecorder) throw new Error("이 브라우저는 MediaRecorder를 지원하지 않습니다.");
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    recorder.addEventListener("dataavailable", async (event) => {
      if (!event.data || !event.data.size) return;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      // Straight ArrayBuffer over the socket: the webview version had to
      // base64 every chunk through postMessage, which cost ~33% more bytes.
      socket.send(await event.data.arrayBuffer());
    });
    recorder.addEventListener("stop", () => sendJson({ type: "audio.stop" }));
    sendJson({ type: "audio.start", mimeType: recorder.mimeType || mimeType || "audio/webm", keyterms: keyterms() });
    recorder.start(250);
    window.localStorage.setItem(KEYTERM_STORAGE_KEY, dom.keyterms.value);
    dispatch({ type: "mic.on", testMode: false });
    setStatus("수업 서버로 캡처 중 — 음성이 Deepgram으로 전송되며 원본은 저장되지 않습니다.", false);
    toggleButtons(true);
  } catch (error) {
    failMicrophone(error);
  }
}

function failMicrophone(error) {
  const message = error && error.message ? error.message : String(error);
  dispatch({ type: "mic.error", message: error?.name === "NotAllowedError" ? "권한 거부됨" : "실패" });
  setStatus(
    error?.name === "NotAllowedError"
      ? "브라우저가 마이크 권한을 거부했습니다. 주소창의 자물쇠 아이콘에서 마이크를 허용으로 바꾸세요."
      : message,
    true
  );
  void stopAll();
}

async function stopAll() {
  if (recorder && recorder.state !== "inactive") recorder.stop();
  else if (mode === "capture") sendJson({ type: "audio.stop" });
  recorder = null;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  if (frame) cancelAnimationFrame(frame);
  frame = null;
  if (audioContext) await audioContext.close();
  audioContext = null;
  dom.level.style.width = "0";
  mode = "idle";
  dispatch({ type: "mic.off" });
  toggleButtons(false);
}

function toggleButtons(running) {
  dom.test.disabled = running;
  dom.capture.disabled = running;
  dom.stop.disabled = !running;
}

// ---------------------------------------------------------------- bootstrap

function main() {
  dom.session.textContent = route.sessionId || "(세션 ID 없음)";
  const viewer = new URL("/", window.location.origin);
  viewer.searchParams.set("sessionId", route.sessionId);
  if (route.code) viewer.searchParams.set("code", route.code);
  dom.viewer.textContent = viewer.toString();
  dom.keyterms.value = window.localStorage.getItem(KEYTERM_STORAGE_KEY) || "useEffect, Tree-sitter";
  render();

  const blocked = microphoneBlockedReason({
    isSecureContext: window.isSecureContext,
    hasMediaDevices: !!navigator.mediaDevices,
    hostname: window.location.hostname,
    port: window.location.port,
  });
  if (blocked) {
    blockPage(blocked);
    return;
  }
  if (!route.sessionId) {
    blockPage({ code: "NO_SESSION", message: "주소에 sessionId가 없습니다. VS Code의 Open Instructor Console 명령으로 여세요." });
    return;
  }

  void listDevices();
  navigator.mediaDevices.addEventListener?.("devicechange", () => void listDevices());
  dom.test.addEventListener("click", () => void startTest());
  dom.capture.addEventListener("click", () => void startCapture());
  dom.stop.addEventListener("click", () => void stopAll());
  window.addEventListener("beforeunload", () => {
    if (stream) stream.getTracks().forEach((track) => track.stop());
  });
  ensureSocket();
}

main();
