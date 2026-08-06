import { restoreSelectionFromOffsets, selectionToOffsets } from "./selection-offsets.js";

const LANGUAGE_BY_EXTENSION = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  jsx: "javascript",
  html: "xml",
  css: "css",
  json: "json",
  md: "markdown",
  sh: "bash",
  yml: "yaml",
  yaml: "yaml",
  java: "java",
  c: "c",
  cpp: "cpp",
  h: "c",
  rs: "rust",
  go: "go",
};

export function languageFor(path, provided = "") {
  const normalized = String(provided || "").toLowerCase();
  if (normalized && normalized !== "plaintext" && normalized !== "text") return normalized;
  const extension = String(path || "").split(".").pop()?.toLowerCase();
  return LANGUAGE_BY_EXTENSION[extension] || "plaintext";
}

export function offsetFromPosition(content, line, character) {
  const lines = String(content).split("\n");
  const safeLine = Math.min(lines.length - 1, Math.max(0, Number(line) || 0));
  let offset = 0;
  for (let index = 0; index < safeLine; index += 1) offset += lines[index].length + 1;
  return offset + Math.min(lines[safeLine]?.length ?? 0, Math.max(0, Number(character) || 0));
}

export function normalizeTeacherSelection(selection, content) {
  if (!selection) return null;
  if (Number.isFinite(Number(selection.start)) && Number.isFinite(Number(selection.end))) {
    const start = Math.max(0, Math.min(content.length, Number(selection.start)));
    const end = Math.max(start, Math.min(content.length, Number(selection.end)));
    return end > start ? { start, end } : null;
  }
  const startLine = selection.startLine ?? selection.start?.line;
  const startChar = selection.startChar ?? selection.start?.character;
  const endLine = selection.endLine ?? selection.end?.line;
  const endChar = selection.endChar ?? selection.end?.character;
  if ([startLine, startChar, endLine, endChar].some((value) => value === undefined)) return null;
  const start = offsetFromPosition(content, startLine, startChar);
  const end = offsetFromPosition(content, endLine, endChar);
  return end > start ? { start, end } : null;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function highlightLine(line, language, highlighter) {
  try {
    if (highlighter?.getLanguage?.(language)) {
      return highlighter.highlight(line, { language, ignoreIllegals: true }).value;
    }
  } catch {
    // A malformed line should never break the live broadcast view.
  }
  return escapeHtml(line);
}

function markTextRange(element, start, end) {
  if (end <= start) return;
  const documentRef = element.ownerDocument;
  const walker = documentRef.createTreeWalker(element, globalThis.NodeFilter?.SHOW_TEXT ?? 4);
  const nodes = [];
  let cursor = 0;
  let node = walker.nextNode();
  while (node) {
    const length = node.nodeValue?.length ?? 0;
    nodes.push({ node, start: cursor, end: cursor + length });
    cursor += length;
    node = walker.nextNode();
  }

  for (const item of nodes) {
    const localStart = Math.max(0, start - item.start);
    const localEnd = Math.min(item.end - item.start, end - item.start);
    if (localEnd <= localStart) continue;
    const range = documentRef.createRange();
    range.setStart(item.node, localStart);
    range.setEnd(item.node, localEnd);
    const mark = documentRef.createElement("mark");
    mark.className = "teacher-selection";
    range.surroundContents(mark);
  }
}

export function renderCode(
  root,
  { content = "", path = "", language = "", currentLine = null, teacherSelection = null } = {},
  { highlighter = globalThis.hljs, preserveSelection = true } = {},
) {
  const normalizedContent = String(content).replace(/\r\n?/g, "\n");
  const savedSelection = preserveSelection ? selectionToOffsets(root) : null;
  const selected = normalizeTeacherSelection(teacherSelection, normalizedContent);
  const selectedLanguage = languageFor(path, language);
  const lines = normalizedContent.split("\n");
  root.innerHTML = lines.map((line, index) => {
    const active = Number(currentLine) === index ? " current" : "";
    const highlighted = highlightLine(line, selectedLanguage, highlighter);
    return `<span class="code-line${active}" data-line="${index + 1}"><span class="line-code">${highlighted}</span></span>${index < lines.length - 1 ? "\n" : ""}`;
  }).join("");

  if (selected) {
    let lineOffset = 0;
    root.querySelectorAll(".line-code").forEach((lineElement, index) => {
      const lineLength = lines[index].length;
      const start = Math.max(0, selected.start - lineOffset);
      const end = Math.min(lineLength, selected.end - lineOffset);
      if (end > start) markTextRange(lineElement, start, end);
      lineOffset += lineLength + 1;
    });
  }
  if (savedSelection) restoreSelectionFromOffsets(root, savedSelection);
  root.dataset.path = path;
  root.dataset.language = selectedLanguage;
}
