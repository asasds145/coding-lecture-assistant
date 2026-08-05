export function createTransitionEntry(visitedPaths, transition, timestamp = Date.now()) {
  if (!transition?.to) return null;
  if (transition.from) visitedPaths.add(transition.from);
  const returning = visitedPaths.has(transition.to);
  visitedPaths.add(transition.to);
  return {
    from: transition.from,
    to: transition.to,
    timestamp,
    returning,
  };
}
