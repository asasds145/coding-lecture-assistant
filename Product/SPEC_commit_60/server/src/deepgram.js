'use strict';

const { createHash } = require('node:crypto');
const WebSocket = require('ws');

const DEEPGRAM_URL = 'wss://api.deepgram.com/v1/listen';

function buildDeepgramUrl(options = {}) {
  const url = new URL(options.url || DEEPGRAM_URL);
  url.searchParams.set('model', options.model || 'nova-3');
  url.searchParams.set('language', options.language || 'ko');
  url.searchParams.set('interim_results', 'true');
  url.searchParams.set('punctuate', 'true');
  url.searchParams.set('smart_format', 'true');
  url.searchParams.set('endpointing', String(options.endpointingMs ?? 5000));
  url.searchParams.set('utterance_end_ms', String(options.utteranceEndMs ?? 5000));
  for (const keyterm of (options.keyterms || []).slice(0, 100)) {
    if (String(keyterm).trim()) {
      url.searchParams.append('keyterm', String(keyterm).trim());
    }
  }
  return url.toString();
}

function normalizeWords(words) {
  if (!Array.isArray(words)) return [];
  return words.map((word) => ({
    word: String(word.word || word.punctuated_word || ''),
    start: Number.isFinite(word.start) ? word.start : null,
    end: Number.isFinite(word.end) ? word.end : null,
    confidence: Number.isFinite(word.confidence) ? word.confidence : null
  }));
}

function transcriptFromDeepgram(message) {
  if (!message || message.type !== 'Results') return null;
  const alternative = message.channel?.alternatives?.[0];
  const text = alternative?.transcript;
  if (typeof text !== 'string' || text.length === 0) return null;
  const requestId = String(message.metadata?.request_id || message.request_id || 'stream');
  const segmentIdentity = [
    requestId,
    message.start ?? 'unknown-start',
    message.duration ?? 'unknown-duration',
    alternative.words?.at?.(-1)?.end ?? 'unknown-end'
  ].join(':');
  return {
    itemId: `${requestId}:${createHash('sha256').update(segmentIdentity).digest('hex').slice(0, 16)}`,
    text,
    is_final: message.is_final === true,
    speech_final: message.speech_final === true,
    elapsedSeconds: Number.isFinite(message.start) ? message.start : null,
    duration: Number.isFinite(message.duration) ? message.duration : null,
    confidence: Number.isFinite(alternative.confidence) ? alternative.confidence : null,
    words: normalizeWords(alternative.words)
  };
}

class DeepgramAdapter {
  constructor(options = {}) {
    this.apiKey = options.apiKey || '';
    this.WebSocketImpl = options.WebSocketImpl || WebSocket;
    this.options = options;
  }

  connect({ keyterms = [], onTranscript, onError = () => {}, onClose = () => {} }) {
    if (!this.apiKey) {
      throw new Error('DEEPGRAM_API_KEY is required before audio.start');
    }
    const combinedKeyterms = [...(this.options.keyterms || []), ...keyterms];
    const url = buildDeepgramUrl({ ...this.options, keyterms: combinedKeyterms });
    const socket = new this.WebSocketImpl(url, {
      headers: { Authorization: `Token ${this.apiKey}` }
    });
    const pendingAudio = [];
    let stopped = false;
    let keepAliveTimer = null;

    socket.on('open', () => {
      for (const chunk of pendingAudio.splice(0)) socket.send(chunk);
      keepAliveTimer = setInterval(() => {
        if (!stopped && (socket.readyState === socket.OPEN || socket.readyState === 1)) {
          socket.send(JSON.stringify({ type: 'KeepAlive' }));
        }
      }, 4000);
      keepAliveTimer.unref?.();
    });
    socket.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        const transcript = transcriptFromDeepgram(parsed);
        if (transcript) onTranscript(transcript);
      } catch (error) {
        onError(error);
      }
    });
    socket.on('error', onError);
    socket.on('close', () => {
      clearInterval(keepAliveTimer);
      onClose();
    });

    return {
      url,
      sendAudio(chunk) {
        if (stopped) return false;
        if (socket.readyState === socket.OPEN || socket.readyState === 1) socket.send(chunk);
        else pendingAudio.push(Buffer.from(chunk));
        return true;
      },
      finalize() {
        if (stopped) return;
        const finish = () => {
          if (socket.readyState === socket.OPEN || socket.readyState === 1) {
            socket.send(JSON.stringify({ type: 'Finalize' }));
            socket.send(JSON.stringify({ type: 'CloseStream' }));
          }
        };
        if (socket.readyState === socket.CONNECTING || socket.readyState === 0) socket.once('open', finish);
        else finish();
        stopped = true;
        clearInterval(keepAliveTimer);
      },
      close() {
        stopped = true;
        clearInterval(keepAliveTimer);
        if (socket.readyState === socket.OPEN || socket.readyState === 1) {
          socket.send(JSON.stringify({ type: 'CloseStream' }));
          socket.close();
        } else if (typeof socket.terminate === 'function') {
          socket.terminate();
        }
      }
    };
  }
}

module.exports = {
  DEEPGRAM_URL,
  DeepgramAdapter,
  buildDeepgramUrl,
  transcriptFromDeepgram
};
