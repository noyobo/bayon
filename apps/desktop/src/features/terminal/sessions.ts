import type { FitAddon } from '@xterm/addon-fit';
import type { ITheme, Terminal } from '@xterm/xterm';
import { ipc } from '@/core/ipc';

export interface TerminalSession {
  terminal: Terminal;
  fit: FitAddon;
  container: HTMLDivElement;
  termId: number | null;
  unlisteners: Array<() => void>;
  killed: boolean;
  exited: boolean;
  /** False until first PTY bytes (or demo / spawn error). */
  ready: boolean;
}

export interface TerminalTab {
  id: string;
  session: TerminalSession;
  title: string;
}

let nextTabId = 1;

export function createTabId(): string {
  return `tab-${nextTabId++}`;
}

export const repoSessions = new Map<string, Map<string, TerminalTab>>();

export function getRepoTabs(repoPath: string): TerminalTab[] {
  const tabs = repoSessions.get(repoPath);
  return tabs ? Array.from(tabs.values()) : [];
}

export function getTab(repoPath: string, tabId: string): TerminalTab | undefined {
  return repoSessions.get(repoPath)?.get(tabId);
}

/** True until `terminal.open()` has run. Detaching the container does not reset this. */
export function needsTerminalOpen(session: TerminalSession): boolean {
  return session.terminal.element == null;
}

export function addTab(repoPath: string, tab: TerminalTab): void {
  let tabs = repoSessions.get(repoPath);
  if (!tabs) {
    tabs = new Map();
    repoSessions.set(repoPath, tabs);
  }
  tabs.set(tab.id, tab);
}

export function removeTab(repoPath: string, tabId: string): void {
  const tabs = repoSessions.get(repoPath);
  if (!tabs) return;
  const tab = tabs.get(tabId);
  if (!tab) return;

  tabs.delete(tabId);
  if (tabs.size === 0) {
    repoSessions.delete(repoPath);
  }

  const { session } = tab;
  session.killed = true;
  session.unlisteners.forEach((fn) => fn());
  if (session.termId !== null) void ipc.termKill(session.termId);
  session.terminal.dispose();
  session.container.remove();
}

export function killTerminalSession(repoPath: string): void {
  const tabs = repoSessions.get(repoPath);
  if (!tabs) return;

  for (const tabId of Array.from(tabs.keys())) {
    removeTab(repoPath, tabId);
  }
  repoSessions.delete(repoPath);
}

/** The xterm whose helper textarea is focused, if any. */
export function focusedTerminal(): Terminal | null {
  const active = document.activeElement;
  if (!(active instanceof Element) || !active.closest('.xterm')) return null;
  for (const tabs of repoSessions.values()) {
    for (const tab of tabs.values()) {
      const root = tab.session.terminal.element;
      if (root && (root === active || root.contains(active))) return tab.session.terminal;
    }
  }
  return null;
}

/** Re-paint every live tab after the app theme or accent changes. */
export function applyThemeToAllSessions(theme: ITheme): void {
  for (const tabs of repoSessions.values()) {
    for (const tab of tabs.values()) {
      const term = tab.session.terminal;
      term.options.theme = theme;
      term.refresh(0, Math.max(0, term.rows - 1));
    }
  }
}
