import type { FileDiff } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/features/settings/store';
import type { DiffViewMode } from '@/features/ui/store';
import {
  type ChangeRegion,
  changeBlocks,
  changeBlocksFromRows,
  changeRegionLines,
  changeRegions,
  changeRegionsFromRows,
  type ExpandChrome,
  type FlatRow,
  flatDiffExtent,
  flatDiffExtentFromRows,
} from './flatDiff';

export type { ChangeBlock, ChangeRegion } from './flatDiff';
export { changeBlocks, changeBlocksFromRows, changeRegionLines, changeRegions };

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

type ChangeKind = 'addition' | 'deletion' | 'mixed';

const MARKER_CLASS: Record<ChangeKind, string> = {
  addition: 'bg-diff-minimap-add',
  deletion: 'bg-diff-minimap-del',
  mixed: 'bg-accent-70',
};

const MAX_MARKERS = 200;

function bucketRegions(regions: ChangeRegion[], totalPx: number): ChangeRegion[] {
  if (regions.length <= MAX_MARKERS) return regions;
  const bucketSize = totalPx / MAX_MARKERS;
  const merged: ChangeRegion[] = [];
  let lastBucket = -1;
  for (const region of regions) {
    const bucket = Math.floor(region.startPx / bucketSize);
    const last = merged[merged.length - 1];
    if (last && bucket === lastBucket) {
      last.end = Math.max(last.end, region.end);
      last.endPx = Math.max(last.endPx, region.endPx);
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
  rows = null,
  chrome = null,
}: {
  diff: FileDiff;
  view: DiffViewMode;
  scrollRef: React.RefObject<HTMLDivElement>;
  /** Index into `changeBlocks` / `changeRegions` from N/P navigation; `-1` = none. */
  activeIndex?: number;
  /** Prefer a FlatDiff from the paint seam. */
  rows?: readonly FlatRow[] | null;
  chrome?: ExpandChrome;
}) {
  const railRef = useRef<HTMLDivElement>(null!);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const reduceMotion = useSettings((s) => s.reduceMotion);

  const { totalPx } = rows ? flatDiffExtentFromRows(rows) : flatDiffExtent(diff, view, chrome);
  const regions = rows ? changeRegionsFromRows(rows) : changeRegions(diff, view, chrome);
  const markers = bucketRegions(regions, totalPx);
  const activeRegion =
    activeIndex >= 0 && activeIndex < regions.length ? regions[activeIndex] : null;

  useEffect(() => {
    if (activeIndex < 0 || reduceMotion) return;
    setPulseKey((n) => n + 1);
  }, [activeIndex, reduceMotion, diff, view, rows, chrome]);

  // Always own scrolling chrome while mounted so macOS / Windows / Linux match.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.classList.add('scrollbar-none');
    return () => el.classList.remove('scrollbar-none');
  }, [scrollRef, diff, view, rows, chrome]);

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
  }, [scrollRef, diff, view, rows, chrome, overflows]);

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

  return (
    <div
      ref={railRef}
      className="group absolute bottom-3 right-1.5 top-3 z-10 w-1.5 cursor-pointer rounded-pill bg-transparent transition-colors hover:bg-chrome-foreground-5 focus-visible:bg-chrome-foreground-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-soft"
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
      {markers.map(({ kind, startPx, endPx }) => (
        <span
          key={`m:${startPx}:${endPx}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 min-h-0.5 rounded-pill opacity-soft',
            MARKER_CLASS[kind],
          )}
          style={{
            top: `${(startPx / totalPx) * 100}%`,
            height: `max(2px, ${((endPx - startPx) / totalPx) * 100}%)`,
          }}
        />
      ))}
      {activeRegion && (
        <span
          key={`active:${activeIndex}:${pulseKey}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute z-[1] min-h-0.5 rounded-pill opacity-100',
            MARKER_CLASS[activeRegion.kind],
            'left-[-2px] right-[-2px] brightness-125',
            !reduceMotion && pulseKey > 0 && 'animate-minimap-tick',
          )}
          style={{
            top: `${(activeRegion.startPx / totalPx) * 100}%`,
            height: `max(3px, ${((activeRegion.endPx - activeRegion.startPx) / totalPx) * 100}%)`,
          }}
        />
      )}
      <span
        ref={indicatorRef}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 rounded-pill bg-chrome-foreground-15 group-hover:bg-chrome-foreground-28 group-focus-visible:bg-chrome-foreground-28"
      />
    </div>
  );
}
