export const PROFILE_STORAGE_KEY = "codingLecture.profile.v1";
const SEQUENCE_PREFIX = "codingLecture.lastSequence.";

export function sequenceStorageKey(sessionId) {
  return `${SEQUENCE_PREFIX}${sessionId}`;
}

export function safeParse(value, fallback = null) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function normalizeEvent(raw) {
  const parsed = typeof raw === "string" ? safeParse(raw) : raw;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const payload = parsed.payload && typeof parsed.payload === "object" ? parsed.payload : {};
  return {
    ...payload,
    ...parsed,
    type: parsed.type ?? payload.type,
    sessionId: parsed.sessionId ?? payload.sessionId,
    sequence: parsed.sequence ?? payload.sequence,
    timestamp: parsed.timestamp ?? payload.timestamp,
  };
}

export function loadProfile(storage) {
  const value = safeParse(storage?.getItem?.(PROFILE_STORAGE_KEY), {});
  return {
    level: typeof value?.level === "string" ? value.level : "초급",
    preference: typeof value?.preference === "string" ? value.preference : "예제 중심",
  };
}

export function saveProfile(storage, profile) {
  const normalized = {
    level: String(profile?.level || "초급"),
    preference: String(profile?.preference || "예제 중심"),
  };
  storage?.setItem?.(PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function loadLastSequence(storage, sessionId) {
  const value = Number(storage?.getItem?.(sequenceStorageKey(sessionId)) ?? 0);
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function persistLastSequence(storage, sessionId, sequence) {
  if (Number.isSafeInteger(sequence) && sequence >= 0) {
    storage?.setItem?.(sequenceStorageKey(sessionId), String(sequence));
  }
}

export function reconcileServerSequence(state, event, storage) {
  if (event?.type !== "session.connected") return false;
  const currentSequence = Number(event.currentSequence);
  if (!Number.isSafeInteger(currentSequence) || currentSequence < 0 || state.lastSequence <= currentSequence) {
    return false;
  }
  state.lastSequence = currentSequence;
  state.processedSequences.clear();
  persistLastSequence(storage, state.sessionId, currentSequence);
  return true;
}

export function createStudentState({ sessionId, storage }) {
  const lastSequence = loadLastSequence(storage, sessionId);
  return {
    sessionId,
    lastSequence,
    processedSequences: new Set(),
    profile: loadProfile(storage),
    follow: true,
    teacherPath: "",
    viewedPath: "",
    files: {},
    tree: [],
    currentLine: null,
    teacherSelection: null,
    clients: 0,
    output: [],
    runActive: false,
    captionVisible: false,
    transcriptPartial: "",
    transcriptFinals: [],
    ended: false,
    unknownEvents: [],
  };
}

export function shouldAcceptEvent(state, event, storage) {
  const sequence = Number(event?.sequence);
  if (!Number.isSafeInteger(sequence) || sequence < 0) return true;
  if (event?.recovery === true) {
    if (sequence > state.lastSequence) {
      state.lastSequence = sequence;
      persistLastSequence(storage, state.sessionId, sequence);
    }
    for (const pending of state.processedSequences) {
      if (pending <= state.lastSequence) state.processedSequences.delete(pending);
    }
    return true;
  }
  // Apply unseen events immediately, but persist only the largest contiguous
  // watermark. A fresh clients event can arrive before older resume replay;
  // storing that high sequence as complete would permanently skip the gap.
  if (sequence <= state.lastSequence || state.processedSequences.has(sequence)) return false;
  state.processedSequences.add(sequence);
  let advanced = false;
  while (state.processedSequences.has(state.lastSequence + 1)) {
    state.processedSequences.delete(state.lastSequence + 1);
    state.lastSequence += 1;
    advanced = true;
  }
  if (advanced) persistLastSequence(storage, state.sessionId, state.lastSequence);
  return true;
}

function eventContent(event) {
  return String(event.content ?? event.text ?? event.source ?? event.code ?? "");
}

function eventPath(event) {
  return String(event.path ?? event.filePath ?? event.file ?? "");
}

export function reduceStudentEvent(state, event) {
  const type = event?.type;
  const path = eventPath(event);

  switch (type) {
    case "tree":
    case "workspace.tree":
      state.tree = event.tree ?? event.roots ?? event.files ?? event.items ?? [];
      break;
    case "active":
    case "file.active": {
      const previous = state.teacherPath;
      state.teacherPath = path || state.teacherPath;
      state.viewedPath ||= state.teacherPath;
      if (path) {
        state.files[path] = {
          ...(state.files[path] || {}),
          content: eventContent(event),
          language: event.language ?? event.languageId ?? "",
          version: event.version ?? event.codeVersion ?? null,
        };
      }
      state.currentLine = event.currentLine ?? event.line ?? null;
      state.teacherSelection = event.selection ?? event.teacherSelection ?? null;
      return { changed: "active", transition: previous && previous !== path ? { from: previous, to: path } : null };
    }
    case "file.snapshot":
    case "code.snapshot":
    case "code.patch": {
      if (path) {
        state.files[path] = {
          ...(state.files[path] || {}),
          content: eventContent(event),
          language: event.language ?? event.languageId ?? state.files[path]?.language ?? "",
          version: event.version ?? event.codeVersion ?? state.files[path]?.version ?? null,
        };
      }
      if ((type === "file.snapshot" || type === "code.snapshot") && !event.requestId) {
        const previous = state.teacherPath;
        state.teacherPath = path || state.teacherPath;
        if (state.follow || !state.viewedPath) state.viewedPath = state.teacherPath;
        state.currentLine = event.cursorLine ?? event.currentLine ?? event.line ?? null;
        state.teacherSelection = event.selection ?? event.teacherSelection ?? null;
        return {
          changed: "active",
          transition: previous && previous !== path ? { from: previous, to: path } : null,
        };
      }
      return { changed: "snapshot", path };
    }
    case "file.deleted":
      if (path) delete state.files[path];
      break;
    case "clients":
    case "client.count":
      state.clients = Number(event.count ?? event.clients ?? event.clientCount ?? 0) || 0;
      break;
    case "runStart":
    case "run.start":
      state.runActive = true;
      state.output = [];
      break;
    case "output":
    case "run.output":
      state.output.push(String(event.output ?? event.data ?? event.text ?? ""));
      state.output = state.output.slice(-300);
      break;
    case "runEnd":
    case "run.end":
      state.runActive = false;
      if (event.exitCode !== undefined || event.code !== undefined) {
        state.output.push(`\n[종료 코드 ${event.exitCode ?? event.code}]`);
      }
      if (event.signal) state.output.push(` [신호 ${event.signal}]`);
      break;
    case "transcript.partial":
      state.transcriptPartial = String(event.transcript ?? event.text ?? "");
      break;
    case "transcript.final":
      state.transcriptPartial = "";
      state.transcriptFinals.push({
        text: String(event.transcript ?? event.text ?? ""),
        timestamp: event.timestamp ?? Date.now(),
        words: event.words ?? [],
        codeVersion: event.codeVersion ?? event.codeVersionId ?? null,
      });
      state.transcriptFinals = state.transcriptFinals.slice(-100);
      break;
    case "session.ended":
      state.ended = true;
      break;
    case "code.unit.completed":
      return { changed: "code-unit", unit: event };
    default:
      state.unknownEvents.push(event);
      state.unknownEvents = state.unknownEvents.slice(-20);
      return { changed: "unknown" };
  }
  return { changed: type || "unknown" };
}
