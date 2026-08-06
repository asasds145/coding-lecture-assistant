'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LifecycleGate } = require('../src/lifecycleGate');

function deferred() {
  /** @type {() => void} */
  let resolve = () => {};
  const promise = new Promise((resolvePromise) => { resolve = () => resolvePromise(); });
  return { promise, resolve };
}

test('coalesces duplicate starts in the same lifecycle generation', async () => {
  const gate = new LifecycleGate();
  const discovery = deferred();
  let starts = 0;
  const action = async (isCurrent) => {
    starts += 1;
    await discovery.promise;
    return isCurrent();
  };

  const first = gate.run(action);
  const duplicate = gate.run(action);
  assert.equal(first, duplicate);
  discovery.resolve();
  assert.equal(await first, true);
  assert.equal(starts, 1);
});

test('cancellation invalidates an awaited start and permits a fresh generation', async () => {
  const gate = new LifecycleGate();
  const oldDiscovery = deferred();
  const oldStart = gate.run(async (isCurrent) => {
    await oldDiscovery.promise;
    return isCurrent();
  });

  gate.cancel();
  const replacement = gate.run(async (isCurrent) => isCurrent());
  assert.notEqual(replacement, oldStart);
  assert.equal(await replacement, true);

  oldDiscovery.resolve();
  assert.equal(await oldStart, false);
});
