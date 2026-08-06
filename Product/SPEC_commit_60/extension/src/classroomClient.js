'use strict';

const { EventEmitter } = require('events');
const WebSocket = require('ws');
const { buildInstructorUrl, sanitizeEvent, parseIncoming } = require('./protocol');

const OPEN = 1;
const PERMANENT_CLOSE_CODES = new Set([4409, 4429]);

class ClassroomClient extends EventEmitter {
  constructor(options) {
    super();
    options = options || {};
    this.serverUrl = options.serverUrl;
    this.sessionId = options.sessionId;
    this.accessCode = options.accessCode || '';
    this.WebSocketImpl = options.WebSocketImpl || WebSocket;
    this.maxQueue = options.maxQueue || 1000;
    this.reconnectMinMs = options.reconnectMinMs || 250;
    this.reconnectMaxMs = options.reconnectMaxMs || 10000;
    this.setTimer = options.setTimer || setTimeout;
    this.clearTimer = options.clearTimer || clearTimeout;
    this.socket = null;
    this.queue = [];
    this.shouldReconnect = false;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.activeAudioStart = null;
    this.hasConnected = false;
  }

  get url() {
    return buildInstructorUrl(this.serverUrl, this.sessionId, this.accessCode);
  }

  get connected() {
    return !!this.socket && this.socket.readyState === OPEN;
  }

  connect() {
    this.shouldReconnect = true;
    if (this.socket && (this.socket.readyState === 0 || this.socket.readyState === OPEN)) return;
    this._clearReconnect();
    let socket;
    try {
      socket = new this.WebSocketImpl(this.url);
    } catch (error) {
      this.emit('error', error);
      this._scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.on('open', () => this._onOpen(socket));
    socket.on('message', (data, isBinary) => this._onMessage(socket, data, isBinary));
    socket.on('error', (error) => {
      if (this.socket === socket) this.emit('error', error);
    });
    socket.on('close', (code, reason) => this._onClose(socket, code, reason));
  }

  sendEvent(event) {
    const clean = sanitizeEvent(event);
    const item = { kind: 'json', type: clean.type, key: eventKey(clean), data: JSON.stringify(clean) };
    return this._sendOrQueue(item);
  }

  sendBinary(data) {
    const buffer = toBuffer(data);
    if (!buffer || !buffer.length) return false;
    return this._sendOrQueue({ kind: 'binary', data: buffer });
  }

  startAudio(mimeType, keyterms) {
    this.activeAudioStart = {
      type: 'audio.start',
      mimeType: String(mimeType || 'audio/webm'),
      keyterms: Array.isArray(keyterms) ? keyterms.filter((term) => typeof term === 'string' && term.trim()).map((term) => term.trim()) : [],
    };
    return this.sendEvent(this.activeAudioStart);
  }

  stopAudio() {
    const wasActive = !!this.activeAudioStart;
    this.activeAudioStart = null;
    if (!wasActive) return false;
    if (!this.connected) {
      this.queue = this.queue.filter((item) => item.kind !== 'binary' && item.type !== 'audio.start');
      return false;
    }
    return this.sendEvent({ type: 'audio.stop' });
  }

  async endSessionAndClose(graceMs = 200) {
    this.shouldReconnect = false;
    this._clearReconnect();
    this.activeAudioStart = null;
    this.queue = [];
    const socket = this.socket;
    if (!socket) return;
    if (socket.readyState === OPEN) {
      const data = JSON.stringify(sanitizeEvent({ type: 'session.end' }));
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const timer = this.setTimer(finish, graceMs);
        try {
          socket.send(data, () => {
            this.clearTimer(timer);
            finish();
          });
        } catch (_) {
          this.clearTimer(timer);
          finish();
        }
      });
    }
    if (this.socket === socket) this.socket = null;
    try { socket.close(1000, 'class ended'); } catch (_) { /* already closed */ }
    this.emit('disconnected', { intentional: true });
  }

  close() {
    this.shouldReconnect = false;
    this._clearReconnect();
    this.activeAudioStart = null;
    this.queue = [];
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      try { socket.close(1000, 'extension stopped'); } catch (_) { /* already closed */ }
    }
  }

  _onOpen(socket) {
    if (this.socket !== socket) return;
    const reconnect = this.hasConnected;
    this.hasConnected = true;
    this.reconnectAttempts = 0;
    if (reconnect && this.activeAudioStart && !this.queue.some((item) => item.type === 'audio.start')) {
      try { socket.send(JSON.stringify(sanitizeEvent(this.activeAudioStart))); } catch (_) { /* queued chunks remain */ }
    }
    this._flushQueue();
    this.emit('connected', { reconnect });
  }

  _onMessage(socket, data, isBinary) {
    if (this.socket !== socket || isBinary) return;
    const message = parseIncoming(data);
    if (!message) return;
    this.emit('message', message);
    this.emit(message.type, message);
  }

  _onClose(socket, code, reason) {
    if (this.socket !== socket) return;
    this.socket = null;
    const reconnectRequested = this.shouldReconnect;
    const permanent = PERMANENT_CLOSE_CODES.has(code);
    if (permanent) this.shouldReconnect = false;
    this.emit('disconnected', {
      intentional: !reconnectRequested,
      permanent,
      code,
      reason: Buffer.isBuffer(reason) ? reason.toString('utf8') : String(reason || ''),
    });
    if (this.shouldReconnect) this._scheduleReconnect();
  }

  _sendOrQueue(item) {
    if (this.connected) {
      try {
        this.socket.send(item.data);
        return true;
      } catch (_) {
        // The close event will reconnect; preserve this item below.
      }
    }
    this._enqueue(item);
    return false;
  }

  _enqueue(item) {
    if (item.key) {
      const existing = this.queue.findIndex((queued) => queued.key === item.key);
      if (existing >= 0) this.queue.splice(existing, 1);
    }
    this.queue.push(item);
    if (this.queue.length > this.maxQueue) this.queue.splice(0, this.queue.length - this.maxQueue);
  }

  _flushQueue() {
    if (!this.connected || !this.queue.length) return;
    const pending = this.queue;
    this.queue = [];
    for (let index = 0; index < pending.length; index++) {
      if (!this.connected) {
        this.queue.unshift(...pending.slice(index));
        return;
      }
      try {
        this.socket.send(pending[index].data);
      } catch (_) {
        this.queue.unshift(...pending.slice(index));
        return;
      }
    }
  }

  _scheduleReconnect() {
    if (!this.shouldReconnect || this.reconnectTimer) return;
    const attempt = this.reconnectAttempts++;
    const delay = Math.min(this.reconnectMaxMs, this.reconnectMinMs * (2 ** attempt));
    this.emit('reconnecting', { attempt: attempt + 1, delay });
    this.reconnectTimer = this.setTimer(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  _clearReconnect() {
    if (!this.reconnectTimer) return;
    this.clearTimer(this.reconnectTimer);
    this.reconnectTimer = null;
  }
}

function eventKey(event) {
  if (event.type === 'tree') return 'tree';
  if (event.type === 'file.snapshot' && !event.requestId) return `snapshot:${event.path || ''}`;
  return null;
}

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (Array.isArray(data)) return Buffer.from(data);
  if (typeof data === 'string') {
    try { return Buffer.from(data, 'base64'); } catch (_) { return null; }
  }
  return null;
}

module.exports = { ClassroomClient, eventKey, toBuffer };
