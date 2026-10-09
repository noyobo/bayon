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

export function useMultiDiffNavigation(diffs: FileDiff[], targetKey: string, ready: boolean) {
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => collapsedFiles.get(targetKey) ?? new Set(),
  );
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const [fileIndex, setFileIndex] = useState(0);
  const [offsets, setOffsets] = useState<Record<number, number[]>>({});
  const [changeIndex, setChangeIndex] = useState(-1);
  const [flashChange, setFlashChange] = useState<{ file: number; change: number } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportOffsets = useCallback((index: number, next: number[]) => {
    setOffsets((prev) =>
      prev[index]?.length === next.length && prev[index]?.every((n, i) => n === next[i])
        ? prev
        : { ...prev, [index]: next },
    );
  }, []);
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
    setCollapsed(collapsedFiles.get(targetKey) ?? new Set());
    setFileIndex(0);
    setOffsets({});
    setChangeIndex(-1);
    return () => collapsedFiles.set(targetKey, collapsedRef.current);
  }, [targetKey]);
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

  const jumpTo = (index: number) => {
    if (index < 0 || index >= diffs.length) return;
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
      header.classList.remove('animate-locate');
      void header.offsetWidth;
      header.classList.add('animate-locate');
      header.addEventListener('animationend', () => header.classList.remove('animate-locate'), {
        once: true,
      });
    });
  };

  const changes = diffs.flatMap((_, file) =>
    (offsets[file] ?? []).map((offset, change) => ({ file, change, offset })),
  );
  const changesRef = useRef(changes);
  changesRef.current = changes;
  const goChange = (direction: 1 | -1) => {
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
    toggleFile,
    toggleAll,
    jumpTo,
    goFile,
    goChange,
  };
}
