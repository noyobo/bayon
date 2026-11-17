import type { DiffLine, FileDiff } from '@bayon/core';
import { Button, Hint, Kbd, ToggleButton } from '@bayon/design-system';
import { CaseSensitive, ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { wrappedFlatRowHeight } from '../layout/diffMeasure';
import { panControllers } from '../layout/diffVirtual';
import { useDiffView } from '../layout/useDiffView';
import { buildFlatDiff, type ExpandChrome, type FlatRow, flatRowHeight } from '../model/flatDiff';
import type { SearchRange, SearchRanges } from '../render/diffShared';

interface DiffMatch {
  line: DiffLine;
  start: number;
  end: number;
}

function findMatches(diff: FileDiff, query: string, caseSensitive: boolean): DiffMatch[] {
  if (!query) return [];
  const matches: DiffMatch[] = [];
  const q = caseSensitive ? query : query.toLowerCase();
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      const hay = caseSensitive ? line.content : line.content.toLowerCase();
      let idx = hay.indexOf(q);
      while (idx !== -1) {
        matches.push({ line, start: idx, end: idx + query.length });
        idx = hay.indexOf(q, idx + Math.max(query.length, 1));
      }
    }
  }
  return matches;
}

export function useDiffFind(
  diff: FileDiff | null,
  scrollRef: React.RefObject<HTMLDivElement>,
  rows?: readonly FlatRow[] | null,
  chrome: ExpandChrome = null,
) {
  const diffView = useDiffView(scrollRef, diff);
  const wrapLines = useUi((s) => s.wrapLines);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [current, setCurrent] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = diff && open ? findMatches(diff, query, caseSensitive) : [];
  const bounded = matches.length > 0 ? current % matches.length : 0;

  useEffect(() => {
    setCurrent(0);
  }, [query, caseSensitive, diff]);

  let search: SearchRanges | undefined;
  if (open && matches.length > 0) {
    const map: SearchRanges = new Map();
    matches.forEach((m, i) => {
      const ranges = map.get(m.line) ?? [];
      ranges.push({ start: m.start, end: m.end, current: i === bounded });
      map.set(m.line, ranges);
    });
    search = map;
  }

  useEffect(() => {
    if (!open || matches.length === 0 || !diff) return;
    const el = scrollRef.current;
    if (!el) return;
    if (wrapLines) {
      const col = Number(el.querySelector('[data-wrap-col]')?.getAttribute('data-wrap-col'));
      if (!col) {
        requestAnimationFrame(() => {
          el.querySelector('[data-search-current="true"]')?.scrollIntoView({ block: 'center' });
        });
        return;
      }
      const flat = rows ?? buildFlatDiff(diff, diffView, chrome);
      const target = matches[bounded];
      let offset = 0;
      for (const row of flat) {
        const hit =
          row.kind === 'line'
            ? row.line === target.line
            : row.kind === 'pair' && (row.left === target.line || row.right === target.line);
        if (hit) break;
        offset += wrappedFlatRowHeight(row, col);
      }
      el.scrollTo({ top: Math.max(0, offset - el.clientHeight * 0.35) });
      return;
    }
    const target = matches[bounded];
    const flat = rows ?? buildFlatDiff(diff, diffView, chrome);
    let offset = 0;
    for (const row of flat) {
      const hit =
        row.kind === 'line'
          ? row.line === target.line
          : row.kind === 'pair' && (row.left === target.line || row.right === target.line);
      if (hit) break;
      offset += flatRowHeight(row);
    }
    el.scrollTo({ top: Math.max(0, offset - el.clientHeight * 0.35) });
    const revealHorizontally = () => {
      const mark = el.querySelector('[data-search-mark="current"]');
      const pane = mark?.closest('[data-diff-pane]');
      if (!mark || !pane) return;
      const panBy = panControllers.get(pane as HTMLElement);
      if (!panBy) return;
      const paneRect = pane.getBoundingClientRect();
      const markRect = mark.getBoundingClientRect();
      if (markRect.left < paneRect.left + 24 || markRect.right > paneRect.right - 24) {
        panBy(markRect.left - paneRect.left - paneRect.width * 0.3);
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(revealHorizontally));
  }, [open, matches, bounded, diff, diffView, wrapLines, rows, chrome, scrollRef]);

  useEffect(() => {
    if (!diff) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.select());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [diff]);

  const next = () => matches.length > 0 && setCurrent((c) => (c + 1) % matches.length);
  const prev = () =>
    matches.length > 0 && setCurrent((c) => (c - 1 + matches.length) % matches.length);
  const close = () => setOpen(false);

  const findBar = open ? (
    <div className="absolute right-6 top-2 z-30 flex items-center gap-1 rounded-shape border border-border bg-surface-overlay py-1 pl-2 pr-1 shadow-soft focus-within:border-accent-80 focus-within:ring-4 focus-within:ring-field-focus">
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) prev();
            else next();
          }
        }}
        placeholder="Find in diff…"
        autoFocus
        spellCheck={false}
        className="w-44 bg-transparent text-xs text-foreground outline-none placeholder:text-faint"
      />
      <span className="shrink-0 whitespace-nowrap px-1 text-[10px] tabular-nums text-muted">
        {query ? (matches.length > 0 ? `${bounded + 1} of ${matches.length}` : 'No results') : ''}
      </span>
      <Hint label="Match case">
        <ToggleButton
          pressed={caseSensitive}
          aria-label="Match case"
          className="size-6"
          onClick={() => setCaseSensitive((v) => !v)}
        >
          <CaseSensitive className="size-3.5" />
        </ToggleButton>
      </Hint>
      <Hint label={matches.length === 0 ? 'No matches' : 'Previous match (⇧↩)'}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Previous match"
          className="size-6"
          disabled={matches.length === 0}
          onClick={prev}
        >
          <ChevronUp className="size-3.5" />
        </Button>
      </Hint>
      <Hint label={matches.length === 0 ? 'No matches' : 'Next match (↩)'}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Next match"
          className="size-6"
          disabled={matches.length === 0}
          onClick={next}
        >
          <ChevronDown className="size-3.5" />
        </Button>
      </Hint>
      <Hint
        label={
          <span className="flex items-center gap-1">
            Close <Kbd>Esc</Kbd>
          </span>
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close search"
          className="size-6"
          onClick={close}
        >
          <X className="size-3.5" />
        </Button>
      </Hint>
    </div>
  ) : null;

  return { findBar, search };
}

export type { SearchRange, SearchRanges };
