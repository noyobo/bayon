import { saveWindowLayout } from '@/core/ipc';
import { whenIdle } from '@/shared/idle';

export const BOOT_LAYOUT_KEY = 'angkorgit-boot-layout';

const STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-standard-cols-v1';
const PREVIEW_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v1';
const PREVIEW_LEFT_KEY = 'react-resizable-panels:angkorgit-preview-left-v1';
const DESKTOP_COLS_KEY = 'react-resizable-panels:angkorgit-desktop-cols-v1';
const DESKTOP_HISTORY_RIGHT_KEY = 'react-resizable-panels:angkorgit-desktop-history-right-v1';
const MAIN_KEY = 'react-resizable-panels:angkorgit-preview-v3';

export type BootLayoutMode = 'standard' | 'preview' | 'desktop';

export type BootLayoutStamp = {
  mode: BootLayoutMode;
  standard?: { graph: number; inspector: number; diff: number };
  preview?: { left: number; diff: number; inspector: number; graph: number };
  /** Shared left|right shell; cold start always paints Changes two plates. */
  desktop?: {
    left: number;
    right: number;
    historyInspector: number;
    historyDiff: number;
  };
  terminal?: { open: boolean; main: number; terminal: number };
};

type PanelMap = Record<string, number>;

function readPanelMap(key: string): PanelMap | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PanelMap;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function pick(
  map: PanelMap | null,
  ids: string[],
  fallback: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) {
    const value = map?.[id];
    out[id] = typeof value === 'number' && Number.isFinite(value) ? value : fallback[id];
  }
  return out;
}

/** Build a boot stamp from the live panel localStorage + UI mode. */
export function collectBootLayout(mode: BootLayoutMode, terminalOpen: boolean): BootLayoutStamp {
  const standard = pick(readPanelMap(STANDARD_COLS_KEY), ['graph', 'inspector', 'diff'], {
    graph: 28,
    inspector: 24,
    diff: 48,
  }) as BootLayoutStamp['standard'];
  const previewCols = pick(readPanelMap(PREVIEW_COLS_KEY), ['left', 'diff'], {
    left: 20,
    diff: 80,
  });
  const previewLeft = pick(readPanelMap(PREVIEW_LEFT_KEY), ['inspector', 'graph'], {
    inspector: 70,
    graph: 30,
  });
  const desktopCols = pick(readPanelMap(DESKTOP_COLS_KEY), ['left', 'right'], {
    left: 32,
    right: 68,
  });
  const desktopHistoryRight = pick(readPanelMap(DESKTOP_HISTORY_RIGHT_KEY), ['inspector', 'diff'], {
    inspector: 32,
    diff: 68,
  });
  const main = pick(readPanelMap(MAIN_KEY), ['main', 'terminal'], { main: 70, terminal: 30 });
  return {
    mode,
    standard,
    preview: {
      left: previewCols.left,
      diff: previewCols.diff,
      inspector: previewLeft.inspector,
      graph: previewLeft.graph,
    },
    desktop: {
      left: desktopCols.left,
      right: desktopCols.right,
      historyInspector: desktopHistoryRight.inspector,
      historyDiff: desktopHistoryRight.diff,
    },
    terminal: terminalOpen
      ? { open: true, main: main.main, terminal: main.terminal }
      : { open: false, main: 100, terminal: 0 },
  };
}

export function rememberBootLayout(stamp: BootLayoutStamp): void {
  try {
    localStorage.setItem(BOOT_LAYOUT_KEY, JSON.stringify(stamp));
  } catch {
    // private mode / quota
  }
  void saveWindowLayout(stamp);
}

/** Idle write of the current workspace geometry for the next cold start. */
export function scheduleBootLayout(mode: BootLayoutMode, terminalOpen: boolean): void {
  whenIdle(() => rememberBootLayout(collectBootLayout(mode, terminalOpen)));
}

/** Synchronous flush (hide / pagehide). */
export function flushBootLayout(mode: BootLayoutMode, terminalOpen: boolean): void {
  rememberBootLayout(collectBootLayout(mode, terminalOpen));
}

export function readBootLayout(): BootLayoutStamp | null {
  try {
    const raw = localStorage.getItem(BOOT_LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BootLayoutStamp;
    if (parsed?.mode !== 'standard' && parsed?.mode !== 'preview' && parsed?.mode !== 'desktop') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
