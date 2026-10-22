import { useEffect } from 'react';
import { isTerminalInput, terminalOwnsEditKey } from '@/shared/terminalInput';

/** Where the pointer last landed, and where focus is now. Cmd+A follows the click. */
export type SelectAllPointer = 'scope' | 'diff-old' | 'diff-new' | 'other';
export type SelectAllFocus = 'field' | 'scope' | 'list' | 'other';
export type SelectAllAction = 'field' | 'scope' | 'diff-old' | 'diff-new' | 'list' | 'suppress';

export type EditCommand = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll';

export function selectAllAction(pointer: SelectAllPointer, focus: SelectAllFocus): SelectAllAction {
  if (focus === 'field') return 'field';
  if (pointer === 'scope') return 'scope';
  if (pointer === 'diff-old' || pointer === 'diff-new') return pointer;
  if (focus === 'scope') return 'scope';
  if (focus === 'list') return 'list';
  return 'suppress';
}

const EDIT_KEYS: Record<string, EditCommand> = {
  z: 'undo',
  a: 'selectAll',
  c: 'copy',
  x: 'cut',
  v: 'paste',
};

/** Edit-menu shortcut, or null when the chord belongs to something else. */
export function editCommandFromKey(event: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): EditCommand | null {
  const mod = (event.metaKey || event.ctrlKey) && !event.altKey;
  if (!mod) return null;
  const key = event.key.toLowerCase();
  if (event.shiftKey) return key === 'z' ? 'redo' : null;
  if (key === 'y' && event.ctrlKey && !event.metaKey) return 'redo';
  return EDIT_KEYS[key] ?? null;
}

export function editCommandForTarget(
  event: Parameters<typeof editCommandFromKey>[0],
  target: EventTarget | null,
): EditCommand | null {
  if (isTerminalInput(target) && terminalOwnsEditKey(event)) return null;
  return editCommandFromKey(event);
}

const SCOPE = '[data-select-scope]';
const LIST = '[aria-label="Changed files"]';
const MENU_IDS: Record<string, EditCommand> = {
  undo: 'undo',
  redo: 'redo',
  cut: 'cut',
  copy: 'copy',
  paste: 'paste',
  'select-all': 'selectAll',
};

let lastPointer: Element | null = null;
const diffSideListeners = new Set<(side: 'old' | 'new' | null) => void>();
const copyHandlers = new Set<() => boolean>();
const handledAt = new Map<EditCommand, number>();

export function onSelectAllDiffSide(fn: (side: 'old' | 'new' | null) => void): () => void {
  diffSideListeners.add(fn);
  return () => {
    diffSideListeners.delete(fn);
  };
}

/** Return true when this handler copied. First true wins. */
export function onEditCopy(fn: () => boolean): () => void {
  copyHandlers.add(fn);
  return () => {
    copyHandlers.delete(fn);
  };
}

function focusHit(el: Element | null): SelectAllFocus {
  if (!el) return 'other';
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable) ||
    !!el.closest('.xterm')
  ) {
    return 'field';
  }
  if (el.closest(SCOPE)) return 'scope';
  if (el.closest(LIST)) return 'list';
  return 'other';
}

function pointerHit(el: Element | null): SelectAllPointer {
  if (!el) return 'other';
  if (el.closest(SCOPE)) return 'scope';
  const pane = el.closest('[data-diff-pane]');
  const side = pane instanceof HTMLElement ? pane.dataset.diffPane : undefined;
  if (side === 'old') return 'diff-old';
  if (side === 'new') return 'diff-new';
  return 'other';
}

function currentAction(): SelectAllAction {
  return selectAllAction(pointerHit(lastPointer), focusHit(document.activeElement));
}

function isTerminal(el: Element | null): boolean {
  return !!el?.closest('.xterm');
}

function isTextField(el: Element | null): boolean {
  if (!el || isTerminal(el)) return false;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

function markHandled(cmd: EditCommand): void {
  handledAt.set(cmd, Date.now());
}

function handledRecently(cmd: EditCommand, around: number): boolean {
  const at = handledAt.get(cmd);
  return at != null && Math.abs(at - around) < 300;
}

function scopeElement(): HTMLElement | null {
  const fromPointer = lastPointer?.closest(SCOPE);
  if (fromPointer instanceof HTMLElement) return fromPointer;
  const active = document.activeElement;
  const fromFocus = active instanceof Element ? active.closest(SCOPE) : null;
  return fromFocus instanceof HTMLElement ? fromFocus : null;
}

function selectScopeContents(scope: HTMLElement): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(scope);
  selection.removeAllRanges();
  selection.addRange(range);
}

function clearDiffSide(): void {
  for (const fn of diffSideListeners) fn(null);
}

function performSelectAll(): void {
  const action = currentAction();
  if (action === 'diff-old' || action === 'diff-new') {
    window.getSelection()?.removeAllRanges();
    const side = action === 'diff-old' ? 'old' : 'new';
    for (const fn of diffSideListeners) fn(side);
    return;
  }
  clearDiffSide();
  if (action === 'scope') {
    const scope = scopeElement();
    if (scope) selectScopeContents(scope);
    return;
  }
  window.getSelection()?.removeAllRanges();
}

function claimCopy(): boolean {
  for (const fn of copyHandlers) {
    if (fn()) return true;
  }
  return false;
}

function writeSelection(): void {
  const text = window.getSelection()?.toString() ?? '';
  if (text) void navigator.clipboard.writeText(text).catch(() => undefined);
}

function runFieldCommand(cmd: EditCommand, el: Element): void {
  if (cmd === 'selectAll') {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
    else document.execCommand('selectAll');
    return;
  }
  document.execCommand(cmd);
}

function runTerminalCommand(cmd: EditCommand): void {
  if (cmd === 'undo' || cmd === 'redo') return;
  void import('@/features/terminal/sessions').then(({ focusedTerminal }) => {
    const term = focusedTerminal();
    if (!term) return;
    if (cmd === 'selectAll') {
      term.selectAll();
      return;
    }
    if (cmd === 'copy' || cmd === 'cut') {
      const text = term.getSelection();
      if (text) void navigator.clipboard.writeText(text).catch(() => undefined);
      return;
    }
    if (cmd === 'paste') {
      void navigator.clipboard.readText().then((text) => {
        if (text) term.paste(text);
      });
    }
  });
}

function dispatchListSelectAll(): void {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'a',
      code: 'KeyA',
      metaKey: true,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
}

/** Menu click, or a key the webview never received. Fields use the editing command. */
function performEdit(cmd: EditCommand): void {
  const active = document.activeElement;
  if (isTerminal(active)) {
    runTerminalCommand(cmd);
    return;
  }
  if (active && isTextField(active)) {
    runFieldCommand(cmd, active);
    return;
  }
  if (cmd === 'selectAll') {
    if (focusHit(active) === 'list') {
      dispatchListSelectAll();
      return;
    }
    performSelectAll();
    return;
  }
  if (cmd === 'copy') {
    if (claimCopy()) return;
    writeSelection();
    return;
  }
  if (cmd === 'cut') writeSelection();
}

/** Edit menu event. Skipped when the keydown for this chord already ran. */
export function runEditMenuCommand(id: string): void {
  const cmd = MENU_IDS[id];
  if (!cmd || handledRecently(cmd, Date.now())) return;
  markHandled(cmd);
  performEdit(cmd);
}

/** Always on. Owns Undo / Redo / Cut / Copy / Paste / Select All for the shell. */
export function useEditCommands(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.isTrusted) return;
      const cmd = editCommandForTarget(event, event.target);
      if (!cmd) return;
      const active = document.activeElement;
      // The control itself edits. The menu event sees the mark and does not repeat it.
      if (isTextField(active) || (cmd === 'selectAll' && focusHit(active) === 'list')) {
        markHandled(cmd);
        return;
      }
      if (isTerminal(active)) {
        event.preventDefault();
        event.stopPropagation();
        markHandled(cmd);
        runTerminalCommand(cmd);
        return;
      }
      if (cmd === 'copy') {
        markHandled(cmd);
        if (claimCopy()) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      markHandled(cmd);
      if (cmd === 'selectAll') performSelectAll();
      else if (cmd === 'cut') writeSelection();
    };
    const onMouseDown = (event: MouseEvent) => {
      lastPointer = event.target instanceof Element ? event.target : null;
    };
    window.addEventListener('keydown', onKey, { capture: true });
    window.addEventListener('mousedown', onMouseDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener('mousedown', onMouseDown, true);
    };
  }, []);
}
