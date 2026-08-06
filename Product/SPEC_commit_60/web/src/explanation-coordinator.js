export function codeUnitKey(unit = {}) {
  if (unit.unitId !== undefined && unit.unitId !== null) return String(unit.unitId);
  return [unit.path || "", unit.unitKind || "", JSON.stringify(unit.range ?? unit.changeRange ?? null)].join("|");
}

export class ExplanationCoordinator {
  constructor({ adapter, context, hasApiKey, onStart, onReuse, onToken, onComplete, onError }) {
    this.adapter = adapter;
    this.context = context;
    this.hasApiKey = hasApiKey;
    this.onStart = onStart ?? (() => null);
    this.onReuse = onReuse ?? (() => {});
    this.onToken = onToken ?? (() => {});
    this.onComplete = onComplete ?? (() => {});
    this.onError = onError ?? (() => {});
    this.queue = Promise.resolve();
    this.cardsByUnit = new Map();
  }

  handleEvent(event) {
    if (event?.type !== "code.unit.completed") return false;
    if (!this.hasApiKey()) {
      this.onError(null, new Error("API 키를 설정하면 개인화 설명이 시작됩니다."));
      return false;
    }
    this.queue = this.queue.then(() => this.explain(event, "block"));
    return true;
  }

  async explain(unit, scope = "block") {
    const key = codeUnitKey(unit);
    let card = this.cardsByUnit.get(key);
    if (card) this.onReuse(card, unit, scope);
    else {
      card = this.onStart(unit, scope);
      this.cardsByUnit.set(key, card);
    }
    let content = "";
    try {
      content = await this.adapter.stream(this.context.buildMessages({ unit, scope }), {
        onToken: (token) => {
          content += token;
          this.onToken(card, token, content);
        },
      });
      this.context.recordCard({ unitKey: key, path: unit.path, scope, content });
      this.onComplete(card, content, scope);
      return content;
    } catch (error) {
      this.onError(card, error);
      return "";
    }
  }
}
