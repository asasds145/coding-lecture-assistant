'use strict';

const { randomUUID } = require('node:crypto');
const { createReadStream, existsSync, statSync } = require('node:fs');
const http = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { WebSocketServer, WebSocket } = require('ws');

const { DeepgramAdapter } = require('./deepgram');
const { inspectPythonAst } = require('./python-ast');
const { isSecretPath, normalizeRelativePath, safeEqual, sanitizeTreeNodes } = require('./security');
const { accessCodeMatches, ClassroomStore } = require('./store');

const INSTRUCTOR_EVENTS = new Set(['tree', 'file.snapshot', 'runStart', 'output', 'runEnd']);
const RESERVED_EVENT_FIELDS = new Set(['type', 'sessionId', 'sequence', 'timestamp']);
const CLASSROOM_HEALTH_SERVICE = 'coding-lecture-classroom';
const CLASSROOM_HEALTH_PROTOCOL = 1;
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};

function jsonSend(response, statusCode, body) {
  const payload = Buffer.from(JSON.stringify(body));
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': payload.length,
    'cache-control': 'no-store'
  });
  response.end(payload);
}

function socketSend(socket, message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function privateMessage(sessionId, type, fields = {}) {
  return { type, ...fields, sessionId, timestamp: new Date().toISOString() };
}

function parseJson(data) {
  try {
    const parsed = JSON.parse(data.toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isPythonSnapshot(message) {
  return message.languageId === 'python' || String(message.path || '').toLowerCase().endsWith('.py');
}

class ClassroomServer {
  constructor(options = {}) {
    this.host = options.host || '0.0.0.0';
    this.port = options.port ?? 3000;
    this.webRoot = resolve(options.webRoot || resolve(__dirname, '..', '..', 'web'));
    this.publicBaseUrl = options.publicBaseUrl || '';
    this.classroomAccessCode = String(options.classroomAccessCode || '');
    this.replayLimit = Math.max(1, Number(options.replayLimit || 512));
    this.maxStudents = Math.max(1, Number(options.maxStudents || 30));
    this.astDebounceMs = Number(options.astDebounceMs ?? 1_500);
    this.clock = options.clock || (() => new Date());
    this.inspectPythonAst = options.inspectPythonAst || inspectPythonAst;
    this.store = options.store || new ClassroomStore(options.databasePath || ':memory:');
    this.ownsStore = !options.store;
    this.deepgramAdapter = options.deepgramAdapter || new DeepgramAdapter(options.deepgram || {});
    this.sessions = new Map();
    this.httpServer = http.createServer(this.handleHttp.bind(this));
    this.wsServer = new WebSocketServer({ noServer: true, maxPayload: options.maxPayload || 8 * 1024 * 1024 });
    this.httpServer.on('upgrade', this.handleUpgrade.bind(this));
    this.wsServer.on('connection', this.handleConnection.bind(this));
  }

  now() {
    return this.clock().toISOString();
  }

  getOrLoadSession(sessionId) {
    if (this.sessions.has(sessionId)) return this.sessions.get(sessionId);
    const row = this.store.getClass(sessionId);
    if (!row) return null;
    const latest = this.store.latestCodeVersion(sessionId);
    const state = {
      id: sessionId,
      instructor: null,
      // The instructor console is a separate privileged socket that only streams
      // audio. VS Code extension webviews cannot reach getUserMedia, so mic
      // capture has to run in a real browser page while the extension keeps the
      // single `instructor` slot for code broadcasting.
      console: null,
      audioOwner: null,
      students: new Set(),
      clients: new Map(),
      pendingRequests: new Map(),
      replay: [],
      nextSequence: Number(row.last_sequence) + 1,
      tree: null,
      latestSnapshot: latest ? {
        type: 'file.snapshot',
        path: latest.path,
        fileName: latest.file_name,
        languageId: latest.language_id,
        content: latest.content,
        sessionId,
        sequence: Number(latest.sequence),
        timestamp: latest.created_at
      } : null,
      latestCodeUnit: null,
      latestCodeVersionId: latest ? Number(latest.id) : null,
      ended: row.status === 'ended',
      deepgram: null,
      parseTimer: null,
      parseGeneration: 0,
      lastParsedContent: new Map()
    };
    this.sessions.set(sessionId, state);
    return state;
  }

  createInstructorSession(sessionId, accessCode) {
    this.store.ensureClass(sessionId, accessCode, this.now());
    return this.getOrLoadSession(sessionId);
  }

  isPageProtected(pathname) {
    return pathname === '/' || pathname.endsWith('.html') || pathname.startsWith('/session/');
  }

  handleHttp(request, response) {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/health') {
      return jsonSend(response, 200, {
        ok: true,
        service: CLASSROOM_HEALTH_SERVICE,
        protocol: CLASSROOM_HEALTH_PROTOCOL,
        sessions: this.sessions.size,
      });
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return jsonSend(response, 405, { error: 'method not allowed' });
    }
    if (
      this.classroomAccessCode
      && this.isPageProtected(url.pathname)
      && !safeEqual(url.searchParams.get('code') || url.searchParams.get('accessCode') || '', this.classroomAccessCode)
    ) {
      return jsonSend(response, 401, { error: 'invalid access code' });
    }

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return jsonSend(response, 400, { error: 'invalid path' });
    }
    if (pathname === '/' || pathname.startsWith('/session/')) pathname = '/index.html';
    const target = resolve(this.webRoot, `.${pathname}`);
    if (target !== this.webRoot && !target.startsWith(`${this.webRoot}${sep}`)) {
      return jsonSend(response, 403, { error: 'forbidden' });
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      return jsonSend(response, 404, { error: 'not found' });
    }
    response.writeHead(200, {
      'content-type': MIME_TYPES[extname(target).toLowerCase()] || 'application/octet-stream',
      'content-length': statSync(target).size
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(target).pipe(response);
  }

  rejectUpgrade(socket, status, message) {
    const body = JSON.stringify({ error: message });
    socket.end(
      `HTTP/1.1 ${status} ${message}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
    );
  }

  handleUpgrade(request, socket, head) {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/ws') return this.rejectUpgrade(socket, 404, 'not found');
    const role = url.searchParams.get('role');
    const sessionId = url.searchParams.get('sessionId');
    const accessCode = url.searchParams.get('accessCode') || url.searchParams.get('code') || '';
    if (!['instructor', 'student', 'console'].includes(role)) return this.rejectUpgrade(socket, 400, 'invalid role');
    if (!sessionId || !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)) {
      return this.rejectUpgrade(socket, 400, 'invalid sessionId');
    }
    if (this.classroomAccessCode && !safeEqual(accessCode, this.classroomAccessCode)) {
      return this.rejectUpgrade(socket, 401, 'invalid access code');
    }
    try {
      const session = role === 'instructor'
        ? this.createInstructorSession(sessionId, accessCode)
        : this.getOrLoadSession(sessionId);
      if (!session) return this.rejectUpgrade(socket, 404, 'session not found');
      const row = this.store.getClass(sessionId);
      if (!accessCodeMatches(row.access_code_hash, accessCode)) {
        return this.rejectUpgrade(socket, 401, 'invalid access code');
      }
      this.wsServer.handleUpgrade(request, socket, head, (ws) => {
        this.wsServer.emit('connection', ws, request, { role, session, url, accessCode });
      });
    } catch (error) {
      this.rejectUpgrade(socket, error.code === 'INVALID_ACCESS_CODE' ? 401 : 500, error.message);
    }
  }

  handleConnection(socket, request, context) {
    const { role, session, url, accessCode } = context;
    if (session.ended) {
      socketSend(socket, privateMessage(session.id, 'error', { code: 'SESSION_ENDED', message: 'session has ended' }));
      return socket.close(4409, 'session ended');
    }
    if (role === 'instructor' && session.instructor && session.instructor.readyState === WebSocket.OPEN) {
      socketSend(socket, privateMessage(session.id, 'error', { code: 'INSTRUCTOR_EXISTS', message: 'instructor already connected' }));
      return socket.close(4409, 'instructor exists');
    }
    if (role === 'console' && session.console && session.console.readyState === WebSocket.OPEN) {
      socketSend(socket, privateMessage(session.id, 'error', { code: 'CONSOLE_EXISTS', message: 'instructor console already connected' }));
      return socket.close(4409, 'console exists');
    }
    if (role === 'student' && session.students.size >= this.maxStudents) {
      socketSend(socket, privateMessage(session.id, 'error', {
        code: 'CLASS_FULL',
        message: `maximum ${this.maxStudents} students reached`
      }));
      return socket.close(4429, 'class full');
    }

    const clientId = randomUUID();
    session.clients.set(socket, { role, clientId });
    if (role === 'instructor') session.instructor = socket;
    else if (role === 'console') session.console = socket;
    else session.students.add(socket);
    socketSend(socket, privateMessage(session.id, 'session.connected', {
      role,
      clientId,
      count: session.students.size,
      currentSequence: role === 'student' ? session.nextSequence : session.nextSequence - 1
    }));
    if (role === 'instructor') {
      const host = request.headers.host || `localhost:${this.address()?.port || this.port}`;
      const viewer = new URL('/', this.publicBaseUrl || `http://${host}`);
      viewer.searchParams.set('sessionId', session.id);
      if (accessCode) viewer.searchParams.set('code', accessCode);
      socketSend(socket, privateMessage(session.id, 'session.ready', {
        viewerUrl: viewer.toString(),
        count: session.students.size
      }));
      socketSend(socket, privateMessage(session.id, 'clients', { count: session.students.size }));
    } else if (role === 'console') {
      // The console is not a student: it must not change the class headcount.
      // It only needs enough state to render its status badges.
      socketSend(socket, privateMessage(session.id, 'console.ready', {
        count: session.students.size,
        instructorOnline: !!session.instructor && session.instructor.readyState === WebSocket.OPEN,
        audioActive: !!session.deepgram
      }));
    } else {
      // Do not send this newly sequenced event to the joining socket before its
      // session.resume; it will receive the event in replay order.
      this.publishClientCount(session, socket);
    }

    socket.on('message', (data, isBinary) => {
      if (isBinary) return this.handleBinary(session, socket, data);
      const message = parseJson(data);
      if (!message) return this.sendError(socket, session.id, 'INVALID_JSON', 'message must be a JSON object');
      if (role === 'instructor') this.handleInstructorMessage(session, socket, message);
      else if (role === 'console') this.handleConsoleMessage(session, socket, message);
      else this.handleStudentMessage(session, socket, message);
    });
    socket.on('close', () => this.handleSocketClose(session, socket));

    const querySequence = Number(url.searchParams.get('afterSequence') || url.searchParams.get('lastSequence'));
    if (role === 'student' && Number.isSafeInteger(querySequence) && querySequence >= 0) {
      this.resumeStudent(session, socket, querySequence);
    }
  }

  sendError(socket, sessionId, code, message) {
    socketSend(socket, privateMessage(sessionId, 'error', { code, message }));
  }

  handleSocketClose(session, socket) {
    const client = session.clients.get(socket);
    session.clients.delete(socket);
    session.students.delete(socket);
    for (const [requestId, requester] of session.pendingRequests) {
      if (requester === socket) session.pendingRequests.delete(requestId);
    }
    if (client?.role === 'instructor' && session.instructor === socket) {
      session.instructor = null;
      // Tearing the Deepgram stream down with the instructor is deliberate: a
      // stream left open after the class keeps billing.
      this.closeAudio(session);
    }
    if (client?.role === 'console' && session.console === socket) {
      session.console = null;
      if (session.audioOwner === socket) this.closeAudio(session);
    }
    if (client?.role === 'student' && !session.ended) this.publishClientCount(session);
  }

  closeAudio(session) {
    if (session.deepgram) session.deepgram.close();
    session.deepgram = null;
    session.audioOwner = null;
  }

  publishClientCount(session, excludedSocket = null) {
    const count = session.students.size;
    const event = this.createEvent(session, 'clients', { count });
    this.deliverEvent(session, event, null, excludedSocket);
    socketSend(session.instructor, privateMessage(session.id, 'clients', { count }));
    socketSend(session.console, privateMessage(session.id, 'clients', { count }));
  }

  createEvent(session, type, fields = {}) {
    const event = { type };
    for (const [key, value] of Object.entries(fields)) {
      if (!RESERVED_EVENT_FIELDS.has(key)) event[key] = value;
    }
    event.sessionId = session.id;
    event.sequence = session.nextSequence++;
    event.timestamp = this.now();
    this.store.updateSequence(session.id, event.sequence);
    session.replay.push(event);
    if (session.replay.length > this.replayLimit) session.replay.shift();
    return event;
  }

  deliverEvent(session, event, preferredSocket = null, excludedSocket = null) {
    if (preferredSocket && session.students.has(preferredSocket)) socketSend(preferredSocket, event);
    for (const student of session.students) {
      if (student !== preferredSocket && student !== excludedSocket) socketSend(student, event);
    }
  }

  broadcast(session, type, fields = {}, preferredSocket = null) {
    const event = this.createEvent(session, type, fields);
    this.deliverEvent(session, event, preferredSocket);
    return event;
  }

  handleInstructorMessage(session, socket, message) {
    if (message.type === 'session.end') return this.endSession(session, socket);
    if (session.ended) return this.sendError(socket, session.id, 'SESSION_ENDED', 'instructor events are rejected after session.end');
    if (message.type === 'audio.start') return this.startAudio(session, socket, message);
    if (message.type === 'audio.stop') return this.stopAudio(session);
    if (!INSTRUCTOR_EVENTS.has(message.type)) {
      return this.sendError(socket, session.id, 'UNSUPPORTED_EVENT', `unsupported instructor event: ${message.type}`);
    }

    const fields = { ...message };
    if (message.type === 'tree') fields.roots = sanitizeTreeNodes(message.roots);
    if (message.type === 'file.snapshot') {
      if (message.requestId && (message.unavailable === true || message.path == null)) {
        const requester = session.pendingRequests.get(String(message.requestId));
        if (requester) {
          socketSend(requester, privateMessage(session.id, 'file.unavailable', {
            requestId: String(message.requestId),
            message: message.message || 'file is unavailable'
          }));
          session.pendingRequests.delete(String(message.requestId));
        }
        return;
      }
      const path = normalizeRelativePath(message.path);
      if (!path || isSecretPath(path)) return this.sendError(socket, session.id, 'SECRET_PATH', 'secret or unsafe path blocked');
      if (typeof message.content !== 'string') return this.sendError(socket, session.id, 'INVALID_SNAPSHOT', 'content must be a string');
      fields.path = path;
    }
    const preferred = message.requestId ? session.pendingRequests.get(String(message.requestId)) : null;
    const event = this.broadcast(session, message.type, fields, preferred);
    if (message.requestId) session.pendingRequests.delete(String(message.requestId));
    if (event.type === 'tree') session.tree = event;
    if (event.type === 'file.snapshot' && !message.requestId) {
      session.latestSnapshot = event;
      session.latestCodeVersionId = this.store.saveCodeVersion(event);
      this.scheduleAstInspection(session, event);
    }
  }

  handleStudentMessage(session, socket, message) {
    if (message.type === 'session.resume' || message.type === 'resume') {
      const afterSequence = Number(message.afterSequence ?? message.sequence ?? 0);
      if (!Number.isSafeInteger(afterSequence) || afterSequence < 0) {
        return this.sendError(socket, session.id, 'INVALID_SEQUENCE', 'afterSequence must be a non-negative integer');
      }
      return this.resumeStudent(session, socket, afterSequence);
    }
    if (message.type !== 'file.request') {
      return this.sendError(socket, session.id, 'UNSUPPORTED_EVENT', `unsupported student event: ${message.type}`);
    }
    const path = normalizeRelativePath(message.path);
    const requestId = String(message.requestId || randomUUID());
    if (!path || isSecretPath(path)) return this.sendError(socket, session.id, 'SECRET_PATH', 'secret or unsafe path blocked');
    if (!session.instructor || session.instructor.readyState !== WebSocket.OPEN) {
      return this.sendError(socket, session.id, 'INSTRUCTOR_OFFLINE', 'instructor is not connected');
    }
    session.pendingRequests.set(requestId, socket);
    const clientId = session.clients.get(socket)?.clientId;
    socketSend(session.instructor, privateMessage(session.id, 'file.request', { path, requestId, clientId }));
  }

  resumeStudent(session, socket, afterSequence) {
    const current = session.nextSequence - 1;
    const sendCurrentWorkspace = () => {
      if (session.tree) {
        socketSend(socket, {
          ...session.tree,
          recovery: true,
          recoveredFromSequence: session.tree.sequence
        });
      }
      if (session.latestSnapshot) {
        socketSend(socket, {
          ...session.latestSnapshot,
          recovery: true,
          recoveredFromSequence: session.latestSnapshot.sequence
        });
      }
      if (session.latestCodeUnit) {
        socketSend(socket, {
          ...session.latestCodeUnit,
          recovery: true,
          recoveredFromSequence: session.latestCodeUnit.sequence
        });
      }
    };

    if (afterSequence >= current) {
      sendCurrentWorkspace();
      return;
    }
    const firstReplay = session.replay[0]?.sequence ?? session.nextSequence;
    const largeGap = current - afterSequence > this.replayLimit || afterSequence + 1 < firstReplay;
    if (largeGap) {
      sendCurrentWorkspace();
      this.publishClientCount(session);
      return;
    }
    for (const event of session.replay) {
      if (event.sequence > afterSequence) socketSend(socket, event);
    }
    sendCurrentWorkspace();
  }

  handleConsoleMessage(session, socket, message) {
    // The console is trusted for audio only. It must never be able to push code,
    // run output, or end the class — that authority stays with the extension.
    if (session.ended) return this.sendError(socket, session.id, 'SESSION_ENDED', 'console events are rejected after session.end');
    if (message.type === 'audio.start') return this.startAudio(session, socket, message);
    if (message.type === 'audio.stop') return this.stopAudio(session);
    return this.sendError(socket, session.id, 'UNSUPPORTED_EVENT', `unsupported console event: ${message.type}`);
  }

  handleBinary(session, socket, data) {
    if (socket !== session.instructor && socket !== session.console) {
      return this.sendError(socket, session.id, 'BINARY_FORBIDDEN', 'only the instructor or instructor console may stream audio');
    }
    if (session.ended) return this.sendError(socket, session.id, 'SESSION_ENDED', 'audio rejected after session.end');
    if (!session.deepgram) return this.sendError(socket, session.id, 'AUDIO_NOT_STARTED', 'send audio.start before binary audio');
    if (session.audioOwner && socket !== session.audioOwner) {
      return this.sendError(socket, session.id, 'AUDIO_NOT_OWNER', 'another client owns the audio stream');
    }
    session.deepgram.sendAudio(data);
  }

  startAudio(session, socket, message) {
    if (session.deepgram) return this.sendError(socket, session.id, 'AUDIO_ALREADY_STARTED', 'only one Deepgram stream is allowed per class');
    const keyterms = Array.from(new Set([...(message.keyterms || [])].map(String))).slice(0, 100);
    try {
      session.deepgram = this.deepgramAdapter.connect({
        sessionId: session.id,
        keyterms,
        onTranscript: (transcript) => this.handleTranscript(session, transcript),
        // Errors go to whoever is actually holding the microphone, not always
        // the extension — otherwise the console shows a green badge while
        // Deepgram is failing.
        onError: (error) => this.sendError(session.audioOwner || session.instructor, session.id, 'DEEPGRAM_ERROR', error.message),
        onClose: () => { session.deepgram = null; session.audioOwner = null; }
      });
      session.audioOwner = socket;
      socketSend(socket, privateMessage(session.id, 'audio.started'));
    } catch (error) {
      this.sendError(socket, session.id, 'DEEPGRAM_ERROR', error.message);
    }
  }

  stopAudio(session) {
    if (!session.deepgram) return;
    session.deepgram.finalize();
  }

  handleTranscript(session, transcript) {
    if (session.ended) return;
    const type = transcript.is_final ? 'transcript.final' : 'transcript.partial';
    const event = this.broadcast(session, type, transcript);
    // Mirror to the console so the instructor sees the interim transcript
    // preview required by stt-layer-spec.md §6.1.
    socketSend(session.console, event);
    if (event.type === 'transcript.final') {
      this.store.saveFinalTranscript(event, session.latestCodeVersionId);
    }
  }

  scheduleAstInspection(session, snapshot) {
    if (!isPythonSnapshot(snapshot)) return;
    clearTimeout(session.parseTimer);
    const generation = ++session.parseGeneration;
    session.parseTimer = setTimeout(async () => {
      if (session.ended || generation !== session.parseGeneration) return;
      if (session.lastParsedContent.get(snapshot.path) === snapshot.content) return;
      const result = await this.inspectPythonAst(snapshot.content);
      if (!result || session.ended || generation !== session.parseGeneration) return;
      session.lastParsedContent.set(snapshot.path, snapshot.content);
      session.latestCodeUnit = this.broadcast(session, 'code.unit.completed', {
        path: snapshot.path,
        languageId: snapshot.languageId || 'python',
        content: snapshot.content,
        sourceSequence: snapshot.sequence,
        codeVersionId: session.latestCodeVersionId,
        unitKind: result.unitKind,
        range: result.range
      });
    }, this.astDebounceMs);
  }

  endSession(session, socket) {
    if (session.ended) {
      return socketSend(socket, privateMessage(session.id, 'session.end.ack', { alreadyEnded: true }));
    }
    clearTimeout(session.parseTimer);
    session.parseGeneration++;
    if (session.deepgram) session.deepgram.finalize();
    const ended = this.broadcast(session, 'session.ended', { endedAt: this.now() });
    socketSend(session.console, ended);
    session.ended = true;
    this.store.endClass(session.id, ended.timestamp);
    socketSend(socket, privateMessage(session.id, 'session.end.ack', { alreadyEnded: false, sequence: ended.sequence }));
  }

  async start() {
    await new Promise((resolveStart, reject) => {
      const onError = (error) => reject(error);
      this.httpServer.once('error', onError);
      this.httpServer.listen(this.port, this.host, () => {
        this.httpServer.off('error', onError);
        resolveStart();
      });
    });
    return this.address();
  }

  address() {
    const address = this.httpServer.address();
    if (!address || typeof address === 'string') return null;
    return { host: address.address, port: address.port, url: `http://${address.address}:${address.port}` };
  }

  async stop() {
    for (const session of this.sessions.values()) {
      clearTimeout(session.parseTimer);
      if (session.deepgram) session.deepgram.close();
      for (const socket of session.clients.keys()) socket.close(1001, 'server stopping');
    }
    await new Promise((resolveStop) => this.wsServer.close(() => resolveStop()));
    if (this.httpServer.listening) {
      await new Promise((resolveStop) => this.httpServer.close(() => resolveStop()));
    }
    if (this.ownsStore) this.store.close();
  }
}

module.exports = { ClassroomServer };
