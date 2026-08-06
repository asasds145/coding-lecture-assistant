export function buildStudentWebSocketUrl({ baseUrl, sessionId, code = "" }) {
  const base = new URL(baseUrl, globalThis.location?.href || "http://localhost/");
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = "/ws";
  base.search = "";
  base.searchParams.set("role", "student");
  base.searchParams.set("sessionId", sessionId);
  base.searchParams.set("code", code);
  return base.toString();
}

export class StudentWebSocketClient {
  constructor({
    baseUrl,
    sessionId,
    code = "",
    getAfterSequence = () => 0,
    WebSocketImpl = globalThis.WebSocket,
    onEvent = () => {},
    onStatus = () => {},
    reconnect = true,
  }) {
    this.url = buildStudentWebSocketUrl({ baseUrl, sessionId, code });
    this.getAfterSequence = getAfterSequence;
    this.WebSocketImpl = WebSocketImpl;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.reconnect = reconnect;
    this.socket = null;
    this.closedByUser = false;
    this.retryCount = 0;
    this.retryTimer = null;
    this.requestCounter = 0;
  }

  connect() {
    if (!this.WebSocketImpl) throw new Error("이 브라우저는 WebSocket을 지원하지 않습니다.");
    this.closedByUser = false;
    this.onStatus("connecting");
    const socket = new this.WebSocketImpl(this.url);
    this.socket = socket;

    socket.addEventListener("open", () => {
      this.retryCount = 0;
      this.onStatus("open");
      this.send({ type: "session.resume", afterSequence: this.getAfterSequence() });
    });
    socket.addEventListener("message", (message) => {
      try {
        const parsed = JSON.parse(message.data);
        if (Array.isArray(parsed)) parsed.forEach((event) => this.onEvent(event));
        else this.onEvent(parsed);
      } catch (error) {
        this.onStatus("invalid-message", error);
      }
    });
    socket.addEventListener("error", (error) => this.onStatus("error", error));
    socket.addEventListener("close", (event) => {
      const permanent = event.code === 4409 || event.code === 4429;
      if (permanent) {
        this.reconnect = false;
        const message = event.code === 4429
          ? "수업 정원이 가득 찼습니다. 강사에게 알려 주세요."
          : "종료되었거나 이미 사용 중인 수업입니다. 새 수업 주소를 확인해 주세요.";
        this.onStatus("failed", new Error(message));
        return;
      }
      this.onStatus("closed");
      if (!this.closedByUser && this.reconnect) this.scheduleReconnect();
    });
    return socket;
  }

  scheduleReconnect() {
    clearTimeout(this.retryTimer);
    const delay = Math.min(10_000, 500 * (2 ** this.retryCount));
    this.retryCount += 1;
    this.onStatus("reconnecting", delay);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  send(message) {
    if (this.socket?.readyState !== this.WebSocketImpl.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  requestFile(path) {
    const requestId = `student-file-${Date.now()}-${++this.requestCounter}`;
    return this.send({ type: "file.request", path, requestId }) ? requestId : null;
  }

  close() {
    this.closedByUser = true;
    clearTimeout(this.retryTimer);
    this.socket?.close();
  }
}
