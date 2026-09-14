import {
  type CommitInfo,
  firstParentChainFromHead,
  flatGraphRows,
  planGraphReorder,
  type RefInfo,
} from '@angkorgit/core';
import {
  Button,
  ContextMenu,
  cn,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  DropdownMenuTrigger,
  Hint,
  Input,
  PaneEmpty,
  Spinner,
} from '@angkorgit/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  ArchiveRestore,
  ArchiveX,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronUp,
  CircleMinus,
  Combine,
  Copy,
  Filter,
  FolderTree,
  GitBranchPlus,
  GitCommitHorizontal,
  GitMerge,
  Hand,
  ListOrdered,
  ListRestart,
  RotateCcw,
  Search,
  Settings2,
  Tag as TagIcon,
  Undo2,
  User,
  X,
} from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import { confirmDialog } from '@/components/confirm';
import { RelativeTimeColumnLabel } from '@/components/RelativeTime';
import { TagPlus } from '@/components/TagPlus';
import { ipc } from '@/core/ipc';
import { type UndoKind, useUndo } from '@/features/history/store';
import { type OperationContext, pushOperation } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { useShortcuts } from '@/shared/useShortcuts';
import {
  AUTHOR_COL_WIDTH,
  CommitRow,
  GraphTailDefs,
  GUTTER_GAP,
  gutterWidthFor,
  LANE_WIDTH,
  laneWidthFor,
  REF_COL_WIDTH,
  REORDER_HANDLE_WIDTH,
  ROW_HEIGHT,
} from './GraphRow';
import { nextGraphCursor } from './graphCursor';
import { useGraph } from './store';
import { WipRow } from './WipRow';

interface MenuState {
  x: number;
  y: number;
  commit: CommitInfo;
}

interface RefMenuState {
  x: number;
  y: number;
  ref: RefInfo;
}

const stashIndexOf = (ref: RefInfo) => Number(/\{(\d+)\}/.exec(ref.name)?.[1] ?? 0);

const PREVIEW_COLUMNS = {
  refs: false,
  author: false,
  message: true,
  hash: false,
  date: true,
} as const;

export function CommitGraph() {
  const repo = useRepo((s) => s.repo);
  const hasWip = useRepo((s) => (s.status?.files.length ?? 0) > 0);
  const busy = useRepo((s) => s.busy);
  const refresh = useRepo((s) => s.refresh);
  const worktrees = useRepo((s) => s.worktrees);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const unpushedOidList = useRepo((s) => s.unpushedOids);
  const rows = useGraph((s) => s.rows);
  const commits = useGraph((s) => s.commits);
  const maxLane = useGraph((s) => s.maxLane);
  const hasMore = useGraph((s) => s.hasMore);
  const loading = useGraph((s) => s.loading);
  const error = useGraph((s) => s.error);
  const filters = useGraph((s) => s.filters);
  const find = useGraph((s) => s.find);
  const locatedOid = useGraph((s) => s.locatedOid);
  const selectedOid = useGraph((s) => s.selectedOid);
  const selectedOids = useGraph((s) => s.selectedOids);
  const pendingScrollIndex = useGraph((s) => s.pendingScrollIndex);
  const loadMore = useGraph((s) => s.loadMore);
  const reload = useGraph((s) => s.reload);
  const setFilters = useGraph((s) => s.setFilters);
  const setFind = useGraph((s) => s.setFind);
  const stepFind = useGraph((s) => s.stepFind);
  const select = useGraph((s) => s.select);
  const toggleSelect = useGraph((s) => s.toggleSelect);
  const rangeSelect = useGraph((s) => s.rangeSelect);
  const clearPendingScroll = useGraph((s) => s.clearPendingScroll);
  const openDialog = useUi((s) => s.openDialog);
  const compact = useUi((s) => s.layout === 'preview');
  const storedColumns = useUi((s) => s.graphColumns);
  const storedTail = useUi((s) => s.graphTail);
  const reorderMode = useUi((s) => s.reorderMode);
  const setReorderMode = useUi((s) => s.setReorderMode);
  const graphColumns = compact ? PREVIEW_COLUMNS : storedColumns;
  const graphTail = compact ? false : storedTail;
  const displayColumns = reorderMode ? { ...graphColumns, date: true } : graphColumns;
  const displayRows = compact ? flatGraphRows(commits, 0, hasMore) : rows;
  const setGraphTail = useUi((s) => s.setGraphTail);
  const setGraphColumn = useUi((s) => s.setGraphColumn);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const listRef = useRef<HTMLDivElement>(null!);
  const listFocusRef = useRef<HTMLDivElement>(null!);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) setScrollMargin((prev) => (prev === el.offsetTop ? prev : el.offsetTop));
  });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [refMenu, setRefMenu] = useState<RefMenuState | null>(null);
  const [searchDraft, setSearchDraft] = useState(find?.text ?? '');
  const [authorDraft, setAuthorDraft] = useState(find?.author ?? '');
  const [draggingOid, setDraggingOid] = useState<string | null>(null);
  const [dropOid, setDropOid] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{
    oid: string;
    summary: string;
    shortOid: string;
    x: number;
    y: number;
    width: number;
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    oid: string;
    started: boolean;
    originX: number;
    originY: number;
    width: number;
    summary: string;
    shortOid: string;
    dropOid: string | null;
  } | null>(null);

  const path = repo?.path ?? '';
  const headOid = repo?.headOid ?? commits.find((c) => c.isHead)?.oid ?? '';
  const reorderChain = useMemo(() => {
    if (!reorderMode || !headOid) return new Set<string>();
    return new Set(firstParentChainFromHead(commits, headOid));
  }, [reorderMode, headOid, commits]);

  const finishReorderDrag = useCallback(
    (fromOid: string, toOid: string | null) => {
      setDraggingOid(null);
      setDropOid(null);
      setGhost(null);
      dragRef.current = null;
      if (!toOid || !headOid || fromOid === toOid) return;
      const plan = planGraphReorder(commits, headOid, fromOid, toOid);
      if (!plan.ok) {
        if (plan.reason !== 'unchanged') toast.error(plan.reason);
        return;
      }
      openDialog('interactiveRebase', {
        baseOid: plan.baseOid,
        orderOids: plan.orderOids,
      });
    },
    [commits, headOid, openDialog],
  );

  const onReorderPointerDown = useCallback(
    (e: ReactPointerEvent, oid: string) => {
      if (e.button !== 0 || e.shiftKey) return;
      const commit = commits.find((c) => c.oid === oid);
      if (!commit || !reorderChain.has(oid)) return;
      e.preventDefault();
      const row = (e.currentTarget as HTMLElement).closest('[data-graph-oid]');
      const width = row?.getBoundingClientRect().width ?? 320;
      dragRef.current = {
        oid,
        started: false,
        originX: e.clientX,
        originY: e.clientY,
        width,
        summary: commit.summary,
        shortOid: commit.shortOid.slice(0, 7),
        dropOid: null,
      };

      const onMove = (ev: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || drag.oid !== oid) return;
        const dx = ev.clientX - drag.originX;
        const dy = ev.clientY - drag.originY;
        if (!drag.started) {
          if (dx * dx + dy * dy < 25) return;
          drag.started = true;
          setDraggingOid(oid);
          setGhost({
            oid,
            summary: drag.summary,
            shortOid: drag.shortOid,
            x: ev.clientX,
            y: ev.clientY,
            width: drag.width,
          });
        } else {
          setGhost((g) => (g ? { ...g, x: ev.clientX, y: ev.clientY } : g));
        }

        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const target = el?.closest('[data-graph-oid]') as HTMLElement | null;
        const overOid = target?.dataset.graphOid ?? null;
        if (overOid && overOid !== oid && reorderChain.has(overOid)) {
          drag.dropOid = overOid;
          setDropOid(overOid);
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        const drag = dragRef.current;
        if (!drag || drag.oid !== oid) return;
        if (drag.started) {
          finishReorderDrag(oid, drag.dropOid);
        } else {
          dragRef.current = null;
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [commits, finishReorderDrag, reorderChain],
  );

  useEffect(() => {
    if (!reorderMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dragRef.current?.started || draggingOid) {
        e.preventDefault();
        setDraggingOid(null);
        setDropOid(null);
        setGhost(null);
        dragRef.current = null;
        return;
      }
      setReorderMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reorderMode, setReorderMode, draggingOid]);

  const graphFocusSeq = useUi((s) => s.graphFocusSeq);
  useEffect(() => {
    if (graphFocusSeq > 0) listFocusRef.current?.focus();
  }, [graphFocusSeq]);

  const worktreeBranches = useMemo(() => {
    const map = new Map<string, string>();
    for (const wt of worktrees) if (wt.branch && !wt.isCurrent) map.set(wt.branch, wt.name);
    return map;
  }, [worktrees]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
    scrollMargin,
    scrollPaddingStart: scrollMargin,
  });

  const items = virtualizer.getVirtualItems();
  useEffect(() => {
    const last = items[items.length - 1];
    if (last && last.index >= rows.length - 40 && hasMore && !loading && !error && path) {
      void loadMore(path);
    }
  }, [items, rows.length, hasMore, loading, error, path, loadMore]);

  useEffect(() => {
    const text = searchDraft.trim();
    const author = authorDraft.trim();
    const current = useGraph.getState().find;
    if ((current?.text ?? '') === text && (current?.author ?? '') === author) return;
    const timer = setTimeout(() => {
      void setFind(path, { text, author });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, authorDraft, path, setFind]);

  const onFindKeyDown =
    (draft: string, clear: () => void) => (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        if (!draft) return;
        e.preventDefault();
        clear();
        return;
      }
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const backwards = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey);
      void stepFind(path, backwards ? -1 : 1);
    };

  const matchOids = useMemo(() => new Set(find?.matches.map((m) => m.oid) ?? []), [find]);

  useEffect(() => {
    if (pendingScrollIndex === null || pendingScrollIndex >= rows.length) return;
    virtualizer.scrollToIndex(pendingScrollIndex, { align: 'center' });
    clearPendingScroll();
  }, [pendingScrollIndex, rows.length, virtualizer, clearPendingScroll]);

  const laneWidth = compact ? LANE_WIDTH : laneWidthFor(maxLane);
  const gutterWidth = compact ? gutterWidthFor(0, LANE_WIDTH) : gutterWidthFor(maxLane, laneWidth);
  const filtersActive = Boolean(filters.branch);

  const moveSelection = useCallback(
    (step: 1 | -1 | 'home' | 'end') => {
      const ui = useUi.getState();
      if (ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return;
      const focus = document.activeElement;
      if (focus?.closest('[aria-label="Commit files"], [aria-label="Changed files"]')) return;
      listFocusRef.current?.focus({ preventScroll: true });
      const next = nextGraphCursor(
        selectedOid,
        commits.map((c) => c.oid),
        step,
        hasWip,
      );
      if (!next) return;
      select(next.oid);
      if (next.index != null) virtualizer.scrollToIndex(next.index, { align: 'auto' });
    },
    [commits, selectedOid, select, virtualizer, hasWip],
  );

  const keyNav = useMemo(
    () => [
      { combo: 'arrowdown', handler: () => moveSelection(1) },
      { combo: 'arrowup', handler: () => moveSelection(-1) },
      { combo: 'home', handler: () => moveSelection('home') },
      { combo: 'end', handler: () => moveSelection('end') },
      {
        combo: 'arrowright',
        handler: () => {
          const ui = useUi.getState();
          if (ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return;
          ui.focusInspector();
        },
      },
      {
        combo: 'mod+f',
        handler: () => {
          const ui = useUi.getState();
          if (ui.fileView || ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile)
            return;
          searchInputRef.current?.select();
        },
      },
    ],
    [moveSelection],
  );
  useShortcuts(keyNav);

  const act = useCallback(
    async (
      label: string,
      op: () => Promise<unknown>,
      undoable?: { kind: UndoKind; extra?: Record<string, string> },
    ) => {
      if (busy) {
        toast.info(`${label} already in progress`);
        return;
      }
      try {
        const run = undoable
          ? () =>
              useUndo.getState().tracked({
                path,
                kind: undoable.kind,
                label,
                extra: undoable.extra,
                action: op,
                shouldRecord: (r) => {
                  const status = (r as { status?: string } | undefined)?.status;
                  return status === undefined || status === 'ok' || status === 'fast_forward';
                },
              })
          : op;
        const result = (await run()) as { status?: string; message?: string } | undefined;
        toastOutcome(result, `${label} done`);
        await refresh();
        await reload(path);
      } catch (error) {
        toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      }
    },
    [refresh, reload, path, busy],
  );

  const pushBranch = async (branch: string) => {
    const makeContext = (): OperationContext => ({
      path,
      branches,
      remotes,
      source: 'graph-commit-menu',
    });
    await pushOperation(makeContext(), { branch, label: `Push ${branch}` });
  };

  const aheadOf = (branch: string): number =>
    branches.find((b) => !b.isRemote && b.name === branch)?.ahead ?? 0;

  const onContextMenu = useCallback((event: React.MouseEvent, commit: CommitInfo) => {
    event.preventDefault();
    const stashRef = commit.refs.find((ref) => ref.kind === 'stash');
    if (stashRef) {
      setRefMenu({ x: event.clientX, y: event.clientY, ref: stashRef });
      return;
    }
    setMenu({ x: event.clientX, y: event.clientY, commit });
  }, []);

  const onRowSelect = useCallback(
    (oid: string, event: React.MouseEvent) => {
      if (event.shiftKey) rangeSelect(oid);
      else if (event.metaKey || event.ctrlKey) toggleSelect(oid);
      else select(oid);
    },
    [select, toggleSelect, rangeSelect],
  );

  const multiSelection = useMemo(() => {
    if (!menu || selectedOids.length < 2 || !selectedOids.includes(menu.commit.oid)) return null;
    const indices = selectedOids.map((oid) => commits.findIndex((c) => c.oid === oid));
    if (indices.some((i) => i < 0)) return null;
    if (indices.some((i) => commits[i].parents.length > 1)) return null;
    const min = Math.min(...indices);
    const max = Math.max(...indices);
    const baseOid = commits[max].parents[0];
    if (!baseOid) return null;
    return {
      baseOid,
      count: selectedOids.length,
      contiguous: max - min === selectedOids.length - 1,
    };
  }, [menu, selectedOids, commits]);

  const pickSelection = useMemo(() => {
    if (!menu || selectedOids.length < 2 || !selectedOids.includes(menu.commit.oid)) return null;
    const indices = selectedOids.map((oid) => commits.findIndex((c) => c.oid === oid));
    if (indices.some((i) => i < 0)) return null;
    if (indices.some((i) => commits[i].parents.length > 1)) return null;
    return [...indices].sort((a, b) => b - a).map((i) => commits[i].oid);
  }, [menu, selectedOids, commits]);

  const checkoutRef = useCallback(
    (ref: RefInfo) => {
      const held =
        ref.kind === 'localBranch'
          ? worktrees.find((w) => w.branch === ref.shorthand && !w.isCurrent)
          : undefined;
      if (held && !held.isMissing) {
        void useRepo
          .getState()
          .open(held.path)
          .catch((error) =>
            toast.error(
              `Could not open ${held.name}: ${(error as { message?: string }).message ?? error}`,
            ),
          );
        return;
      }
      void act(`Checkout ${ref.shorthand}`, () => ipc.checkout(path, ref.shorthand), {
        kind: 'checkout',
      });
    },
    [act, path, worktrees],
  );

  const onRefMenu = useCallback((event: React.MouseEvent, ref: RefInfo) => {
    setRefMenu({ x: event.clientX, y: event.clientY, ref });
  }, []);

  const resetToRemote = useCallback(
    (ref: RefInfo, commit: CommitInfo) => {
      const name = ref.shorthand.split('/').slice(1).join('/');
      const local = branches.find((b) => !b.isRemote && b.name === name);
      if (!local) return;
      const held = worktrees.find((w) => w.branch === name && !w.isCurrent);
      if (held) {
        toast.error(`${name} is checked out in worktree ${held.name} — reset it from there`);
        return;
      }
      const losing =
        local.upstream === ref.shorthand && local.ahead > 0
          ? ` ${local.ahead} commit${local.ahead === 1 ? '' : 's'} only on the local branch will be lost.`
          : '';
      void confirmDialog({
        title: 'Reset branch to its remote?',
        description: local.isHead
          ? `Hard reset to ${ref.shorthand} (${commit.shortOid}).${losing} Uncommitted changes are discarded and cannot be recovered.`
          : `This branch is not checked out. It is checked out first, then hard reset to ${ref.shorthand} (${commit.shortOid}).${losing} Uncommitted changes are discarded and cannot be recovered.`,
        path: name,
        confirmLabel: 'Reset branch',
        destructive: true,
      }).then(async (ok) => {
        if (!ok) return;
        if (!local.isHead) {
          try {
            await useUndo.getState().tracked({
              path,
              kind: 'checkout',
              label: `Checkout ${name}`,
              action: () => ipc.checkout(path, name),
            });
          } catch (error) {
            toast.error(
              `Checkout ${name} failed: ${(error as { message?: string }).message ?? error}`,
            );
            return;
          }
        }
        await act(`Reset ${name} to ${ref.shorthand}`, () => ipc.reset(path, commit.oid, 'hard'), {
          kind: 'reset',
        });
      });
    },
    [act, branches, path, worktrees],
  );

  const localBranchNames = useMemo(
    () => new Set(branches.filter((b) => !b.isRemote && b.ahead > 0).map((b) => b.name)),
    [branches],
  );

  const unpushedOids = useMemo(() => new Set(unpushedOidList), [unpushedOidList]);
  const showUnpushedSlot = unpushedOids.size > 0;

  return (
    <section className="relative flex h-full flex-col bg-background" aria-label="Commit history">
      {!compact && <GraphTailDefs />}
      <div className="flex h-10 shrink-0 items-center gap-2 overflow-hidden border-b border-border-subtle bg-surface px-3">
        <div className="relative min-w-0 w-64 shrink">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input
            ref={searchInputRef}
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            onKeyDown={onFindKeyDown(searchDraft, () => setSearchDraft(''))}
            placeholder="Search commits…"
            className="h-7 pl-8 text-xs"
          />
        </div>
        {find &&
          (find.loading && find.matches.length === 0 ? (
            <Spinner className="size-3.5 text-faint" />
          ) : find.matches.length === 0 ? (
            <span className="text-xs text-danger">No matches</span>
          ) : (
            <span
              className="flex items-center gap-0.5 rounded-md border border-border-subtle bg-surface-raised/60 px-1"
              aria-label={`Match ${find.active + 1} of ${find.matches.length}${find.truncated ? ' or more' : ''}`}
            >
              <Hint label="Previous match (Shift+Enter)">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-5 w-5"
                  aria-label="Previous match"
                  onClick={() => void stepFind(path, -1)}
                >
                  <ChevronUp className="size-3.5" />
                </Button>
              </Hint>
              <span className="whitespace-nowrap px-1 text-[10px] font-medium tabular-nums text-muted">
                {find.active + 1} of {find.matches.length}
                {find.truncated ? '+' : ''}
              </span>
              <Hint label="Next match (Enter)">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-5 w-5"
                  aria-label="Next match"
                  onClick={() => void stepFind(path, 1)}
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </Hint>
            </span>
          ))}
        <div className="relative min-w-0 w-44 shrink">
          <User className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input
            value={authorDraft}
            onChange={(e) => setAuthorDraft(e.target.value)}
            onKeyDown={onFindKeyDown(authorDraft, () => setAuthorDraft(''))}
            placeholder="Find author…"
            className="h-7 pl-8 text-xs"
          />
        </div>
        {filters.branch && (
          <span className="flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs text-primary">
            <Filter className="size-3" />
            {filters.branch}
            <button
              aria-label="Clear branch filter"
              onClick={() => setFilters(path, { branch: '' })}
            >
              <X className="size-3" />
            </button>
          </span>
        )}
        {selectedOids.length >= 2 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const sorted = selectedOids
                .map((oid) => commits.find((c) => c.oid === oid))
                .filter((c): c is CommitInfo => c !== undefined);
              if (sorted.length >= 2) {
                const oldest = sorted[sorted.length - 1];
                const newest = sorted[0];
                useUi.getState().openRangeDiff({
                  fromOid: oldest.oid,
                  toOid: newest.oid,
                  fromLabel: oldest.shortOid,
                  toLabel: newest.shortOid,
                });
              }
            }}
          >
            <Combine className="size-3.5" />
            View {selectedOids.length} commits diff
          </Button>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-2 text-xs text-faint">
          {loading && <Spinner className="size-3.5 shrink-0" />}
          <span className="min-w-0 truncate whitespace-nowrap">
            {commits.length.toLocaleString()}
            {hasMore ? '+' : ''} commit{commits.length === 1 && !hasMore ? '' : 's'}
          </span>
          <Hint
            label={
              reorderMode
                ? 'Exit reorder mode (Esc)'
                : 'Reorder commits — drag the handle on the date column'
            }
          >
            <Button
              variant={reorderMode ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label={reorderMode ? 'Exit reorder mode' : 'Enter reorder mode'}
              aria-pressed={reorderMode}
              onClick={() => setReorderMode(!reorderMode)}
            >
              <Hand className="size-3.5" />
            </Button>
          </Hint>
          {!compact && (
            <DropdownMenu>
              <Hint label="Graph display">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Graph display options">
                    <Settings2 className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Show in graph</DropdownMenuLabel>
                {(
                  [
                    ['refs', 'Branches'],
                    ['message', 'Commit message'],
                    ['author', 'Author'],
                    ['hash', 'Hash'],
                    ['date', 'Date'],
                  ] as const
                ).map(([key, label]) => (
                  <DropdownMenuCheckboxItem
                    key={key}
                    checked={graphColumns[key]}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(checked) => setGraphColumn(key, checked === true)}
                  >
                    {label}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuCheckboxItem
                  checked={graphTail}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(checked) => setGraphTail(checked === true)}
                >
                  Lane color band
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={listFocusRef}
          tabIndex={0}
          role="table"
          aria-label="Commits"
          className="peer flex h-full min-h-0 flex-col rounded-md focus-visible:outline-none"
          onPointerDown={() => listFocusRef.current?.focus({ preventScroll: true })}
        >
          <div
            className={cn(
              'flex h-6 shrink-0 select-none items-center gap-2 border-b border-border-subtle bg-surface pr-4 text-[10px] font-semibold uppercase tracking-wide text-faint',
              graphColumns.refs ? 'pl-1' : 'pl-4',
            )}
            aria-hidden
          >
            {graphColumns.refs && (
              <span className="-mr-2 shrink-0 truncate" style={{ width: REF_COL_WIDTH }}>
                Branch
              </span>
            )}
            <span
              className="shrink-0 truncate"
              style={{ width: gutterWidth, marginRight: GUTTER_GAP }}
            >
              {compact ? null : 'Graph'}
            </span>
            {graphColumns.message && <span className="min-w-0 flex-1 truncate">Message</span>}
            {showUnpushedSlot && <span className="w-4 shrink-0" />}
            {graphColumns.author && (
              <span className="shrink-0 truncate" style={{ width: AUTHOR_COL_WIDTH }}>
                Author
              </span>
            )}
            {graphColumns.hash && (
              <span
                className={cn('w-14 shrink-0', graphColumns.message ? 'text-right' : 'text-left')}
              >
                Hash
              </span>
            )}
            {displayColumns.date &&
              (reorderMode ? (
                <span
                  className="flex shrink-0 items-center justify-center text-[10px] font-semibold uppercase tracking-wide text-faint"
                  style={{ width: REORDER_HANDLE_WIDTH }}
                >
                  Move
                </span>
              ) : (
                <RelativeTimeColumnLabel className="text-[11px] text-faint">
                  <span className="text-[10px] font-semibold uppercase tracking-wide">Date</span>
                </RelativeTimeColumnLabel>
              ))}
            {!graphColumns.message && <span className="min-w-0 flex-1" />}
          </div>
          <div
            ref={scrollRef}
            className="relative min-h-0 flex-1 overflow-y-auto scroll-pt-9 outline-none"
          >
            <WipRow gutterWidth={gutterWidth} showRefs={graphColumns.refs} />
            {rows.length === 0 && !loading ? (
              error ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-danger">
                  <span className="[overflow-wrap:anywhere]">
                    Could not load the history: {error}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => void reload(path)}>
                    Retry
                  </Button>
                </div>
              ) : (
                <PaneEmpty
                  icon={filtersActive ? <Filter /> : <GitCommitHorizontal />}
                  title={filtersActive ? 'No matching commits' : 'No commits yet'}
                  description={
                    filtersActive
                      ? 'Nothing on the graph matches these filters.'
                      : 'The first commit will appear here.'
                  }
                >
                  {filtersActive ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setFilters(path, { branch: '' })}
                    >
                      Clear filters
                    </Button>
                  ) : null}
                </PaneEmpty>
              )
            ) : (
              <div
                ref={listRef}
                className="relative"
                style={{ height: virtualizer.getTotalSize() }}
              >
                {items.map((item) => {
                  const row = displayRows[item.index];
                  const commit = commits[item.index];
                  if (!row || !commit) return null;
                  return (
                    <div
                      key={commit.oid}
                      className={cn(
                        locatedOid === commit.oid
                          ? 'animate-locate rounded-md bg-primary/10 shadow-[inset_3px_0_0_hsl(var(--primary))]'
                          : matchOids.has(commit.oid) &&
                              'shadow-[inset_2px_0_0_hsl(var(--primary)/0.45)]',
                      )}
                      data-search-match={
                        matchOids.has(commit.oid)
                          ? locatedOid === commit.oid
                            ? 'active'
                            : 'true'
                          : undefined
                      }
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: item.size,
                        transform: `translateY(${item.start - scrollMargin}px)`,
                      }}
                    >
                      <CommitRow
                        commit={commit}
                        row={row}
                        gutterWidth={gutterWidth}
                        selected={selectedOid === commit.oid || selectedOids.includes(commit.oid)}
                        laneWidth={laneWidth}
                        columns={displayColumns}
                        showTail={graphTail}
                        showUnpushedSlot={showUnpushedSlot}
                        unpushed={unpushedOids.has(commit.oid)}
                        worktrees={worktreeBranches}
                        resettableBranches={localBranchNames}
                        onSelect={onRowSelect}
                        onContextMenu={onContextMenu}
                        onCheckoutRef={checkoutRef}
                        onRefMenu={onRefMenu}
                        onResetToRemote={resetToRemote}
                        reorderMode={reorderMode}
                        canReorder={reorderChain.has(commit.oid)}
                        reorderDragging={draggingOid === commit.oid}
                        reorderInsertBefore={dropOid === commit.oid}
                        onReorderPointerDown={onReorderPointerDown}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {ghost &&
              createPortal(
                <div
                  aria-hidden
                  className="pointer-events-none fixed z-[200] flex h-8 items-center gap-2 rounded-md border border-border bg-surface-raised px-3 text-sm shadow-soft"
                  style={{
                    left: ghost.x + 8,
                    top: ghost.y + 12,
                    width: Math.min(ghost.width, 420),
                  }}
                >
                  <span className="shrink-0 font-mono text-[11px] text-faint">
                    {ghost.shortOid}
                  </span>
                  <span className="min-w-0 truncate">{ghost.summary || '(no message)'}</span>
                </div>,
                document.body,
              )}
            {error && rows.length > 0 && !loading && (
              <div className="flex items-center justify-center gap-2 px-3 py-2 text-xs text-danger">
                <span className="[overflow-wrap:anywhere]">
                  Could not load more commits: {error}
                </span>
                <button
                  className="shrink-0 underline underline-offset-2"
                  onClick={() => void reload(path)}
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-30 rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-primary/40"
        />
      </div>

      {refMenu && (
        <ContextMenu x={refMenu.x} y={refMenu.y} onClose={() => setRefMenu(null)}>
          <DropdownMenuSubject className={refMenu.ref.kind === 'stash' ? undefined : 'font-mono'}>
            {refMenu.ref.shorthand}
          </DropdownMenuSubject>
          {refMenu.ref.kind === 'stash' && (
            <>
              <DropdownMenuItem
                onClick={() =>
                  void act('Apply stash', () => ipc.stashApply(path, stashIndexOf(refMenu.ref)))
                }
              >
                <Archive /> Apply stash (keep it)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act('Pop stash', () => ipc.stashPop(path, stashIndexOf(refMenu.ref)))
                }
              >
                <ArchiveRestore /> Pop stash
              </DropdownMenuItem>
              <DropdownMenuItem
                destructive
                onClick={() => {
                  const ref = refMenu.ref;
                  void confirmDialog({
                    title: 'Drop this stash?',
                    description: 'The stashed changes are deleted and cannot be recovered.',
                    path: ref.shorthand,
                    confirmLabel: 'Drop stash',
                    destructive: true,
                  }).then((ok) => {
                    if (ok) void act('Drop stash', () => ipc.stashDrop(path, stashIndexOf(ref)));
                  });
                }}
              >
                <ArchiveX /> Drop stash…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {refMenu.ref.kind !== 'tag' && refMenu.ref.kind !== 'stash' && (
            <>
              <DropdownMenuItem onClick={() => checkoutRef(refMenu.ref)}>
                <Check /> Checkout {refMenu.ref.shorthand}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act(
                    `Merge ${refMenu.ref.shorthand}`,
                    () => ipc.merge(path, refMenu.ref.shorthand, true),
                    {
                      kind: 'merge',
                      extra: { branch: refMenu.ref.shorthand },
                    },
                  )
                }
              >
                <GitMerge /> Merge into current branch
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act(
                    `Rebase onto ${refMenu.ref.shorthand}`,
                    () => ipc.rebase(path, refMenu.ref.shorthand),
                    {
                      kind: 'rebase',
                    },
                  )
                }
              >
                <ListRestart /> Rebase current branch onto this
              </DropdownMenuItem>
              {refMenu.ref.kind === 'localBranch' && (
                <>
                  <DropdownMenuItem
                    onClick={() =>
                      void act(`Pull ${refMenu.ref.shorthand}`, () =>
                        ipc.pullBranch(path, refMenu.ref.shorthand),
                      )
                    }
                  >
                    <ArrowDownToLine /> Pull
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void pushBranch(refMenu.ref.shorthand)}>
                    <ArrowUpFromLine /> Push
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard.writeText(refMenu.ref.shorthand);
              toast.success('Name copied');
            }}
          >
            <Copy /> Copy name
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <CommitMenuLabel shortOid={menu.commit.shortOid} summary={menu.commit.summary} />
          <DropdownMenuItem
            onClick={() =>
              void act(
                `Checkout ${menu.commit.shortOid}`,
                () => ipc.checkoutDetached(path, menu.commit.oid),
                { kind: 'checkout' },
              )
            }
          >
            <Check /> Checkout commit (detached)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog('createBranch', menu.commit.oid)}>
            <GitBranchPlus /> Create branch here…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog('createTag', menu.commit.oid)}>
            <TagPlus /> Create tag here…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog('createWorktree', { oid: menu.commit.oid })}>
            <FolderTree /> New worktree from here…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {menu.commit.refs.some((ref) => ref.kind === 'localBranch') && (
            <>
              {menu.commit.refs
                .filter((ref) => ref.kind === 'localBranch')
                .map((ref) => (
                  <DropdownMenuItem key={ref.name} onClick={() => void pushBranch(ref.shorthand)}>
                    <ArrowUpFromLine />
                    <span className="max-w-64 truncate">Push {ref.shorthand}</span>
                    {aheadOf(ref.shorthand) > 0 && (
                      <span className="ml-auto pl-3 text-[11px] tabular-nums text-muted">
                        ↑{aheadOf(ref.shorthand)}
                      </span>
                    )}
                  </DropdownMenuItem>
                ))}
              <DropdownMenuSeparator />
            </>
          )}
          {pickSelection ? (
            <DropdownMenuItem onClick={() => openDialog('cherryPick', { oids: pickSelection })}>
              <ListRestart /> Cherry-pick {pickSelection.length} commits onto current branch…
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => openDialog('cherryPick', menu.commit.oid)}>
              <ListRestart /> Cherry-pick onto current branch…
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() =>
              void act(`Revert ${menu.commit.shortOid}`, () => ipc.revert(path, menu.commit.oid), {
                kind: 'revert',
              })
            }
          >
            <Undo2 /> Revert commit
          </DropdownMenuItem>
          {multiSelection?.contiguous && (
            <DropdownMenuItem
              onClick={() =>
                openDialog('interactiveRebase', {
                  baseOid: multiSelection.baseOid,
                  squashOids: selectedOids,
                })
              }
            >
              <Combine /> Squash {multiSelection.count} commits
            </DropdownMenuItem>
          )}
          {multiSelection && (
            <DropdownMenuItem
              destructive
              onClick={() =>
                openDialog('interactiveRebase', {
                  baseOid: multiSelection.baseOid,
                  dropOids: selectedOids,
                })
              }
            >
              <CircleMinus /> Drop {multiSelection.count} commits
            </DropdownMenuItem>
          )}
          {!menu.commit.isHead && (
            <DropdownMenuItem onClick={() => openDialog('interactiveRebase', menu.commit.oid)}>
              <ListOrdered /> Interactively rebase onto here…
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              void act(
                `Soft reset to ${menu.commit.shortOid}`,
                () => ipc.reset(path, menu.commit.oid, 'soft'),
                { kind: 'reset' },
              )
            }
          >
            <RotateCcw /> Reset here (soft)
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void act(
                `Mixed reset to ${menu.commit.shortOid}`,
                () => ipc.reset(path, menu.commit.oid, 'mixed'),
                { kind: 'reset' },
              )
            }
          >
            <RotateCcw /> Reset here (mixed)
          </DropdownMenuItem>
          <DropdownMenuItem
            destructive
            onClick={() => {
              void confirmDialog({
                title: `Hard reset to ${menu.commit.shortOid}?`,
                description:
                  'HEAD, the index and your working tree will all move to this commit. Uncommitted work is discarded and cannot be recovered.',
                confirmLabel: 'Hard reset',
                destructive: true,
              }).then((ok) => {
                if (ok)
                  void act(
                    `Hard reset to ${menu.commit.shortOid}`,
                    () => ipc.reset(path, menu.commit.oid, 'hard'),
                    {
                      kind: 'reset',
                    },
                  );
              });
            }}
          >
            <RotateCcw /> Reset here (hard)
          </DropdownMenuItem>
          <CopyCommitHashItem oid={menu.commit.oid} />
        </ContextMenu>
      )}
    </section>
  );
}
