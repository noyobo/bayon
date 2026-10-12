import type { FileDiff } from '@bayon/core';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createViewSession } from '@/features/file-view/viewSession';
import { useShortcuts } from '@/shared/useShortcuts';
import {
  DIFF_STACK_LAYOUT_EVENT,
  stackedEndPad,
  stackedGap,
  stackedHeights,
  stackedIndexAt,
  stackedInset,
  stackedOffsetFromRoot,
} from './multiDiffScroll';

const collapsedFiles = createViewSession<Set<string>>();

export function fileKey(diff: { path: string; oldPath: string | null }): string {
  return `${diff.path}:${diff.oldPath ?? ''}`;
}

export function useMultiDiffNavigation(
  diffs: FileDiff[],
  targetKey: string,
  ready: boolean,
  ensureOffsets?: (index: number) => Promise<number[]>,
  geometryEpoch = targetKey,
) {
  const lazy = !!ensureOffsets;
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => collapsedFiles.get(targetKey) ?? new Set(),
  );
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const [fileIndex, setFileIndex] = useState(0);
  const [offsets, setOffsets] = useState<Record<number, number[]>>({});
  const offsetsRef = useRef(offsets);
  offsetsRef.current = offsets;
  const [changeIndex, setChangeIndex] = useState(-1);
  const [flashChange, setFlashChange] = useState<{ file: number; change: number } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportOffsets = useCallback((index: number, next: number[]) => {
    offsetsRef.current = { ...offsetsRef.current, [index]: next };
    setOffsets((prev) =>
      prev[index]?.length === next.length && prev[index]?.every((n, i) => n === next[i])
        ? prev
        : { ...prev, [index]: next },
    );
  }, []);
  const reportLoadedOffsets = (index: number, next: number[]) => {
    if (offsetsRef.current[index] === undefined) reportOffsets(index, next);
  };
  const navigationVersion = useRef(0);
  const lazyCursor = useRef<{ file: number; change: number } | null>(null);
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );
  const [endPad, setEndPad] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const jumpRaf = useRef(0);
  const jumpingTo = useRef<number | null>(null);
  useEffect(() => () => cancelAnimationFrame(jumpRaf.current), []);
  const fileIndexRef = useRef(0);
  fileIndexRef.current = fileIndex;

  useEffect(() => {
    navigationVersion.current++;
    lazyCursor.current = null;
    setCollapsed(collapsedFiles.get(targetKey) ?? new Set());
    setFileIndex(0);
    setOffsets({});
    offsetsRef.current = {};
    setChangeIndex(-1);
    return () => {
      navigationVersion.current++;
      collapsedFiles.set(targetKey, collapsedRef.current);
    };
  }, [targetKey]);
  useEffect(() => {
    navigationVersion.current++;
    offsetsRef.current = {};
    lazyCursor.current = null;
    setOffsets({});
    setChangeIndex(-1);
    setFlashChange(null);
  }, [geometryEpoch]);
  const fileCount = diffs.length;
  const allCollapsed = fileCount > 0 && collapsed.size >= fileCount;

  const toggleFile = (key: string, index: number) => {
    const root = scrollRef.current;
    const closing = !collapsed.has(key);
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    if (closing && root && root.scrollTop >= stackedOffsetFromRoot(root, index)) {
      locateFile(index);
    }
  };

  const jumpTo = (index: number, preserveChange = false) => {
    if (index < 0 || index >= diffs.length) return;
    lazyCursor.current = null;
    if (ensureOffsets && !preserveChange) {
      navigationVersion.current++;
      changeIndexRef.current = -1;
      setChangeIndex(-1);
      setFlashChange(null);
    }
    const picked = diffs[index];
    if (picked) {
      const key = fileKey(picked);
      setCollapsed((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    locateFile(index);
  };

  const locateFile = (index: number) => {
    jumpingTo.current = index;
    fileIndexRef.current = index;
    setFileIndex(index);
    cancelAnimationFrame(jumpRaf.current);
    jumpRaf.current = requestAnimationFrame(() => {
      const root = scrollRef.current;
      const section = root?.querySelector<HTMLElement>(`[data-multi-index="${index}"]`);
      const header = section?.querySelector<HTMLElement>('[data-multi-header]');
      if (!root || !section || !header) {
        jumpingTo.current = null;
        return;
      }
      const top = stackedOffsetFromRoot(root, index);
      if (Math.abs(root.scrollTop - top) >= 2) root.scrollTo({ top });
      requestAnimationFrame(() => {
        jumpingTo.current = null;
      });
    });
  };

  const changes = diffs.flatMap((_, file) =>
    (offsets[file] ?? []).map((offset, change) => ({ file, change, offset })),
  );
  const changesRef = useRef(changes);
  changesRef.current = changes;
  const changeIndexRef = useRef(changeIndex);
  changeIndexRef.current = changeIndex;
  const goLazyChange = async (direction: 1 | -1) => {
    const version = ++navigationVersion.current;
    const anchor = lazyCursor.current ?? changesRef.current[changeIndexRef.current];
    let file = anchor?.file ?? fileIndexRef.current;
    let change = anchor ? anchor.change + direction : direction === 1 ? 0 : -1;
    while (file >= 0 && file < diffs.length) {
      let nextOffsets = offsetsRef.current[file];
      if (!nextOffsets) {
        try {
          nextOffsets = await ensureOffsets!(file);
        } catch {
          return;
        }
        if (version !== navigationVersion.current) return;
        reportOffsets(file, nextOffsets);
      }
      if (change >= 0 && change < nextOffsets.length) {
        const globalIndex = Object.entries(offsetsRef.current).reduce(
          (total, [index, values]) => total + (Number(index) < file ? values.length : 0),
          change,
        );
        setChangeIndex(globalIndex);
        jumpTo(file, true);
        lazyCursor.current = { file, change };
        setFlashChange({ file, change });
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlashChange(null), 450);
        return;
      }
      file += direction;
      if (file < 0 || file >= diffs.length) return;
      if (direction === 1) change = 0;
      else {
        let previous = offsetsRef.current[file];
        if (!previous) {
          try {
            previous = await ensureOffsets!(file);
          } catch {
            return;
          }
          if (version !== navigationVersion.current) return;
          reportOffsets(file, previous);
        }
        change = previous.length - 1;
      }
    }
  };
  const goChange = (direction: 1 | -1) => {
    if (ensureOffsets) {
      void goLazyChange(direction);
      return;
    }
    const next = changeIndex + direction;
    const target = changes[next];
    if (!target) return;
    setChangeIndex(next);
    jumpTo(target.file);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const root = scrollRef.current;
        const section = root?.querySelector<HTMLElement>(`[data-multi-index="${target.file}"]`);
        const header = section?.querySelector<HTMLElement>('[data-multi-header]');
        if (!root || !header) return;
        root.scrollTop =
          stackedOffsetFromRoot(root, target.file) +
          (offsets[target.file]?.[target.change] ?? target.offset);
        setFlashChange({ file: target.file, change: target.change });
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlashChange(null), 450);
      }),
    );
  };
  useLayoutEffect(() => {
    if (!flashChange || !ensureOffsets) return;
    const frame = requestAnimationFrame(() => {
      const root = scrollRef.current;
      if (!root) return;
      const offset = offsetsRef.current[flashChange.file]?.[flashChange.change];
      if (offset != null) root.scrollTop = stackedOffsetFromRoot(root, flashChange.file) + offset;
    });
    return () => cancelAnimationFrame(frame);
  }, [flashChange, offsets, lazy]);
  const goChangeRef = useRef(goChange);
  goChangeRef.current = goChange;
  const goFile = (direction: 1 | -1) =>
    jumpTo((jumpingTo.current ?? fileIndexRef.current) + direction);
  const goFileRef = useRef(goFile);
  goFileRef.current = goFile;
  useShortcuts(
    ready
      ? [
          { combo: 'n', handler: () => goChangeRef.current(1), skipInInput: true },
          { combo: 'p', handler: () => goChangeRef.current(-1), skipInInput: true },
          { combo: '[', handler: () => goFileRef.current(-1), skipInInput: true },
          { combo: ']', handler: () => goFileRef.current(1), skipInInput: true },
        ]
      : [],
  );

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || fileCount === 0) return;
    const sync = () => {
      if (jumpingTo.current != null) return;
      const heights = stackedHeights(root);
      const gap = stackedGap(root);
      const inset = stackedInset(root);
      const current = stackedIndexAt(
        heights,
        gap,
        root.scrollTop - inset,
        root.scrollHeight - root.clientHeight - inset,
      );
      setFileIndex((prev) => (prev === current ? prev : current));
      let top = inset;
      const tops = heights.map((height) => {
        const offset = top;
        top += height + gap;
        return offset;
      });
      let active = -1;
      changesRef.current.forEach((target, index) => {
        if ((tops[target.file] ?? 0) + target.offset <= root.scrollTop + 1) active = index;
      });
      setChangeIndex(active);
      lazyCursor.current = active >= 0 ? (changesRef.current[active] ?? null) : null;
    };
    sync();
    root.addEventListener('scroll', sync, { passive: true });
    return () => {
      root.removeEventListener('scroll', sync);
    };
  }, [fileCount, targetKey, offsets, ready]);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || fileCount === 0) return;
    const update = () => {
      const heights = stackedHeights(root);
      const last = heights[heights.length - 1] ?? 0;
      setEndPad(stackedEndPad(root.clientHeight, last, stackedGap(root)));
      root.dispatchEvent(new Event(DIFF_STACK_LAYOUT_EVENT));
      if (jumpingTo.current == null) {
        setFileIndex(
          stackedIndexAt(heights, stackedGap(root), root.scrollTop - stackedInset(root)),
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    for (const el of root.querySelectorAll('[data-multi-index]')) ro.observe(el);
    return () => ro.disconnect();
  }, [fileCount, collapsed, ready]);

  const toggleAll = () => {
    setCollapsed(allCollapsed ? new Set() : new Set(diffs.map(fileKey)));
    locateFile(0);
  };
  return {
    scrollRef,
    collapsed,
    fileIndex,
    fileCount,
    allCollapsed,
    endPad,
    changeIndex,
    changeCount: changes.length,
    flashChange,
    reportOffsets,
    reportLoadedOffsets,
    changesComplete: Object.keys(offsets).length === diffs.length,
    toggleFile,
    toggleAll,
    jumpTo,
    locateFile,
    goFile,
    goChange,
  };
}
