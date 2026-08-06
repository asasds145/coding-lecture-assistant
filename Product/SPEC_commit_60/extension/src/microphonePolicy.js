'use strict';

function handleMicrophoneMessage(options) {
  const testMode = !!options.testMode;
  const message = options.message;
  const client = options.client || null;
  let captureActive = !!options.captureActive;
  if (testMode || !message || typeof message.type !== 'string') {
    return { captureActive, rejected: false };
  }
  if (message.type === 'capture.start') {
    if (!client) return { captureActive: false, rejected: true };
    client.startAudio(message.mimeType, options.keyterms || []);
    return { captureActive: true, rejected: false };
  }
  if (message.type === 'capture.chunk') {
    if (captureActive && client) client.sendBinary(message.data);
    return { captureActive, rejected: false };
  }
  if (message.type === 'capture.stop') {
    if (captureActive && client) client.stopAudio();
    return { captureActive: false, rejected: false };
  }
  return { captureActive, rejected: false };
}

module.exports = { handleMicrophoneMessage };
