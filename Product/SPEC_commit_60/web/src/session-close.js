const CLOSED_PREFIX = "codingLecture.closed.";
const RESULT_PREFIX = "codingLecture.closingResult.";

export class SessionCloseCoordinator {
  constructor({ sessionId, storage, adapter, context }) {
    this.sessionId = sessionId;
    this.storage = storage;
    this.adapter = adapter;
    this.context = context;
    this.running = null;
  }

  get closedKey() {
    return `${CLOSED_PREFIX}${this.sessionId}`;
  }

  get resultKey() {
    return `${RESULT_PREFIX}${this.sessionId}`;
  }

  previousResult() {
    return this.storage?.getItem?.(this.resultKey) || "";
  }

  async handle({ onToken = () => {} } = {}) {
    if (this.running) return this.running;
    if (this.storage?.getItem?.(this.closedKey) === "1") {
      return { called: false, text: this.previousResult() || this.context.localClosingFallback() };
    }

    // Mark before awaiting so duplicate session.ended events are idempotent.
    this.storage?.setItem?.(this.closedKey, "1");
    this.running = (async () => {
      let text = "";
      try {
        text = await this.adapter.stream(this.context.buildClosingMessages(), {
          onToken: (token) => {
            text += token;
            onToken(token);
          },
        });
      } catch (error) {
        text = this.context.localClosingFallback();
        return { called: true, text, fallback: true, error };
      } finally {
        if (text) this.storage?.setItem?.(this.resultKey, text);
      }
      return { called: true, text, fallback: false };
    })();
    return this.running;
  }
}
