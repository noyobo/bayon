import type { FileDiff } from '@bayon/core';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';

interface CaretState {
  layer: HTMLElement;
  left: number;
  top: number;
  height: number;
}

export type DiffSide = 'old' | 'new';

export function diffText(diff: FileDiff, side: DiffSide): string {
  const skip = side === 'new' ? 'deletion' : 'addition';
  const out: string[] = [];
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      if (line.kind !== skip) out.push(line.content);
    }
  }
  return out.join('\n');
}

function copySide(diff: FileDiff, side: DiffSide): void {
  const text = diffText(diff, side);
  const lines = text.length === 0 ? 0 : text.split('\n').length;
  void copyToClipboard(text, `Copied ${lines} line${lines === 1 ? '' : 's'} (${side} text)`);
}

/** Where the pointer last landed, and where focus is now. Cmd+A follows the click. */
export type SelectAllPointer = 'scope' | 'diff-old' | 'diff-new' | 'other';
export type SelectAllFocus = 'field' | 'scope' | 'list' | 'other';
export type SelectAllAction = 'field' | 'scope' | 'diff-old' | 'diff-new' | 'list' | 'suppress';

/** Stable across a re-allocated whole-file diff of the same text. */
export function diffSelectKey(diff: FileDiff | null): string {
  if (!diff) return '';
  let lines = 0;
  for (const hunk of diff.hunks) lines += hunk.lines.length;
  const first = diff.hunks[0];
  const last = diff.hunks[diff.hunks.length - 1];
  return [
    diff.path,
    diff.hunks.length,
    lines,
    first?.oldStart ?? '',
    first?.newStart ?? '',
    last?.oldStart ?? '',
    last?.newStart ?? '',
  ].join('\0');
}

export function selectAllAction(pointer: SelectAllPointer, focus: SelectAllFocus): SelectAllAction {
  if (focus === 'field') return 'field';
  if (pointer === 'scope') return 'scope';
  if (pointer === 'diff-old' || pointer === 'diff-new') return pointer;
  if (focus === 'scope') return 'scope';
  if (focus === 'list') return 'list';
  return 'suppress';
}

const SCOPE = '[data-select-scope]';
const LIST = '[aria-label="Changed files"]';

let lastPointer: Element | null = null;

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

export function useDiffSelectAll(
  diff: FileDiff | null,
  scrollRef: React.RefObject<HTMLDivElement>,
) {
  const diffView = useUi((s) => s.diffView);
  const wrapLines = useUi((s) => s.wrapLines);
  const diffKey = diffSelectKey(diff);
  const [selectedSide, setSelectedSide] = useState<DiffSide | null>(null);
  const [caretPos, setCaretPos] = useState<CaretState | null>(null);

  useEffect(() => {
    setSelectedSide(null);
    setCaretPos(null);
  }, [diffKey, diffView, wrapLines]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey;
      if (mod && e.key.toLowerCase() === 'a') {
        const action = selectAllAction(pointerHit(lastPointer), focusHit(document.activeElement));
        if (action === 'field' || action === 'list') return;
        e.preventDefault();
        e.stopPropagation();
        if (action === 'scope') {
          setSelectedSide(null);
          const scope = scopeElement();
          if (scope) selectScopeContents(scope);
          return;
        }
        if ((action === 'diff-old' || action === 'diff-new') && diff) {
          window.getSelection()?.removeAllRanges();
          setSelectedSide(action === 'diff-old' ? 'old' : 'new');
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'c' && selectedSide && diff) {
        if (focusHit(document.activeElement) === 'field') return;
        e.preventDefault();
        e.stopPropagation();
        copySide(diff, selectedSide);
      } else if (e.key === 'Escape' && selectedSide) {
        e.stopPropagation();
        setSelectedSide(null);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      lastPointer = e.target instanceof Element ? e.target : null;
      setSelectedSide(null);
      const target = e.target as HTMLElement | null;
      const pane = target?.closest?.('[data-diff-pane]') as HTMLElement | null;
      if (!diff || !pane || target?.closest('button')) {
        setCaretPos(null);
        return;
      }
      const layer = pane.querySelector<HTMLElement>('[data-diff-layer]');
      const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
      if (!layer || !range) {
        setCaretPos(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      const base = layer.getBoundingClientRect();
      if (rect.height > 0) {
        setCaretPos({
          layer,
          left: rect.left - base.left,
          top: rect.top - base.top,
          height: rect.height,
        });
      } else {
        setCaretPos({
          layer,
          left: e.clientX - base.left,
          top: e.clientY - base.top - 8,
          height: 16,
        });
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    window.addEventListener('mousedown', onMouseDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener('mousedown', onMouseDown, true);
    };
  }, [diff, selectedSide]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const panes = root.querySelectorAll<HTMLElement>('[data-diff-pane]');
    panes.forEach((pane) => {
      pane.classList.toggle(
        'diff-pane-selected',
        selectedSide !== null && pane.dataset.diffPane === selectedSide,
      );
    });
    return () => panes.forEach((pane) => pane.classList.remove('diff-pane-selected'));
  }, [selectedSide, scrollRef, diff]);

  const selectSide = (side: DiffSide) => {
    window.getSelection()?.removeAllRanges();
    setSelectedSide(side);
  };

  const selectAllOverlay = (
    <>
      {selectedSide && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-30 w-max -translate-x-1/2 self-start whitespace-nowrap rounded-shape border border-border bg-surface-overlay px-2.5 py-1.5 text-[11px] leading-4 text-muted shadow-soft">
          {selectedSide === 'old' ? 'Old' : 'New'} text selected — ⌘C to copy · Esc to clear
        </div>
      )}
      {caretPos &&
        createPortal(
          <span
            className="diff-caret"
            style={{ left: caretPos.left, top: caretPos.top, height: caretPos.height }}
          />,
          caretPos.layer,
        )}
    </>
  );

  return { selectAllOverlay, selectSide };
}
