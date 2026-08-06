export function clampSelectionOffsets(saved, textLength) {
  if (!saved || !Number.isFinite(textLength)) return null;
  const limit = Math.max(0, Math.trunc(textLength));
  const rawStart = Number(saved.start);
  const rawEnd = Number(saved.end);
  if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) return null;
  const start = Math.min(limit, Math.max(0, Math.trunc(Math.min(rawStart, rawEnd))));
  const end = Math.min(limit, Math.max(start, Math.trunc(Math.max(rawStart, rawEnd))));
  return { start, end };
}

function containsNode(root, node) {
  return Boolean(root && node && (root === node || root.contains(node)));
}

export function selectionToOffsets(root, selection = globalThis.getSelection?.()) {
  if (!root || !selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!containsNode(root, range.startContainer) || !containsNode(root, range.endContainer)) {
    return null;
  }

  const beforeStart = range.cloneRange();
  beforeStart.selectNodeContents(root);
  beforeStart.setEnd(range.startContainer, range.startOffset);

  const beforeEnd = range.cloneRange();
  beforeEnd.selectNodeContents(root);
  beforeEnd.setEnd(range.endContainer, range.endOffset);

  return clampSelectionOffsets(
    { start: beforeStart.toString().length, end: beforeEnd.toString().length },
    root.textContent.length,
  );
}

function pointAtOffset(root, requestedOffset) {
  const documentRef = root.ownerDocument;
  const walker = documentRef.createTreeWalker(root, globalThis.NodeFilter?.SHOW_TEXT ?? 4);
  let remaining = requestedOffset;
  let node = walker.nextNode();
  let last = null;

  while (node) {
    last = node;
    const length = node.nodeValue?.length ?? 0;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
    node = walker.nextNode();
  }

  if (last) return { node: last, offset: last.nodeValue?.length ?? 0 };
  return { node: root, offset: 0 };
}

export function restoreSelectionFromOffsets(
  root,
  saved,
  selection = globalThis.getSelection?.(),
) {
  if (!root || !selection) return false;
  const clamped = clampSelectionOffsets(saved, root.textContent.length);
  if (!clamped) return false;

  const start = pointAtOffset(root, clamped.start);
  const end = pointAtOffset(root, clamped.end);
  const range = root.ownerDocument.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}
