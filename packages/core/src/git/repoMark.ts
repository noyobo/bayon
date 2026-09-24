export const GRAPH_LANE_COUNT = 36;

export function repoMark(name: string): { letters: string; color: number } {
  const parts = name.trim().split(/[-_]+/).filter(Boolean);
  let letters = '?';
  if (parts.length === 1) {
    const chars = [...parts[0]].slice(0, 2).map((c) => c.toUpperCase());
    if (chars.length > 0) letters = chars.join('');
  } else if (parts.length >= 2) {
    const a = [...parts[0]][0];
    const b = [...parts[1]][0];
    if (a && b) letters = (a + b).toUpperCase();
  }
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  hash ^= hash >>> 16;
  return { letters, color: Math.abs(hash) % GRAPH_LANE_COUNT };
}

/** Window-canvas wash. Islands sit on top; the color shows in the gaps. */
export function repoGlow(name: string): string {
  const { color } = repoMark(name);
  return `radial-gradient(ellipse 120% 90% at 50% 0%, hsl(var(--graph-${color}) / 0.36), transparent 80%)`;
}
