// Pure state for the instructor console page.
//
// Everything here is browser-API-free on purpose. The microphone panel that
// this page replaces lived in a VS Code webview, where its logic could only be
// exercised by hand — the unit tests passed while the feature was completely
// broken. Keeping route parsing, the secure-context guard, and the badge state
// machine as plain functions means the parts that decide *what the instructor
// sees* are testable in `node --test`.

export function instructorConsoleRoute(urlValue) {
  const url = new URL(urlValue, "http://localhost/");
  return {
    sessionId: url.searchParams.get("sessionId") || "",
    code: url.searchParams.get("code") || url.searchParams.get("accessCode") || "",
  };
}

export function consoleSocketUrl(urlValue) {
  const url = new URL(urlValue, "http://localhost/");
  const { sessionId, code } = instructorConsoleRoute(url.toString());
  if (!sessionId) throw new Error("sessionId is required");
  const socket = new URL(url.toString());
  socket.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  socket.pathname = "/ws";
  socket.hash = "";
  socket.search = "";
  socket.searchParams.set("role", "console");
  socket.searchParams.set("sessionId", sessionId);
  if (code) socket.searchParams.set("code", code);
  return socket.toString();
}

// getUserMedia is gated on a secure context. Plain http:// on a LAN address is
// not one, so `navigator.mediaDevices` is undefined there — the same class of
// failure that made the VS Code webview unusable. Detect it up front and say
// exactly how to fix it instead of surfacing a bare TypeError.
export function microphoneBlockedReason(env = {}) {
  const hostname = String(env.hostname || "");
  const loopback = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
  if (!env.isSecureContext) {
    return {
      code: "INSECURE_CONTEXT",
      message: loopback
        ? "브라우저가 이 페이지를 보안 컨텍스트로 보지 않습니다. 마이크를 쓰려면 HTTPS가 필요합니다."
        : `마이크는 보안 컨텍스트에서만 열립니다. 주소창의 ${hostname || "이 주소"} 대신 http://127.0.0.1:${env.port || "3000"}/console.html 로 여세요.`,
    };
  }
  if (!env.hasMediaDevices) {
    return {
      code: "NO_MEDIA_DEVICES",
      message: "이 브라우저는 navigator.mediaDevices를 제공하지 않습니다. Chrome이나 Edge 최신 버전으로 여세요.",
    };
  }
  return null;
}

const IDLE = Object.freeze({ level: "idle", text: "대기" });

export function createBadgeState() {
  return {
    mic: { ...IDLE },
    deepgram: { ...IDLE },
    db: { ...IDLE },
    broadcast: { ...IDLE },
    students: 0,
    transcript: "",
    ended: false,
  };
}

// A reducer rather than direct DOM writes: the badge rules are the part worth
// asserting, and R-STT-32 forbids colour-only signalling, so every level ships
// with its own text.
export function applyConsoleEvent(state, event) {
  const next = {
    ...state,
    mic: { ...state.mic },
    deepgram: { ...state.deepgram },
    db: { ...state.db },
    broadcast: { ...state.broadcast },
  };
  const type = event && event.type;

  if (type === "socket.open") {
    next.broadcast = { level: "ok", text: "서버 연결됨" };
    return next;
  }
  if (type === "socket.close") {
    next.broadcast = { level: "error", text: "서버 연결 끊김" };
    next.deepgram = { ...IDLE };
    return next;
  }
  if (type === "console.ready") {
    next.broadcast = {
      level: event.instructorOnline ? "ok" : "warn",
      text: event.instructorOnline ? "방송 중" : "강사 확장 미접속",
    };
    if (Number.isSafeInteger(event.count)) next.students = event.count;
    if (event.audioActive) next.deepgram = { level: "warn", text: "다른 클라이언트가 사용 중" };
    return next;
  }
  if (type === "clients") {
    if (Number.isSafeInteger(event.count)) next.students = event.count;
    return next;
  }
  if (type === "mic.on") {
    next.mic = { level: "ok", text: event.testMode ? "로컬 테스트 중" : "캡처 중" };
    return next;
  }
  if (type === "mic.off") {
    next.mic = { level: "idle", text: "정지됨" };
    if (!next.ended) next.deepgram = { ...IDLE };
    return next;
  }
  if (type === "mic.error") {
    next.mic = { level: "error", text: event.message || "마이크 실패" };
    return next;
  }
  if (type === "audio.started") {
    next.deepgram = { level: "ok", text: "전사 중" };
    return next;
  }
  if (type === "transcript.partial") {
    next.transcript = String(event.transcript || "");
    return next;
  }
  if (type === "transcript.final") {
    next.transcript = "";
    // A stored final transcript is the only honest evidence the SQLite write
    // path works, so that is what turns the DB badge green.
    next.db = { level: "ok", text: "확정 자막 저장됨" };
    return next;
  }
  if (type === "session.ended") {
    next.ended = true;
    next.broadcast = { level: "warn", text: "수업 종료됨" };
    next.deepgram = { ...IDLE };
    return next;
  }
  if (type === "error") {
    const code = String(event.code || "");
    if (code.startsWith("DEEPGRAM")) {
      next.deepgram = { level: "error", text: event.message || "Deepgram 실패" };
    } else if (code === "SESSION_ENDED") {
      next.ended = true;
      next.broadcast = { level: "warn", text: "수업 종료됨" };
    } else {
      next.broadcast = { level: "error", text: event.message || code || "서버 오류" };
    }
    return next;
  }
  return next;
}
