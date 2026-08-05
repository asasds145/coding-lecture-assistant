function compact(value, maxLength = 200) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length <= maxLength ? text : `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

export function flattenTreePaths(tree, parent = "") {
  if (!tree) return [];
  if (typeof tree === "string") return [tree];
  if (Array.isArray(tree)) return tree.flatMap((item) => flattenTreePaths(item, parent));
  if (typeof tree !== "object") return [];

  const name = tree.path ?? tree.name ?? tree.label ?? "";
  const path = tree.path || (name ? [parent, name].filter(Boolean).join("/") : parent);
  const children = tree.children ?? tree.items ?? tree.files;
  if (children) return [path, ...flattenTreePaths(children, path)].filter(Boolean);
  return path ? [path] : Object.values(tree).flatMap((item) => flattenTreePaths(item, parent));
}

export class PromptContextStore {
  constructor(profile = { level: "초급", preference: "예제 중심" }) {
    this.profile = { ...profile };
    this.treeSummary = "";
    this.active = { path: "", content: "", changeRange: null, version: null };
    this.recentOutput = "";
    this.finalTranscripts = [];
    this.cards = [];
    this.rollingSummary = "";
  }

  setProfile(profile) {
    this.profile = { ...this.profile, ...profile };
  }

  recordTree(tree) {
    const paths = flattenTreePaths(tree);
    this.treeSummary = compact(paths.slice(0, 80).join(", "), 600);
  }

  recordActive({ path, content, changeRange, range, version }) {
    this.active = {
      path: path ?? this.active.path,
      content: String(content ?? this.active.content ?? ""),
      changeRange: changeRange ?? range ?? null,
      version: version ?? this.active.version,
    };
  }

  recordOutput(value) {
    this.recentOutput = String(value ?? "").slice(-4000);
  }

  recordFinalTranscript(value) {
    const text = typeof value === "string" ? value : value?.text ?? value?.transcript ?? "";
    if (text) this.finalTranscripts.push(compact(text, 600));
    this.finalTranscripts = this.finalTranscripts.slice(-8);
  }

  recordCard(card) {
    const normalized = {
      unitKey: card?.unitKey ?? null,
      path: card?.path ?? this.active.path,
      scope: card?.scope ?? "block",
      content: compact(card?.content ?? "", 1600),
    };
    const existingIndex = normalized.unitKey
      ? this.cards.findIndex((item) => item.unitKey === normalized.unitKey)
      : -1;
    if (existingIndex >= 0) this.cards[existingIndex] = normalized;
    else this.cards.push(normalized);
    if (this.cards.length % 5 === 0) {
      this.rollingSummary = compact(
        this.cards.slice(-5).map((item) => `${item.path}: ${item.content}`).join(" / "),
        200,
      );
    }
  }

  snapshot(extra = {}) {
    return {
      profile: { ...this.profile },
      treeSummary: this.treeSummary,
      rollingSummary: this.rollingSummary,
      recentExplanations: this.cards.slice(-3),
      active: { ...this.active },
      recentOutput: this.recentOutput,
      finalTranscripts: this.finalTranscripts.slice(-5),
      ...extra,
    };
  }

  buildMessages({ unit = {}, scope = "block", question = "" } = {}) {
    const context = this.snapshot({ unit });
    if (typeof unit.content === "string") {
      context.active = {
        ...context.active,
        path: unit.path ?? context.active.path,
        content: unit.content,
        changeRange: unit.range ?? unit.changeRange ?? context.active.changeRange,
        version: unit.codeVersionId ?? unit.sourceSequence ?? context.active.version,
      };
    }
    const scopeInstruction = {
      block: "완성된 문장 또는 작은 블록의 목적과 핵심 동작을 1~2문장으로 설명하세요.",
      function: "이 블록이 속한 함수 또는 클래스 전체에서 맡는 역할로 설명 범위를 넓히세요.",
      file: "이 파일과 프로젝트의 다른 파일 사이 관계까지 설명 범위를 넓히세요.",
    }[scope] ?? "요청된 범위로 설명하세요.";

    const profile = `수준=${context.profile.level}; 선호=${context.profile.preference}`;
    const userSections = [
      `[학생 프로필]\n${profile}`,
      `[프로젝트 지도]\n${context.treeSummary || "아직 없음"}`,
      `[롤링 요약 약 200자]\n${context.rollingSummary || "아직 없음"}`,
      `[최근 설명 2~3개]\n${context.recentExplanations.map((item) => item.content).join("\n") || "아직 없음"}`,
      `[활성 파일 전문]\n경로: ${context.active.path}\n버전: ${context.active.version ?? "미상"}\n${context.active.content}`,
      `[변경/설명 범위]\n${JSON.stringify(unit.range ?? unit.changeRange ?? context.active.changeRange ?? null)}`,
      `[최근 실행 출력/트레이스백]\n${context.recentOutput || "없음"}`,
      `[확정 발화]\n${context.finalTranscripts.join("\n") || "없음"}`,
      `[설명 지시]\n${scopeInstruction}`,
    ];
    if (question) userSections.push(`[학생 추가 질문]\n${question}`);

    return [
      {
        role: "system",
        content: "당신은 실시간 코딩 강의의 보조 교사입니다. 학생 수준과 선호에 맞춘 한국어 설명만 간결하게 제공합니다. 코드에 없는 사실을 지어내지 마세요.",
      },
      { role: "user", content: userSections.join("\n\n") },
    ];
  }

  buildClosingMessages() {
    const context = this.snapshot();
    return [
      {
        role: "system",
        content: "코딩 수업 세션을 마무리합니다. 응답은 반드시 '오늘 배운 내용'과 '수준 적합성 및 따라오기 점검' 두 한국어 섹션으로 작성하세요. 제공된 근거 밖의 학습 성취를 단정하지 마세요.",
      },
      {
        role: "user",
        content: `학생 프로필: ${JSON.stringify(context.profile)}\n프로젝트: ${context.treeSummary}\n롤링 요약: ${context.rollingSummary}\n최근 설명: ${context.recentExplanations.map((item) => item.content).join("\n")}\n확정 발화: ${context.finalTranscripts.join("\n")}\n최근 실행 출력: ${context.recentOutput}`,
      },
    ];
  }

  localClosingFallback() {
    const learned = this.cards.length
      ? this.cards.slice(-5).map((card) => `- ${card.content}`).join("\n")
      : "- 생성된 AI 설명이 없습니다.";
    return `오늘 배운 내용\n${learned}\n\n수준 적합성 및 따라오기 점검\n- ${this.profile.level} 수준 / ${this.profile.preference} 선호 프로필입니다.\n- API 키 또는 네트워크 문제로 자동 검증을 실행하지 못했습니다.`;
  }
}
