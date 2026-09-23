import type { DiffLine } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { useLayoutEffect, useRef, useState } from 'react';
import type { SearchRanges } from './diffShared';

/** Box a character range inside a painted line, in pane-local coordinates. */
function rangeRect(
  container: HTMLElement,
  start: number,
  end: number,
): { left: number; width: number; top: number; height: number } | null {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const next = offset + node.length;
    if (!startNode && start < next) {
      startNode = node;
      startOffset = start - offset;
    }
    if (startNode && end <= next) {
      endNode = node;
      endOffset = end - offset;
      break;
    }
    offset = next;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.max(0, startOffset));
  range.setEnd(endNode, Math.max(0, endOffset));
  const rect = range.getBoundingClientRect();
  const base = container.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    left: rect.left - base.left,
    width: rect.width,
    top: rect.top - base.top,
    height: rect.height,
  };
}

interface MarkRect {
  left: number;
  width: number;
  top: number;
  height: number;
  current: boolean;
}

/** Find-in-diff highlight layer over one painted line. */
export function LineContent({
  line,
  search,
  children,
}: {
  line: DiffLine;
  search?: SearchRanges;
  children: React.ReactNode;
}) {
  const ranges = search?.get(line);
  const ref = useRef<HTMLDivElement>(null!);
  const [marks, setMarks] = useState<MarkRect[]>([]);

  useLayoutEffect(() => {
    if (!ranges || !ref.current) {
      setMarks((m) => (m.length > 0 ? [] : m));
      return;
    }
    const out: MarkRect[] = [];
    for (const r of ranges) {
      const rect = rangeRect(ref.current, r.start, r.end);
      if (rect) out.push({ ...rect, current: r.current });
    }
    setMarks(out);
  }, [ranges, line]);

  return (
    <div ref={ref} className="relative px-2">
      {marks.map((m, i) => (
        <span
          key={i}
          data-search-mark={m.current ? 'current' : 'match'}
          className={cn(
            'pointer-events-none absolute rounded-shape-sm',
            m.current ? 'bg-accent-50 ring-1 ring-primary' : 'bg-accent-25',
          )}
          style={{ left: m.left, width: Math.max(3, m.width), top: m.top, height: m.height }}
        />
      ))}
      {children}
    </div>
  );
}
