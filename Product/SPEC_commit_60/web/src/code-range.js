function displayPath(path) {
  return String(path || "").replace(/^\d+:/, "") || "파일 없음";
}

export function normalizeCodeRange(range, lineCount = Number.POSITIVE_INFINITY) {
  if (!range) return null;
  const startLine = Number(range.startLine ?? range.start?.line);
  const endLine = Number(range.endLine ?? range.end?.line);
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine) return null;
  const safeEnd = Math.min(endLine, Math.max(1, Number(lineCount) || 1));
  if (startLine > safeEnd) return null;
  return { startLine, endLine: safeEnd };
}

export function formatCodeRange(unit, lineCount) {
  const range = normalizeCodeRange(unit?.range ?? unit?.changeRange, lineCount);
  if (!range) return displayPath(unit?.path);
  return `${displayPath(unit?.path)} · ${range.startLine}–${range.endLine}행`;
}
