// Shared with the website, so it must not import anything from the phone app.
function versionParts(value: string) {
  return value.replace(/^v/i, '').split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
}

export function isVersionNewer(candidate: string, current: string) {
  const next = versionParts(candidate);
  const installed = versionParts(current);
  for (let index = 0; index < Math.max(next.length, installed.length); index += 1) {
    const delta = (next[index] ?? 0) - (installed[index] ?? 0);
    if (delta !== 0) return delta > 0;
  }
  return false;
}
