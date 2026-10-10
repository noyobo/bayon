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
} from './model/flatDiff';

export type { ChangeBlock, ChangeRegion } from './model/flatDiff';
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

type ChangeKind = ChangeRegion['kind'];

const MARKER_CLASS = {
  addition: 'bg-diff-minimap-add',
  deletion: 'bg-diff-minimap-del',
} as const;

/** A move lights both lanes in the info color. Add and delete stay on their own lane. */
function laneMarkClass(kind: ChangeKind, lane: 'addition' | 'deletion'): string | null {
  if (kind === 'moved') return 'bg-diff-minimap-move';
  if (kind === lane || kind === 'mixed') return MARKER_CLASS[lane];
  return null;
}

function markBox(startPx: number, endPx: number, totalPx: number) {
  return {
    top: `${totalPx > 0 ? (startPx / totalPx) * 100 : 0}%`,
    height: `max(2px, ${totalPx > 0 ? ((endPx - startPx) / totalPx) * 100 : 0}%)`,
  };
}

function OverviewLane({
  lane,
  markers,
  totalPx,
  activeRegion,
  activeIndex,
  pulseKey,
  reduceMotion,
}: {
  lane: 'addition' | 'deletion';
  markers: ChangeRegion[];
  totalPx: number;
  activeRegion: ChangeRegion | null;
  activeIndex: number;
  pulseKey: number;
  reduceMotion: boolean;
}) {
  const activeMark = activeRegion ? laneMarkClass(activeRegion.kind, lane) : null;
  return (
    <div className="relative min-w-0 flex-1 overflow-hidden">
      {markers.map(({ kind, startPx, endPx }) => {
        const mark = laneMarkClass(kind, lane);
        if (!mark) return null;
        return (
          <span
            key={`${lane}:${startPx}:${endPx}`}
            aria-hidden
            data-mark=""
            data-start={totalPx > 0 ? startPx / totalPx : 0}
            data-end={totalPx > 0 ? endPx / totalPx : 0}
            className={cn(
              'diff-minimap-mark pointer-events-none absolute inset-x-0 min-h-0.5',
              mark,
            )}
            style={markBox(startPx, endPx, totalPx)}
          />
        );
      })}
      {activeRegion && activeMark && (
        <span
          key={`active:${lane}:${activeIndex}:${pulseKey}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 z-[1] min-h-0.5 opacity-100 brightness-125',
            activeMark,
            !reduceMotion && pulseKey > 0 && 'animate-minimap-tick',
          )}
          style={{
            ...markBox(activeRegion.startPx, activeRegion.endPx, totalPx),
            height: `max(3px, ${totalPx > 0 ? ((activeRegion.endPx - activeRegion.startPx) / totalPx) * 100 : 0}%)`,
          }}
        />
      )}
    </div>
  );
}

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
  const indicatorRef = useRef<HTMLDivElement>(null);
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
      if (el.scrollHeight === 0) return;
      const top = el.scrollTop / el.scrollHeight;
      const height = el.clientHeight / el.scrollHeight;
      const indicator = indicatorRef.current;
      if (indicator) {
        indicator.style.top = `${top * 100}%`;
        indicator.style.height = `${height * 100}%`;
      }
      const viewEnd = top + height;
      const rail = railRef.current;
      if (!rail) return;
      for (const mark of rail.querySelectorAll<HTMLElement>('[data-mark]')) {
        const start = Number(mark.dataset.start);
        const end = Number(mark.dataset.end);
        if (end > top && start < viewEnd) mark.dataset.inview = '';
        else delete mark.dataset.inview;
      }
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
      className="group relative my-1 ml-0.5 mr-1 flex w-6 shrink-0 cursor-pointer gap-px self-stretch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-soft"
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
      <div
        ref={indicatorRef}
        aria-hidden
        className="diff-minimap-mask pointer-events-none absolute inset-x-0 z-[3] flex gap-px"
      >
        <div className="min-w-0 flex-1 bg-accent-30 group-hover:bg-accent-70 group-focus-visible:bg-accent-70" />
        <div className="min-w-0 flex-1" />
        <div className="min-w-0 flex-1" />
      </div>
      <div className="relative min-w-0 flex-1 overflow-hidden bg-accent-10" />
      <OverviewLane
        lane="deletion"
        markers={markers}
        totalPx={totalPx}
        activeRegion={activeRegion}
        activeIndex={activeIndex}
        pulseKey={pulseKey}
        reduceMotion={reduceMotion}
      />
      <OverviewLane
        lane="addition"
        markers={markers}
        totalPx={totalPx}
        activeRegion={activeRegion}
        activeIndex={activeIndex}
        pulseKey={pulseKey}
        reduceMotion={reduceMotion}
      />
    </div>
  );
}
