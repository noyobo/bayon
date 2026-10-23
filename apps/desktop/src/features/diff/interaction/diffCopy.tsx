import type { FileDiff } from '@bayon/core';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { useDiffView } from '../layout/useDiffView';
import { onEditCopy, onSelectAllDiffSide } from './selectAllKey';

export type { SelectAllAction, SelectAllFocus, SelectAllPointer } from './selectAllKey';
export { selectAllAction } from './selectAllKey';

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

export function useDiffSelectAll(
  diff: FileDiff | null,
  scrollRef: React.RefObject<HTMLDivElement>,
) {
  const diffView = useDiffView(scrollRef, diff);
  const wrapLines = useUi((s) => s.wrapLines);
  const diffKey = diffSelectKey(diff);
  const [selectedSide, setSelectedSide] = useState<DiffSide | null>(null);
  const [caretPos, setCaretPos] = useState<CaretState | null>(null);

  useEffect(() => {
    setSelectedSide(null);
    setCaretPos(null);
  }, [diffKey, diffView, wrapLines]);

  useEffect(() => {
    return onSelectAllDiffSide((side) => {
      if (!diff) return;
      setSelectedSide(side);
    });
  }, [diff]);

  useEffect(() => {
    return onEditCopy(() => {
      if (!selectedSide || !diff) return false;
      copySide(diff, selectedSide);
      return true;
    });
  }, [diff, selectedSide]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedSide) {
        e.stopPropagation();
        setSelectedSide(null);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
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
