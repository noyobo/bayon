import { saveWindowLayout } from '@/core/ipc';
import { whenIdle } from '@/shared/idle';

export const BOOT_LAYOUT_KEY = 'bayon-boot-layout';
export const LEGACY_BOOT_LAYOUT_KEY = 'angkorgit-boot-layout';

const PREVIEW_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v2';
const PREVIEW_HISTORY_RIGHT_KEY = 'react-resizable-panels:angkorgit-preview-history-right-v1';
const MAIN_KEY = 'react-resizable-panels:angkorgit-preview-v3';

export type BootLayoutStamp = {
  mode: 'preview';
  /** Shared left|right shell; cold start always paints Changes two plates. */
  preview?: {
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

/** Build a boot stamp from the live panel localStorage. */
export function collectBootLayout(terminalOpen: boolean): BootLayoutStamp {
  const previewCols = pick(readPanelMap(PREVIEW_COLS_KEY), ['left', 'right'], {
    left: 32,
    right: 68,
  });
  const previewHistoryRight = pick(readPanelMap(PREVIEW_HISTORY_RIGHT_KEY), ['inspector', 'diff'], {
    inspector: 32,
    diff: 68,
  });
  const main = pick(readPanelMap(MAIN_KEY), ['main', 'terminal'], { main: 70, terminal: 30 });
  return {
    mode: 'preview',
    preview: {
      left: previewCols.left,
      right: previewCols.right,
      historyInspector: previewHistoryRight.inspector,
      historyDiff: previewHistoryRight.diff,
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
export function scheduleBootLayout(terminalOpen: boolean): void {
  whenIdle(() => rememberBootLayout(collectBootLayout(terminalOpen)));
}

/** Synchronous flush (hide / pagehide). */
export function flushBootLayout(terminalOpen: boolean): void {
  rememberBootLayout(collectBootLayout(terminalOpen));
}

export function readBootLayout(): BootLayoutStamp | null {
  try {
    let raw = localStorage.getItem(BOOT_LAYOUT_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_BOOT_LAYOUT_KEY);
      if (raw) {
        try {
          localStorage.setItem(BOOT_LAYOUT_KEY, raw);
        } catch {
          /* ignore */
        }
      }
    }
    if (!raw) return null;
    // Older stamps used mode 'standard'. Geometry we still want is `preview`.
    const parsed = JSON.parse(raw) as Omit<BootLayoutStamp, 'mode'> & { mode?: string };
    if (parsed?.mode !== 'standard' && parsed?.mode !== 'preview') return null;
    return { ...parsed, mode: 'preview' };
  } catch {
    return null;
  }
}
