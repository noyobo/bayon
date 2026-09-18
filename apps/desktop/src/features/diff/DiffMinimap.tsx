import type { DiffLine, FileDiff } from '@angkorgit/core';
import { cn } from '@angkorgit/design-system';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/features/settings/store';
import type { DiffViewMode } from '@/features/ui/store';

type RowKind = 'header' | 'context' | 'addition' | 'deletion' | 'mixed';
type ChangeKind = 'addition' | 'deletion' | 'mixed';

function isChanged(kind: RowKind): boolean {
  return kind === 'addition' || kind === 'deletion' || kind === 'mixed';
}

function logicalRows(diff: FileDiff, view: DiffViewMode): { kind: RowKind; hunkIndex: number }[] {
  const rows: { kind: RowKind; hunkIndex: number }[] = [];
  diff.hunks.forEach((hunk, hunkIndex) => {
    rows.push({ kind: 'header', hunkIndex });
    if (view === 'inline') {
      for (const line of hunk.lines) rows.push({ kind: line.kind, hunkIndex });
    } else {
      let pendingDeletions = 0;
      const flush = () => {
        for (let i = 0; i < pendingDeletions; i++) rows.push({ kind: 'deletion', hunkIndex });
        pendingDeletions = 0;
      };
      for (const line of hunk.lines) {
        if (line.kind === 'deletion') {
          pendingDeletions++;
        } else if (line.kind === 'addition') {
          if (pendingDeletions > 0) {
            pendingDeletions--;
            rows.push({ kind: 'mixed', hunkIndex });
          } else {
            rows.push({ kind: 'addition', hunkIndex });
          }
        } else {
          flush();
          rows.push({ kind: 'context', hunkIndex });
        }
      }
      flush();
    }
  });
  return rows;
}

/** DiffLine refs in the N/P change region — changed lines only, not context/header. */
export function changeRegionLines(
  diff: FileDiff,
  view: DiffViewMode,
  index: number,
): Set<DiffLine> {
  const out = new Set<DiffLine>();
  const region = changeRegions(diff, view)[index];
  if (!region) return out;

  let i = 0;
  for (const hunk of diff.hunks) {
    i += 1; // header
    if (view === 'inline') {
      for (const line of hunk.lines) {
        if (i >= region.start && i < region.end && line.kind !== 'context') out.add(line);
        i += 1;
      }
      continue;
    }
    let pending: DiffLine[] = [];
    const flush = () => {
      for (const del of pending) {
        if (i >= region.start && i < region.end) out.add(del);
        i += 1;
      }
      pending = [];
    };
    for (const line of hunk.lines) {
      if (line.kind === 'deletion') {
        pending.push(line);
      } else if (line.kind === 'addition') {
        if (pending.length > 0) {
          const del = pending.shift()!;
          if (i >= region.start && i < region.end) {
            out.add(del);
            out.add(line);
          }
          i += 1;
        } else {
          if (i >= region.start && i < region.end) out.add(line);
          i += 1;
        }
      } else {
        flush();
        i += 1;
      }
    }
    flush();
  }
  return out;
}

export interface ChangeRegion {
  start: number;
  end: number;
  kind: ChangeKind;
  hunkIndex: number;
}

/** Contiguous change runs — same order as N/P `changeBlocks`. */
export function changeRegions(diff: FileDiff, view: DiffViewMode): ChangeRegion[] {
  const rows = logicalRows(diff, view);
  const regions: ChangeRegion[] = [];
  for (let i = 0; i < rows.length; ) {
    const row = rows[i];
    if (!isChanged(row.kind)) {
      i += 1;
      continue;
    }
    const start = i;
    const hunkIndex = row.hunkIndex;
    let kind: ChangeKind = row.kind === 'mixed' ? 'mixed' : row.kind;
    i += 1;
    while (i < rows.length && isChanged(rows[i].kind)) {
      if (rows[i].kind !== kind) kind = 'mixed';
      i += 1;
    }
    regions.push({ start, end: i, kind, hunkIndex });
  }
  return regions;
}

export interface ChangeBlock {
  fraction: number;
  kind: RowKind;
  hunkIndex: number;
}

export function changeBlocks(diff: FileDiff, view: DiffViewMode): ChangeBlock[] {
  const rows = logicalRows(diff, view);
  const total = Math.max(rows.length, 1);
  return changeRegions(diff, view).map((region) => ({
    fraction: region.start / total,
    kind: region.kind,
    hunkIndex: region.hunkIndex,
  }));
}

export function scrollToFraction(
  el: HTMLElement,
  fraction: number,
  behavior?: ScrollBehavior,
): void {
  el.scrollTo({
    top: Math.max(0, fraction * el.scrollHeight - el.clientHeight * 0.35),
    behavior: behavior ?? (useSettings.getState().reduceMotion ? 'auto' : 'smooth'),
  });
}

const MARKER_CLASS: Record<ChangeKind, string> = {
  addition: 'bg-diff-add/80',
  deletion: 'bg-diff-del/80',
  mixed: 'bg-primary/70',
};

const MAX_MARKERS = 200;

function bucketRegions(regions: ChangeRegion[], total: number): ChangeRegion[] {
  if (regions.length <= MAX_MARKERS) return regions;
  const bucketSize = total / MAX_MARKERS;
  const merged: ChangeRegion[] = [];
  let lastBucket = -1;
  for (const region of regions) {
    const bucket = Math.floor(region.start / bucketSize);
    const last = merged[merged.length - 1];
    if (last && bucket === lastBucket) {
      last.end = Math.max(last.end, region.end);
      if (last.kind !== region.kind) last.kind = 'mixed';
    } else {
      merged.push({ ...region });
      lastBucket = bucket;
    }
  }
  return merged;
}

export function DiffMinimap({
  diff,
  view,
  scrollRef,
  activeIndex = -1,
}: {
  diff: FileDiff;
  view: DiffViewMode;
  scrollRef: React.RefObject<HTMLDivElement>;
  /** Index into `changeBlocks` / `changeRegions` from N/P navigation; `-1` = none. */
  activeIndex?: number;
}) {
  const railRef = useRef<HTMLDivElement>(null!);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const reduceMotion = useSettings((s) => s.reduceMotion);

  const rows = logicalRows(diff, view);
  const total = Math.max(rows.length, 1);
  const regions = changeRegions(diff, view);
  const markers = bucketRegions(regions, total);
  const activeRegion =
    activeIndex >= 0 && activeIndex < regions.length ? regions[activeIndex] : null;

  useEffect(() => {
    if (activeIndex < 0 || reduceMotion) return;
    setPulseKey((n) => n + 1);
  }, [activeIndex, reduceMotion, diff, view]);

  // Always own scrolling chrome while mounted so macOS / Windows / Linux match.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.classList.add('scrollbar-none');
    return () => el.classList.remove('scrollbar-none');
  }, [scrollRef, diff, view]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const canScroll = el.scrollHeight > el.clientHeight + 1;
      setOverflows(canScroll);
      const indicator = indicatorRef.current;
      if (!indicator || el.scrollHeight === 0) return;
      indicator.style.top = `${(el.scrollTop / el.scrollHeight) * 100}%`;
      indicator.style.height = `${Math.max((el.clientHeight / el.scrollHeight) * 100, 8)}%`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(sync);
    };
    sync();
    el.addEventListener('scroll', onScroll, { passive: true });
    const observer = new ResizeObserver(onScroll);
    observer.observe(el);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [scrollRef, diff, view, overflows]);

  const scrub = (event: React.MouseEvent) => {
    event.preventDefault();
    const rail = railRef.current;
    const el = scrollRef.current;
    if (!rail || !el) return;
    const moveTo = (clientY: number) => {
      const rect = rail.getBoundingClientRect();
      const fraction = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      el.scrollTop = Math.max(0, fraction * el.scrollHeight - el.clientHeight * 0.35);
    };
    moveTo(event.clientY);
    const onMove = (e: MouseEvent) => moveTo(e.clientY);
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (!overflows) return null;

  // Overlay inset from the island edge so overflow-hidden + rounded-island cannot clip
  // the floating thumb (macOS overlay scrollbar: no track border, soft pill only).
  return (
    <div
      ref={railRef}
      className="group absolute bottom-3 right-1.5 top-3 z-10 w-1.5 cursor-pointer rounded-full bg-transparent transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      onMouseDown={scrub}
      role="scrollbar"
      aria-orientation="vertical"
      aria-label={
        markers.length > 0 ? 'Change overview — drag to scroll' : 'Diff scrollbar — drag to scroll'
      }
      tabIndex={0}
      onKeyDown={(event) => {
        const el = scrollRef.current;
        if (!el) return;
        const step = Math.max(40, el.clientHeight * 0.12);
        if (event.key === 'ArrowDown' || event.key === 'PageDown') {
          event.preventDefault();
          el.scrollTop += event.key === 'PageDown' ? el.clientHeight * 0.85 : step;
        } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
          event.preventDefault();
          el.scrollTop -= event.key === 'PageUp' ? el.clientHeight * 0.85 : step;
        } else if (event.key === 'Home') {
          event.preventDefault();
          el.scrollTop = 0;
        } else if (event.key === 'End') {
          event.preventDefault();
          el.scrollTop = el.scrollHeight;
        }
      }}
    >
      {markers.map(({ kind, start, end }) => (
        <span
          key={`m:${start}:${end}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 min-h-0.5 rounded-full opacity-80',
            MARKER_CLASS[kind],
          )}
          style={{
            top: `${(start / total) * 100}%`,
            height: `max(2px, ${((end - start) / total) * 100}%)`,
          }}
        />
      ))}
      {activeRegion && (
        <span
          key={`active:${activeIndex}:${pulseKey}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute z-[1] min-h-0.5 rounded-full opacity-100',
            MARKER_CLASS[activeRegion.kind],
            'left-[-2px] right-[-2px] brightness-125',
            !reduceMotion && pulseKey > 0 && 'animate-minimap-tick',
          )}
          style={{
            top: `${(activeRegion.start / total) * 100}%`,
            height: `max(3px, ${((activeRegion.end - activeRegion.start) / total) * 100}%)`,
          }}
        />
      )}
      <span
        ref={indicatorRef}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 rounded-full bg-foreground/15 group-hover:bg-foreground/28 group-focus-visible:bg-foreground/28"
      />
    </div>
  );
}
