/**
 * Left and right between the named columns. Not screen geometry.
 * See docs/notes/column-arrows.md.
 */
export type ColumnId = 'graph' | 'files' | 'dock';

export function columnNeighbor(
  surface: 'changes' | 'history',
  from: ColumnId,
  side: 'left' | 'right',
  opts: { multiDiff: boolean; dockOpen: boolean },
): ColumnId | null {
  if (surface === 'changes') {
    if (from === 'files' && side === 'right' && opts.dockOpen) return 'dock';
    if (from === 'dock' && side === 'left') return 'files';
    return null;
  }
  if (from === 'graph' && side === 'right') {
    if (opts.multiDiff) return opts.dockOpen ? 'dock' : null;
    return 'files';
  }
  if (from === 'files' && side === 'left') return 'graph';
  if (from === 'files' && side === 'right' && opts.dockOpen) return 'dock';
  if (from === 'dock' && side === 'left') return opts.multiDiff ? 'graph' : 'files';
  return null;
}

/** Same set as the toolbar arrow group. Tabster stays off this path. */
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function focusFileDock(): void {
  const region = document.querySelector<HTMLElement>('[data-focus-region-id="file-view"]');
  if (!region) return;
  const first = region.querySelector<HTMLElement>(FOCUSABLE);
  (first ?? region).focus({ preventScroll: true });
}

function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

type ColumnUi = {
  previewSurface: 'changes' | 'history';
  multiDiff: unknown;
  fileView: unknown;
  browserView: unknown;
  focusGraph: () => void;
  focusInspector: () => void;
};

type ArrowEvent = {
  key: string;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  target: EventTarget | null;
  preventDefault: () => void;
  stopPropagation: () => void;
};

function dockOpen(ui: ColumnUi): boolean {
  return ui.fileView != null || ui.multiDiff != null || ui.browserView != null;
}

/** Move when this key has a neighbor. False when the column should stay. */
export function moveColumn(from: ColumnId, key: string, ui: ColumnUi): boolean {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return false;
  const next = columnNeighbor(ui.previewSurface, from, key === 'ArrowLeft' ? 'left' : 'right', {
    multiDiff: ui.multiDiff != null,
    dockOpen: dockOpen(ui),
  });
  if (!next) return false;
  if (next === 'graph') ui.focusGraph();
  else if (next === 'files') ui.focusInspector();
  else focusFileDock();
  return true;
}

/**
 * Bare left/right on a list shell. Eaten even when there is no neighbor, so the
 * scrollport does not page. Outline handlers run first and consume their own keys.
 */
export function takeColumnArrow(event: ArrowEvent, from: ColumnId, ui: ColumnUi): boolean {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return false;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
  if (typingTarget(event.target)) return false;
  event.preventDefault();
  event.stopPropagation();
  moveColumn(from, event.key, ui);
  return true;
}

/** Dock left returns to the owning list. Right stays, so a toolbar can still use it. */
export function takeDockLeft(event: ArrowEvent, ui: ColumnUi): boolean {
  if (event.key !== 'ArrowLeft') return false;
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return false;
  if (typingTarget(event.target)) return false;
  if (!moveColumn('dock', event.key, ui)) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}
