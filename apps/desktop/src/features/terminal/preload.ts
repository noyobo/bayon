/** Shared import for `React.lazy` and idle/hover prefetch (#109). */
export function loadTerminalPanel() {
  return import('./TerminalPanel').then((m) => ({ default: m.TerminalPanel }));
}
