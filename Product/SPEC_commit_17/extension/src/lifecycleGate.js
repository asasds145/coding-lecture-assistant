'use strict';

class LifecycleGate {
  constructor() {
    this.generation = 0;
    /** @type {{ generation: number, promise: Promise<unknown> } | null} */
    this.pending = null;
  }

  /**
   * @param {(isCurrent: () => boolean) => unknown | Promise<unknown>} action
   * @returns {Promise<unknown>}
   */
  run(action) {
    const generation = this.generation;
    if (this.pending?.generation === generation) return this.pending.promise;

    const promise = Promise.resolve().then(() => action(() => this.generation === generation));
    const entry = { generation, promise };
    this.pending = entry;
    const clear = () => {
      if (this.pending === entry) this.pending = null;
    };
    promise.then(clear, clear);
    return promise;
  }

  cancel() {
    this.generation += 1;
  }
}

module.exports = { LifecycleGate };
