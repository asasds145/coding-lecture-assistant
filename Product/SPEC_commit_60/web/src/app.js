import { renderCode } from "./code-renderer.js";
import { formatCodeRange, normalizeCodeRange } from "./code-range.js";
import { consoleExpansionTransition } from "./console-state.js";
import { ExplanationCoordinator } from "./explanation-coordinator.js";
import {
  activeExplanationCard,
  createExplanationRangeState,
  reduceExplanationRangeState,
} from "./explanation-range-state.js";
import {
  clearApiKey,
  loadApiKey,
  loadLlmSettings,
  OpenAICompatibleAdapter,
  saveApiKey,
  saveLlmSettings,
} from "./llm-adapter.js";
import { PromptContextStore } from "./prompt-context.js";
import { studentRouteConfig } from "./route-config.js";
import { SessionCloseCoordinator } from "./session-close.js";
import { createTransitionEntry } from "./session-timeline.js";
import {
  createStudentState,
  normalizeEvent,
  reconcileServerSequence,
  reduceStudentEvent,
  saveProfile,
  shouldAcceptEvent,
} from "./student-state.js";
import { StudentWebSocketClient } from "./websocket-client.js";
import { setupTemplateSettings } from "./template-settings.js";

const byId = (id) => document.getElementById(id);
const AI_PANEL_THEME_KEY = "codingLecture.aiPanelTheme.v1";
const route = studentRouteConfig(location.href);
const sessionId = route.sessionId;
const accessCode = route.code;
const state = createStudentState({ sessionId, storage: localStorage });
const context = new PromptContextStore(state.profile);
const credentialStores = { sessionStorageRef: sessionStorage, localStorageRef: localStorage };
let llmSettings = loadLlmSettings(localStorage);

const elements = {
  appGrid: byId("app-grid"),
  explorerResize: byId("explorer-resize"),
  aiResize: byId("ai-resize"),
  sessionLabel: byId("session-label"),
  connection: byId("connection-status"),
  clients: byId("client-count"),
  captionToggle: byId("caption-toggle"),
  captionPanel: byId("caption-panel"),
  captionFinal: byId("caption-final"),
  captionPartial: byId("caption-partial"),
  fileTree: byId("file-tree"),
  activeFile: byId("active-file-label"),
  activeLanguage: byId("active-language"),
  followToggle: byId("follow-toggle"),
  followBanner: byId("follow-banner"),
  teacherFileBanner: byId("teacher-file-banner"),
  returnFollow: byId("return-follow"),
  bannerReturn: byId("banner-return"),
  download: byId("download-file"),
  workspacePanel: byId("workspace-panel"),
  codeStage: byId("code-stage"),
  studentPane: byId("student-code-pane"),
  studentPaneLabel: byId("student-pane-label"),
  studentCode: byId("student-code"),
  teacherPaneLabel: byId("teacher-pane-label"),
  teacherCode: byId("teacher-code"),
  consolePanel: byId("console-panel"),
  consoleToggle: byId("console-toggle"),
  output: byId("output-console"),
  runStatus: byId("run-status"),
  profileBadge: byId("profile-badge"),
  aiNotice: byId("ai-notice"),
  aiPanel: byId("ai-panel"),
  aiThemeToggle: byId("ai-theme-toggle"),
  feed: byId("feed"),
  cardTemplate: byId("feed-card-template"),
  questionForm: byId("question-form"),
  questionInput: byId("question-input"),
  settingsDialog: byId("settings-dialog"),
  settingsOpen: byId("settings-open"),
  settingsSave: byId("settings-save"),
  settingsFooter: byId("settings-footer"),
  profileLevel: byId("profile-level"),
  profilePreference: byId("profile-preference"),
  llmProvider: byId("llm-provider"),
  llmEndpoint: byId("llm-endpoint"),
  llmModel: byId("llm-model"),
  llmApiKey: byId("llm-api-key"),
  rememberKey: byId("remember-key"),
  clearKey: byId("clear-key"),
  timelineOpen: byId("timeline-open"),
  timelineDialog: byId("timeline-dialog"),
  timelineClose: byId("timeline-close"),
  timelineList: byId("timeline-list"),
  closingDialog: byId("closing-dialog"),
  closingResult: byId("closing-result"),
  closingDismiss: byId("closing-dismiss"),
};

setupTemplateSettings();

const settingsTabs = [...document.querySelectorAll("[data-settings-tab]")];
const settingsPanes = [...document.querySelectorAll("[data-settings-pane]")];
function selectSettingsTab(name) {
  settingsTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.settingsTab === name));
  settingsPanes.forEach((pane) => pane.classList.toggle("active", pane.dataset.settingsPane === name));
  elements.settingsFooter.classList.toggle("hidden", name === "design");
}
settingsTabs.forEach((tab) => tab.addEventListener("click", () => selectSettingsTab(tab.dataset.settingsTab)));

elements.sessionLabel.textContent = `세션 ${sessionId}`;
elements.profileBadge.textContent = state.profile.level;

const adapter = new OpenAICompatibleAdapter({
  endpoint: llmSettings.endpoint,
  model: llmSettings.model,
  getApiKey: () => loadApiKey(credentialStores),
});
const closingCoordinator = new SessionCloseCoordinator({
  sessionId,
  storage: localStorage,
  adapter,
  context,
});

const cardMetadata = new WeakMap();
const timeline = [];
const visitedPaths = new Set();
const pendingFileRequests = new Map();
let client;
let consoleHadOutput = false;
let explanationRangeState = createExplanationRangeState();
const CARD_INTERACTIVE_SELECTOR = "button, a, input, select, textarea, summary, [contenteditable='true']";

function setAiPanelTheme(theme) {
  const selected = theme === "light" ? "light" : "dark";
  elements.aiPanel.dataset.theme = selected;
  elements.aiThemeToggle.textContent = selected === "light" ? "Dark" : "Light";
  elements.aiThemeToggle.setAttribute("aria-pressed", String(selected === "light"));
  localStorage.setItem(AI_PANEL_THEME_KEY, selected);
}

setAiPanelTheme(localStorage.getItem(AI_PANEL_THEME_KEY));

function setupPanelResize(handle, { property, min, max, direction = 1 }) {
  const setWidth = (width) => {
    const clamped = Math.min(max, Math.max(min, width));
    elements.appGrid.style.setProperty(property, `${clamped}px`);
    handle.setAttribute("aria-valuenow", String(Math.round(clamped)));
  };

  handle.setAttribute("aria-valuemin", String(min));
  handle.setAttribute("aria-valuemax", String(max));
  handle.addEventListener("pointerdown", (event) => {
    const startX = event.clientX;
    const startWidth = Number.parseFloat(getComputedStyle(elements.appGrid).getPropertyValue(property));
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing-panels");

    const move = (moveEvent) => setWidth(startWidth + ((moveEvent.clientX - startX) * direction));
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      document.body.classList.remove("resizing-panels");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });

  handle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const current = Number.parseFloat(getComputedStyle(elements.appGrid).getPropertyValue(property));
    const delta = event.key === "ArrowRight" ? 10 : -10;
    setWidth(current + (delta * direction));
  });
}

setupPanelResize(elements.explorerResize, {
  property: "--explorer-width",
  min: 220,
  max: 400,
});
setupPanelResize(elements.aiResize, {
  property: "--ai-width",
  min: 300,
  max: 480,
  direction: -1,
});

function setConsoleExpanded(expanded) {
  elements.workspacePanel.classList.toggle("console-expanded", expanded);
  elements.consolePanel.classList.toggle("collapsed", !expanded);
  elements.consoleToggle.setAttribute("aria-expanded", String(expanded));
}

function displayPath(path) {
  return String(path || "").replace(/^\d+:/, "") || "파일 없음";
}

function fileName(path) {
  return displayPath(path).split("/").pop() || "code.txt";
}

function timeLabel(timestamp = Date.now()) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
}

function scrollFeed() {
  elements.feed.scrollTop = elements.feed.scrollHeight;
}

function setAiNotice(message, kind = "info") {
  elements.aiNotice.textContent = message;
  elements.aiNotice.dataset.kind = kind;
  elements.aiNotice.classList.remove("hidden");
}

function cardUnit(card) {
  return cardMetadata.get(card)?.unit ?? null;
}

function isRangeCard(card) {
  const unit = cardUnit(card);
  return unit?.path === state.teacherPath
    && Boolean(normalizeCodeRange(unit?.range ?? unit?.changeRange));
}

function configureRangeCard(card) {
  const selectable = isRangeCard(card);
  const rangeToggle = card.querySelector(".range-toggle");
  rangeToggle.classList.toggle("hidden", !selectable);
  rangeToggle.setAttribute("aria-pressed", "false");
  if (!selectable) {
    explanationRangeState = reduceExplanationRangeState(explanationRangeState, {
      type: "invalidate",
      card,
    });
  }
}

function applyExplanationRange(unit) {
  elements.teacherCode.querySelector(".ai-explanation-bracket")?.remove();
  const lines = [...elements.teacherCode.querySelectorAll(".code-line")];
  if (!unit || unit.path !== state.teacherPath) return;
  const range = normalizeCodeRange(unit.range ?? unit.changeRange, lines.length);
  if (!range) return;
  const firstLine = lines[range.startLine - 1];
  const firstRect = firstLine.getBoundingClientRect();
  const rootRect = elements.teacherCode.getBoundingClientRect();
  const lineHeight = Number.parseFloat(getComputedStyle(elements.teacherCode).lineHeight) || firstRect.height;
  const leading = Math.max(0, lineHeight - firstRect.height);
  const bracket = document.createElement("span");
  bracket.className = "ai-explanation-bracket";
  bracket.setAttribute("aria-hidden", "true");
  bracket.dataset.explanationLabel = `${range.startLine}–${range.endLine}행`;
  bracket.style.top = `${firstRect.top - rootRect.top - leading / 2}px`;
  bracket.style.height = `${(range.endLine - range.startLine + 1) * lineHeight}px`;
  elements.teacherCode.appendChild(bracket);
}

function scrollExplanationRangeIntoView(unit) {
  const lines = [...elements.teacherCode.querySelectorAll(".code-line")];
  if (!unit || unit.path !== state.teacherPath) return;
  const range = normalizeCodeRange(unit.range ?? unit.changeRange, lines.length);
  const scroller = elements.teacherCode.closest("pre");
  if (!range || !scroller) return;

  const firstRect = lines[range.startLine - 1].getBoundingClientRect();
  const lastRect = lines[range.endLine - 1].getBoundingClientRect();
  const scrollerRect = scroller.getBoundingClientRect();
  const rangeTop = firstRect.top - scrollerRect.top + scroller.scrollTop;
  const rangeHeight = lastRect.bottom - firstRect.top;
  const targetTop = rangeTop - (scroller.clientHeight - rangeHeight) / 2;
  scroller.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
}

function refreshExplanationRange() {
  document.querySelectorAll(".explanation-card").forEach((card) => {
    configureRangeCard(card);
    card.classList.remove("range-selected");
    card.querySelector(".range-toggle")?.setAttribute("aria-pressed", "false");
  });
  const selectedCard = explanationRangeState.selected;
  const activeCard = activeExplanationCard(explanationRangeState);
  if (selectedCard && isRangeCard(selectedCard)) {
    selectedCard.classList.add("range-selected");
    selectedCard.querySelector(".range-toggle")?.setAttribute("aria-pressed", "true");
  }
  applyExplanationRange(activeCard ? cardUnit(activeCard) : null);
}

function activateRangeCard(card, scrollToRange = false) {
  explanationRangeState = reduceExplanationRangeState(explanationRangeState, {
    type: "activate",
    card,
    selectable: isRangeCard(card),
  });
  refreshExplanationRange();
  if (scrollToRange && explanationRangeState.selected === card) {
    scrollExplanationRangeIntoView(cardUnit(card));
  }
}

function isInteractiveCardDescendant(event, card) {
  return event.target !== card && Boolean(event.target.closest?.(CARD_INTERACTIVE_SELECTOR));
}

function clearSelectionForRangeLessCard(card) {
  if (isRangeCard(card)) return;
  explanationRangeState = reduceExplanationRangeState(explanationRangeState, {
    type: "activate",
    card,
    selectable: false,
  });
  refreshExplanationRange();
}

function createCard(unit, scope = "block", options = {}) {
  const card = elements.cardTemplate.content.firstElementChild.cloneNode(true);
  const scopeNames = { block: "블록 설명", function: "함수 맥락", file: "파일 · 프로젝트", question: "추가 질문" };
  card.querySelector(".scope-label").textContent = options.title || scopeNames[scope] || "설명";
  card.querySelector("time").textContent = timeLabel();
  card.querySelector(".card-path").textContent = options.pathLabel || formatCodeRange(unit || { path: state.teacherPath });
  const expandButton = card.querySelector(".expand-card");
  const rangeToggle = card.querySelector(".range-toggle");
  if (scope === "question") expandButton.classList.add("hidden");
  expandButton.addEventListener("click", () => {
    clearSelectionForRangeLessCard(card);
    void expandCard(card);
  });
  cardMetadata.set(card, { unit, scope, content: "" });
  configureRangeCard(card);
  rangeToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    activateRangeCard(card, true);
  });
  card.addEventListener("click", (event) => {
    if (isInteractiveCardDescendant(event, card)) return;
    activateRangeCard(card, true);
  });
  elements.feed.appendChild(card);
  elements.aiNotice.classList.add("hidden");
  scrollFeed();
  return card;
}

function updateCard(card, content, streaming = true) {
  if (!card) return;
  const contentElement = card.querySelector(".card-content");
  contentElement.textContent = content;
  contentElement.classList.toggle("streaming", streaming);
  contentElement.classList.remove("error");
  const metadata = cardMetadata.get(card);
  if (metadata) metadata.content = content;
  scrollFeed();
}

function failCard(card, error) {
  const message = error?.message || "AI 설명을 가져오지 못했습니다.";
  if (!card) {
    setAiNotice(message, "warning");
    return;
  }
  const contentElement = card.querySelector(".card-content");
  contentElement.textContent = `AI 연결 실패: ${message}\n코드 방송과 자막은 계속 이용할 수 있습니다.`;
  contentElement.classList.remove("streaming");
  contentElement.classList.add("error");
}

const explanationCoordinator = new ExplanationCoordinator({
  adapter,
  context,
  hasApiKey: () => Boolean(loadApiKey(credentialStores)),
  onStart: (unit, scope) => createCard(unit, scope),
  onReuse: (card, unit, scope) => {
    const metadata = cardMetadata.get(card);
    if (metadata) Object.assign(metadata, { unit, scope, content: "" });
    card.querySelector(".scope-label").textContent = "블록 설명";
    card.querySelector(".card-path").textContent = formatCodeRange(unit);
    const expandButton = card.querySelector(".expand-card");
    expandButton.textContent = "함수 맥락으로 확장";
    expandButton.disabled = false;
    configureRangeCard(card);
    refreshExplanationRange();
    updateCard(card, "", true);
  },
  onToken: (card, _token, content) => updateCard(card, content, true),
  onComplete: (card, content) => updateCard(card, content, false),
  onError: failCard,
});

async function expandCard(card) {
  const metadata = cardMetadata.get(card);
  if (!metadata || !loadApiKey(credentialStores)) {
    failCard(card, new Error("설정에서 API 키를 입력해 주세요."));
    return;
  }
  const nextScope = metadata.scope === "block" ? "function" : metadata.scope === "function" ? "file" : null;
  if (!nextScope) return;

  const button = card.querySelector(".expand-card");
  button.disabled = true;
  const previous = metadata.content;
  const heading = nextScope === "function" ? "함수 맥락" : "파일 · 프로젝트 관계";
  let expansion = "";
  try {
    await adapter.stream(context.buildMessages({ unit: metadata.unit, scope: nextScope }), {
      onToken: (token) => {
        expansion += token;
        updateCard(card, `${previous}\n\n${heading}\n${expansion}`, true);
      },
    });
    metadata.scope = nextScope;
    metadata.content = `${previous}\n\n${heading}\n${expansion}`;
    updateCard(card, metadata.content, false);
    button.textContent = nextScope === "function" ? "파일 · 프로젝트 관계로 확장" : "확장 완료";
    button.disabled = nextScope === "file";
  } catch (error) {
    failCard(card, error);
    button.disabled = false;
  }
}

function recordTransition(transition, timestamp) {
  const item = createTransitionEntry(visitedPaths, transition, timestamp || Date.now());
  if (!item) return;
  item.label = `${item.returning ? "↩" : "↪"} ${displayPath(item.to)}${item.returning ? "로 복귀" : "로 이동"}`;
  timeline.push(item);

  const marker = document.createElement("div");
  marker.className = "transition-marker";
  marker.textContent = item.label;
  elements.feed.appendChild(marker);
  renderTimeline();
  scrollFeed();
}

function renderTimeline() {
  elements.timelineList.replaceChildren();
  if (!timeline.length) {
    const item = document.createElement("li");
    item.textContent = "아직 파일 이동 기록이 없습니다.";
    elements.timelineList.appendChild(item);
    return;
  }
  timeline.forEach((entry) => {
    const item = document.createElement("li");
    item.textContent = entry.label;
    const time = document.createElement("time");
    time.textContent = timeLabel(entry.timestamp);
    item.appendChild(time);
    elements.timelineList.appendChild(item);
  });
}

function treeNode(node) {
  if (typeof node === "string") node = { name: node.split("/").pop(), path: node, type: "file" };
  const children = node?.children ?? node?.items;
  if (node?.type === "dir" || Array.isArray(children)) {
    const details = document.createElement("details");
    details.className = "tree-group";
    details.open = true;
    const summary = document.createElement("summary");
    summary.textContent = node.name || displayPath(node.path);
    const container = document.createElement("div");
    container.className = "tree-children";
    (children || []).forEach((child) => container.appendChild(treeNode(child)));
    details.append(summary, container);
    return details;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "file-button";
  button.textContent = node?.name || displayPath(node?.path);
  button.dataset.path = node?.path || "";
  button.classList.toggle("active", button.dataset.path === (state.follow ? state.teacherPath : state.viewedPath));
  button.addEventListener("click", () => openStudentFile(button.dataset.path));
  return button;
}

function renderTree() {
  elements.fileTree.replaceChildren();
  const roots = Array.isArray(state.tree) ? state.tree : state.tree?.roots ?? [];
  if (!roots.length) {
    const empty = document.createElement("p");
    empty.className = "empty-copy";
    empty.textContent = "파일 목록을 기다리는 중입니다.";
    elements.fileTree.appendChild(empty);
    return;
  }
  roots.forEach((root) => elements.fileTree.appendChild(treeNode(root)));
}

function renderCodeLayout() {
  const teacherFile = state.files[state.teacherPath] || { content: "", language: "plaintext" };
  const viewedFile = state.files[state.viewedPath] || { content: "파일을 불러오는 중입니다…", language: "plaintext" };
  const split = !state.follow && state.viewedPath && state.viewedPath !== state.teacherPath;
  elements.codeStage.classList.toggle("split", Boolean(split));
  elements.studentPane.classList.toggle("hidden", !split);
  elements.followBanner.classList.toggle("hidden", state.follow);
  elements.returnFollow.classList.toggle("hidden", state.follow);
  elements.followToggle.checked = state.follow;

  elements.teacherPaneLabel.textContent = displayPath(state.teacherPath);
  elements.teacherFileBanner.textContent = displayPath(state.teacherPath);
  renderCode(elements.teacherCode, {
    ...teacherFile,
    path: state.teacherPath,
    currentLine: state.currentLine,
    teacherSelection: state.teacherSelection,
  });
  refreshExplanationRange();

  if (split) {
    elements.studentPaneLabel.textContent = displayPath(state.viewedPath);
    renderCode(elements.studentCode, { ...viewedFile, path: state.viewedPath }, { preserveSelection: true });
  }

  const shownPath = split ? state.viewedPath : state.teacherPath;
  const shownFile = split ? viewedFile : teacherFile;
  elements.activeFile.textContent = displayPath(shownPath);
  elements.activeLanguage.textContent = shownFile.language || "{ }";
  elements.download.disabled = !shownPath || shownFile.content === undefined;
  renderTree();
}

function renderOutput() {
  const hasOutput = state.output.length > 0;
  const expansion = consoleExpansionTransition(consoleHadOutput, hasOutput);
  if (expansion !== null) setConsoleExpanded(expansion);
  consoleHadOutput = hasOutput;
  elements.output.textContent = state.output.length ? state.output.join("") : "아직 실행 출력이 없습니다.";
  elements.runStatus.textContent = state.runActive ? "실행 중" : "대기";
  elements.output.scrollTop = elements.output.scrollHeight;
}

function renderCaptions() {
  elements.captionPanel.classList.toggle("hidden", !state.captionVisible);
  if (!state.captionVisible) return;
  elements.captionFinal.textContent = state.transcriptFinals.slice(-3).map((item) => item.text).join(" ");
  elements.captionPartial.textContent = state.transcriptPartial;
}

function openStudentFile(path) {
  if (!path) return;
  if (path === state.teacherPath) {
    returnToFollow();
    return;
  }
  state.follow = false;
  state.viewedPath = path;
  const requestId = client.requestFile(path);
  if (requestId) pendingFileRequests.set(requestId, path);
  else state.files[path] = { content: "연결이 복구되면 파일을 다시 선택해 주세요.", language: "plaintext" };
  renderCodeLayout();
}

function returnToFollow() {
  state.follow = true;
  state.viewedPath = state.teacherPath;
  renderCodeLayout();
}

function downloadShownFile() {
  const path = !state.follow && state.viewedPath !== state.teacherPath ? state.viewedPath : state.teacherPath;
  const file = state.files[path];
  if (!file) return;
  const url = URL.createObjectURL(new Blob([file.content], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName(path);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function handleSessionEnded() {
  if (!elements.closingDialog.open) elements.closingDialog.showModal();
  elements.closingResult.textContent = "요약과 수준 점검을 만드는 중입니다…";
  let streamed = "";
  const result = await closingCoordinator.handle({
    onToken: (token) => {
      streamed += token;
      elements.closingResult.textContent = streamed;
    },
  });
  elements.closingResult.textContent = result.text;
  client.close();
}

function handleEvent(raw) {
  const event = normalizeEvent(raw);
  if (!event?.type) return;
  if (event.sessionId && event.sessionId !== sessionId) return;
  reconcileServerSequence(state, event, localStorage);
  if (!shouldAcceptEvent(state, event, localStorage)) return;
  const outcome = reduceStudentEvent(state, event);

  switch (event.type) {
    case "tree":
    case "workspace.tree":
      context.recordTree(state.tree);
      renderTree();
      break;
    case "active":
    case "file.active":
    case "file.snapshot":
    case "code.snapshot":
    case "code.patch":
      if (event.requestId) pendingFileRequests.delete(String(event.requestId));
      if (outcome.changed === "active") {
        const active = state.files[state.teacherPath] || {};
        context.recordActive({
          path: state.teacherPath,
          content: active.content,
          version: active.version,
          changeRange: event.changeRange ?? event.range,
        });
        recordTransition(outcome.transition, event.timestamp);
      }
      renderCodeLayout();
      break;
    case "file.unavailable": {
      const requestedPath = pendingFileRequests.get(String(event.requestId));
      if (requestedPath) {
        pendingFileRequests.delete(String(event.requestId));
        state.files[requestedPath] = { content: event.message || "이 파일을 불러올 수 없습니다.", language: "plaintext" };
        renderCodeLayout();
      }
      break;
    }
    case "file.deleted":
      if (state.viewedPath === (event.path ?? event.filePath)) returnToFollow();
      renderTree();
      break;
    case "clients":
    case "client.count":
      elements.clients.textContent = String(state.clients);
      break;
    case "runStart":
    case "run.start":
    case "output":
    case "run.output":
    case "runEnd":
    case "run.end":
      context.recordOutput(state.output.join(""));
      renderOutput();
      break;
    case "transcript.partial":
      renderCaptions();
      break;
    case "transcript.final":
      context.recordFinalTranscript(state.transcriptFinals.at(-1));
      renderCaptions();
      break;
    case "code.unit.completed":
      context.recordActive({
        path: event.path,
        content: event.content,
        changeRange: event.range ?? event.changeRange,
        version: event.codeVersionId ?? event.sourceSequence,
      });
      explanationCoordinator.handleEvent(event);
      break;
    case "session.ended":
      void handleSessionEnded();
      break;
    default:
      // Unknown events remain recorded in state so future event types do not break the viewer.
      break;
  }
}

function updateConnectionStatus(status, detail) {
  const labels = {
    connecting: "연결 중",
    open: "실시간 연결됨",
    closed: "연결 끊김",
    reconnecting: "재연결 중",
    error: "연결 오류",
    failed: "연결 실패",
    "invalid-message": "잘못된 이벤트",
  };
  elements.connection.textContent = labels[status] || status;
  elements.connection.dataset.state = status === "invalid-message" || status === "failed" ? "error" : status;
  if (detail instanceof Error) elements.connection.title = detail.message;
}

function populateSettings() {
  llmSettings = loadLlmSettings(localStorage);
  elements.profileLevel.value = state.profile.level;
  elements.profilePreference.value = state.profile.preference;
  elements.llmProvider.value = llmSettings.provider;
  elements.llmEndpoint.value = llmSettings.endpoint;
  elements.llmModel.value = llmSettings.model;
  elements.rememberKey.checked = llmSettings.rememberKey;
  elements.llmApiKey.value = loadApiKey(credentialStores);
}

function saveSettings(event) {
  event.preventDefault();
  state.profile = saveProfile(localStorage, {
    level: elements.profileLevel.value,
    preference: elements.profilePreference.value,
  });
  context.setProfile(state.profile);
  elements.profileBadge.textContent = state.profile.level;
  llmSettings = saveLlmSettings(localStorage, {
    provider: elements.llmProvider.value,
    endpoint: elements.llmEndpoint.value,
    model: elements.llmModel.value,
    rememberKey: elements.rememberKey.checked,
  });
  saveApiKey(credentialStores, elements.llmApiKey.value, llmSettings.rememberKey);
  adapter.configure(llmSettings);
  elements.settingsDialog.close();
  setAiNotice(loadApiKey(credentialStores)
    ? "설정이 저장되었습니다. 다음 code.unit.completed 이벤트부터 개인화 설명을 생성합니다."
    : "API 키 없이도 코드 방송과 자막을 계속 볼 수 있습니다.");
}

async function askQuestion(event) {
  event.preventDefault();
  const question = elements.questionInput.value.trim();
  if (!question) return;
  if (!loadApiKey(credentialStores)) {
    setAiNotice("추가 질문을 보내려면 설정에서 API 키를 입력해 주세요.", "warning");
    return;
  }
  elements.questionInput.value = "";
  const unit = { path: state.teacherPath, range: null };
  const card = createCard(unit, "question", { pathLabel: `Q. ${question}` });
  let answer = "";
  try {
    await adapter.stream(context.buildMessages({ unit, scope: "file", question }), {
      onToken: (token) => {
        answer += token;
        updateCard(card, answer, true);
      },
    });
    updateCard(card, answer, false);
    context.recordCard({ path: state.teacherPath, scope: "question", content: answer });
  } catch (error) {
    failCard(card, error);
  }
}

elements.captionToggle.addEventListener("change", () => {
  state.captionVisible = elements.captionToggle.checked;
  renderCaptions();
});
elements.followToggle.addEventListener("change", () => {
  if (elements.followToggle.checked) returnToFollow();
  else {
    state.follow = false;
    state.viewedPath ||= state.teacherPath;
    renderCodeLayout();
  }
});
elements.returnFollow.addEventListener("click", returnToFollow);
elements.bannerReturn.addEventListener("click", returnToFollow);
elements.download.addEventListener("click", downloadShownFile);
elements.consoleToggle.addEventListener("click", () => {
  setConsoleExpanded(elements.consolePanel.classList.contains("collapsed"));
});
elements.settingsOpen.addEventListener("click", () => {
  populateSettings();
  selectSettingsTab("design");
  elements.settingsDialog.showModal();
});
elements.aiThemeToggle.addEventListener("click", () => {
  setAiPanelTheme(elements.aiPanel.dataset.theme === "light" ? "dark" : "light");
});
elements.settingsSave.addEventListener("click", saveSettings);
elements.clearKey.addEventListener("click", () => {
  clearApiKey(credentialStores);
  elements.llmApiKey.value = "";
  setAiNotice("이 브라우저에서 API 키를 지웠습니다.");
});
elements.timelineOpen.addEventListener("click", () => {
  renderTimeline();
  elements.timelineDialog.showModal();
});
elements.timelineClose.addEventListener("click", () => elements.timelineDialog.close());
elements.closingDismiss.addEventListener("click", () => elements.closingDialog.close());
elements.questionForm.addEventListener("submit", askQuestion);
document.addEventListener("click", (event) => {
  if (event.target.closest?.(".explanation-card")) return;
  explanationRangeState = reduceExplanationRangeState(explanationRangeState, { type: "clear" });
  refreshExplanationRange();
});

client = new StudentWebSocketClient({
  baseUrl: location.origin,
  sessionId,
  code: accessCode,
  getAfterSequence: () => state.lastSequence,
  onEvent: handleEvent,
  onStatus: updateConnectionStatus,
});

renderTree();
renderCodeLayout();
renderOutput();
renderCaptions();
renderTimeline();
client.connect();
window.addEventListener("beforeunload", () => client.close());
