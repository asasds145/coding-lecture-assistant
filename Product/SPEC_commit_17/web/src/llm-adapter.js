const SETTINGS_KEY = "codingLecture.llmSettings.v1";
const SESSION_KEY = "codingLecture.llmApiKey.session";
const LOCAL_KEY = "codingLecture.llmApiKey.local";

function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function loadLlmSettings(localStorageRef) {
  const saved = parseJson(localStorageRef?.getItem?.(SETTINGS_KEY), {});
  return {
    provider: saved.provider || "OpenAI-compatible",
    endpoint: saved.endpoint || "https://api.openai.com/v1/chat/completions",
    model: saved.model || "gpt-4.1-mini",
    rememberKey: Boolean(saved.rememberKey),
  };
}

export function saveLlmSettings(localStorageRef, settings) {
  const normalized = {
    provider: String(settings.provider || "OpenAI-compatible"),
    endpoint: String(settings.endpoint || ""),
    model: String(settings.model || ""),
    rememberKey: Boolean(settings.rememberKey),
  };
  localStorageRef?.setItem?.(SETTINGS_KEY, JSON.stringify(normalized));
  return normalized;
}

export function loadApiKey({ sessionStorageRef, localStorageRef }) {
  return sessionStorageRef?.getItem?.(SESSION_KEY) || localStorageRef?.getItem?.(LOCAL_KEY) || "";
}

export function saveApiKey({ sessionStorageRef, localStorageRef }, apiKey, remember = false) {
  const value = String(apiKey || "").trim();
  if (remember) {
    localStorageRef?.setItem?.(LOCAL_KEY, value);
    sessionStorageRef?.removeItem?.(SESSION_KEY);
  } else {
    sessionStorageRef?.setItem?.(SESSION_KEY, value);
    localStorageRef?.removeItem?.(LOCAL_KEY);
  }
  return value;
}

export function clearApiKey({ sessionStorageRef, localStorageRef }) {
  sessionStorageRef?.removeItem?.(SESSION_KEY);
  localStorageRef?.removeItem?.(LOCAL_KEY);
}

function tokenFromPayload(payload) {
  return payload?.choices?.[0]?.delta?.content
    ?? payload?.choices?.[0]?.message?.content
    ?? payload?.output_text
    ?? "";
}

export class OpenAICompatibleAdapter {
  // The default must be a wrapper, not a bare `globalThis.fetch` reference: storing the
  // reference on `this` and calling `this.fetchImpl(...)` invokes fetch with the adapter
  // as its receiver, which browsers reject ("Can only call Window.fetch on instances of
  // Window" in WebKit, "Illegal invocation" in Chromium). Wrapping keeps the call on
  // globalThis while still letting tests inject their own fetchImpl untouched.
  constructor({ endpoint, model, getApiKey, fetchImpl = (...args) => globalThis.fetch(...args) }) {
    this.endpoint = endpoint;
    this.model = model;
    this.getApiKey = getApiKey;
    this.fetchImpl = fetchImpl;
  }

  configure({ endpoint, model }) {
    if (endpoint !== undefined) this.endpoint = endpoint;
    if (model !== undefined) this.model = model;
  }

  async stream(messages, { onToken = () => {}, signal } = {}) {
    const apiKey = String(this.getApiKey?.() || "").trim();
    if (!apiKey) throw new Error("LLM API 키가 없습니다.");
    if (!this.endpoint || !this.model) throw new Error("LLM endpoint와 model을 설정해 주세요.");

    const response = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: this.model, messages, stream: true }),
      signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`LLM 요청 실패 (${response.status})${detail ? `: ${detail.slice(0, 180)}` : ""}`);
    }

    if (!response.body?.getReader) {
      const payload = await response.json();
      const token = tokenFromPayload(payload);
      if (token) onToken(token);
      return token;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result = "";

    const consumeLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(":")) return false;
      const raw = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
      if (raw === "[DONE]") return true;
      try {
        const token = tokenFromPayload(JSON.parse(raw));
        if (token) {
          result += token;
          onToken(token);
        }
      } catch {
        // Ignore provider keepalive or non-JSON metadata lines.
      }
      return false;
    };

    let doneSignal = false;
    while (!doneSignal) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : lines.pop() ?? "";
      for (const line of lines) {
        if (consumeLine(line)) {
          doneSignal = true;
          break;
        }
      }
      if (done) break;
    }
    if (buffer) consumeLine(buffer);
    return result;
  }
}
