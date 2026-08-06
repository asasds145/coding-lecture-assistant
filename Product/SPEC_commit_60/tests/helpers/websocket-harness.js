'use strict';

const WebSocket = require('ws');

function connectWebSocket(url) {
  const socket = new WebSocket(url);
  const queued = [];
  const waiters = [];
  const history = [];

  socket.on('message', (data) => {
    const message = JSON.parse(data.toString('utf8'));
    history.push(message);
    const index = waiters.findIndex((waiter) => waiter.matches(message));
    if (index >= 0) {
      const [waiter] = waiters.splice(index, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    } else {
      queued.push(message);
    }
  });

  const opened = new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });

  function next(type, predicate = () => true, timeoutMs = 3_000) {
    const matches = (message) => message.type === type && predicate(message);
    const index = queued.findIndex(matches);
    if (index >= 0) return Promise.resolve(queued.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { matches, resolve };
      waiter.timer = setTimeout(() => {
        const pendingIndex = waiters.indexOf(waiter);
        if (pendingIndex >= 0) waiters.splice(pendingIndex, 1);
        reject(new Error(`Timed out waiting for ${type}; history=${JSON.stringify(history)}`));
      }, timeoutMs);
      waiters.push(waiter);
    });
  }

  return { socket, opened, next, history };
}

function closeWebSockets(clients) {
  for (const client of clients) {
    if (client.socket.readyState !== WebSocket.CLOSED) client.socket.terminate();
  }
}

module.exports = { closeWebSockets, connectWebSocket };
