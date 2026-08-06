export function consoleExpansionTransition(hadOutput, hasOutput) {
  if (hasOutput && !hadOutput) return true;
  if (!hasOutput && hadOutput) return false;
  return null;
}
