import {
  type CommitInfo,
  filterSelectionToChain,
  firstParentChainFromHead,
  flatGraphRows,
  planGraphReorder,
  rangeSelectOnChain,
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
  PaneEmpty,
  PaneHeader,
  Spinner,
  ToggleButton,
} from '@angkorgit/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  ArchiveRestore,
  ArchiveX,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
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
  Settings2,
  Undo2,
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
import { CommitDragGhost } from './CommitDragGhost';
import { GraphFindBar } from './GraphFindBar';
import { nextGraphCursor } from './graphCursor';
import {
  AUTHOR_COL_WIDTH,
  CommitRow,
  COMPACT_GUTTER_GAP,
  COMPACT_GUTTER_WIDTH,
  GraphTailDefs,
  GUTTER_GAP,
  gutterWidthFor,
  LANE_WIDTH,
  laneWidthFor,
  REF_COL_WIDTH,
  REORDER_HANDLE_WIDTH,
  ROW_HEIGHT,
} from './GraphRow';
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
  const historyTotal = useGraph((s) => s.total);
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
  const setHintsSuspended = useUi((s) => s.setHintsSuspended);
  const graphColumns = compact ? PREVIEW_COLUMNS : storedColumns;
  const graphTail = compact ? false : storedTail;
  const displayColumns = reorderMode ? { ...graphColumns, date: true } : graphColumns;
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
  const [draggingOid, setDraggingOid] = useState<string | null>(null);
  const [dragOids, setDragOids] = useState<string[]>([]);
  const [ghost, setGhost] = useState<{
    summary: string;
    shortOid: string;
    count: number;
    tip: string | null;
    x: number;
    y: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    oid: string;
    mode: 'squash' | 'before' | 'after';
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    primaryOid: string;
    oids: string[];
    started: boolean;
    originX: number;
    originY: number;
    summary: string;
    shortOid: string;
    drop: { oid: string; mode: 'squash' | 'before' | 'after' } | null;
  } | null>(null);

  const path = repo?.path ?? '';
  const headOid = repo?.headOid ?? commits.find((c) => c.isHead)?.oid ?? '';
  const reorderChainList = useMemo(() => {
    if (!reorderMode || !headOid) return [] as string[];
    return firstParentChainFromHead(commits, headOid);
  }, [reorderMode, headOid, commits]);
  const reorderChain = useMemo(() => new Set(reorderChainList), [reorderChainList]);

  const reorderSelectionSnapshot = useRef<{
    selectedOid: string | null;
    selectedOids: string[];
  } | null>(null);

  const applyGraphSelection = useCallback((selectedOid: string | null, selectedOids: string[]) => {
    useGraph.setState({ selectedOid, selectedOids, locatedOid: null });
    useGraph.getState().flushInspector();
  }, []);

  const clearReorderDrag = useCallback(() => {
    setDraggingOid(null);
    setDragOids([]);
    setHintsSuspended(false);
    setGhost(null);
    setDropTarget(null);
    dragRef.current = null;
  }, [setHintsSuspended]);

  const enterReorderMode = useCallback(() => {
    const g = useGraph.getState();
    const tip = headOid || g.commits.find((c) => c.isHead)?.oid || '';
    const chain = tip ? firstParentChainFromHead(g.commits, tip) : [];
    reorderSelectionSnapshot.current = {
      selectedOid: g.selectedOid,
      selectedOids: [...g.selectedOids],
    };
    const next = filterSelectionToChain(g.selectedOid, g.selectedOids, chain);
    applyGraphSelection(next.selectedOid, next.selectedOids);
    setReorderMode(true);
  }, [applyGraphSelection, headOid, setReorderMode]);

  const exitReorderMode = useCallback(() => {
    clearReorderDrag();
    const snap = reorderSelectionSnapshot.current;
    reorderSelectionSnapshot.current = null;
    if (snap) applyGraphSelection(snap.selectedOid, snap.selectedOids);
    setReorderMode(false);
  }, [applyGraphSelection, clearReorderDrag, setReorderMode]);

  const toggleReorderMode = useCallback(() => {
    if (reorderMode) exitReorderMode();
    else enterReorderMode();
  }, [enterReorderMode, exitReorderMode, reorderMode]);

  const listCommits = commits;
  const listRows = compact ? flatGraphRows(commits, 0, hasMore) : rows;

  const finishReorderDrag = useCallback(
    async (drag: NonNullable<typeof dragRef.current>) => {
      const drop = drag.drop;
      clearReorderDrag();
      if (!drop) {
        toast.info('Reorder cancelled');
        return;
      }
      if (!path || !headOid) return;

      if (drop.mode === 'squash') {
        if (drag.oids.includes(drop.oid)) return;
        const toSquashOids = drag.oids.filter((id) => id !== drop.oid);
        const squashOids = [...toSquashOids, drop.oid];
        const indices = squashOids.map((oid) => commits.findIndex((c) => c.oid === oid));
        if (indices.some((i) => i < 0)) return;
        if (indices.some((i) => commits[i].parents.length > 1)) {
          toast.error('Cannot squash across a merge commit');
          return;
        }
        const max = Math.max(...indices);
        const baseOid = commits[max].parents[0];
        if (!baseOid) {
          toast.error('Cannot squash from the root commit');
          return;
        }
        openDialog('squashCommits', {
          baseOid,
          squashOntoOid: drop.oid,
          toSquashOids,
        });
        return;
      }

      const chain = firstParentChainFromHead(commits, headOid);
      const targetIdx = chain.indexOf(drop.oid);
      if (targetIdx < 0) return;
      // newest-first: "before" = toward tip (smaller index), "after" = older (larger index).
      const toOid =
        drop.mode === 'before'
          ? drop.oid
          : targetIdx + 1 < chain.length
            ? chain[targetIdx + 1]
            : drop.oid;

      const fromOid = drag.primaryOid;
      if (fromOid === toOid) return;
      const plan = planGraphReorder(commits, headOid, fromOid, toOid);
      if (!plan.ok) {
        if (plan.reason !== 'unchanged') toast.error(plan.reason);
        return;
      }
      const todo = plan.orderOids.map((oid) => ({ oid, action: 'pick' as const }));
      try {
        await useUndo.getState().tracked({
          path,
          kind: 'rebase',
          label: 'reorder commits',
          action: () => ipc.rebaseInteractive(path, plan.baseOid, todo),
        });
        toast.success('Commits reordered');
        await useRepo.getState().refresh();
        await useGraph.getState().reload(path);
      } catch (error) {
        toast.error(`Reorder failed: ${(error as { message?: string }).message ?? error}`);
      }
    },
    [clearReorderDrag, commits, headOid, openDialog, path],
  );

  const onReorderPointerDown = useCallback(
    (e: ReactPointerEvent, oid: string) => {
      if (e.button !== 0 || e.shiftKey) return;
      if (!reorderChain.has(oid) || !headOid) return;
      e.preventDefault();
      const commit = commits.find((c) => c.oid === oid);
      if (!commit) return;
      setHintsSuspended(true);

      const selected =
        selectedOids.includes(oid) && selectedOids.length > 1
          ? selectedOids.filter((id) => reorderChain.has(id))
          : [oid];
      const oids = selected.length > 0 ? selected : [oid];

      dragRef.current = {
        primaryOid: oid,
        oids,
        started: false,
        originX: e.clientX,
        originY: e.clientY,
        summary: commit.summary,
        shortOid: commit.shortOid.slice(0, 7),
        drop: null,
      };

      const resolveDrop = (
        overOid: string,
        clientY: number,
        rowTop: number,
        rowHeight: number,
      ): { oid: string; mode: 'squash' | 'before' | 'after' } | null => {
        if (!reorderChain.has(overOid)) return null;
        if (oids.includes(overOid) && oids.length === 1 && overOid === oid) return null;
        const y = clientY - rowTop;
        const edge = Math.min(10, rowHeight * 0.3);
        if (y <= edge) return { oid: overOid, mode: 'before' };
        if (y >= rowHeight - edge) return { oid: overOid, mode: 'after' };
        if (oids.includes(overOid)) return null;
        return { oid: overOid, mode: 'squash' };
      };

      const tipFor = (drop: { oid: string; mode: 'squash' | 'before' | 'after' } | null) => {
        if (!drop) return null;
        if (drop.mode === 'squash') return `Squash ${oids.length + 1} commits`;
        return oids.length === 1 ? 'Move commit here' : `Move ${oids.length} commits here`;
      };

      const onMove = (ev: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || drag.primaryOid !== oid) return;
        const dx = ev.clientX - drag.originX;
        const dy = ev.clientY - drag.originY;
        if (!drag.started) {
          if (dx * dx + dy * dy < 25) return;
          drag.started = true;
          setDraggingOid(oid);
          setDragOids(oids);
          setGhost({
            summary: drag.summary,
            shortOid: drag.shortOid,
            count: oids.length,
            tip: null,
            x: ev.clientX,
            y: ev.clientY,
          });
        }

        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const target = el?.closest('[data-graph-oid]') as HTMLElement | null;
        const overOid = target?.dataset.graphOid;
        let drop: typeof drag.drop = null;
        if (overOid && target) {
          const rect = target.getBoundingClientRect();
          drop = resolveDrop(overOid, ev.clientY, rect.top, rect.height);
        }
        drag.drop = drop;
        setDropTarget(drop);
        setGhost({
          summary: drag.summary,
          shortOid: drag.shortOid,
          count: oids.length,
          tip: tipFor(drop),
          x: ev.clientX,
          y: ev.clientY,
        });
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        window.removeEventListener('contextmenu', onCancel, true);
        window.removeEventListener('pointerdown', onSecondaryDown, true);
      };

      const onCancel = (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
        cleanup();
        clearReorderDrag();
      };

      // Right-click mid-drag = cancel (and swallow any row/ref context menu).
      const onSecondaryDown = (ev: PointerEvent) => {
        if (ev.button !== 2) return;
        onCancel(ev);
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.button !== 0) return;
        cleanup();
        const drag = dragRef.current;
        if (!drag || drag.primaryOid !== oid) return;
        if (drag.started) {
          void finishReorderDrag(drag);
        } else {
          setHintsSuspended(false);
          dragRef.current = null;
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      window.addEventListener('contextmenu', onCancel, true);
      window.addEventListener('pointerdown', onSecondaryDown, true);
    },
    [
      clearReorderDrag,
      commits,
      finishReorderDrag,
      headOid,
      reorderChain,
      selectedOids,
      setHintsSuspended,
    ],
  );

  useEffect(() => {
    if (!reorderMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dragRef.current?.started || draggingOid) {
        e.preventDefault();
        clearReorderDrag();
        return;
      }
      exitReorderMode();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reorderMode, exitReorderMode, draggingOid, clearReorderDrag]);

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
    count: listRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
    scrollMargin,
    scrollPaddingStart: scrollMargin,
  });

  const items = virtualizer.getVirtualItems();
  useEffect(() => {
    const last = items[items.length - 1];
    if (last && last.index >= listRows.length - 40 && hasMore && !loading && !error && path) {
      void loadMore(path);
    }
  }, [items, listRows.length, hasMore, loading, error, path, loadMore]);

  const matchOids = useMemo(() => new Set(find?.matches.map((m) => m.oid) ?? []), [find]);
  const findRestricts = Boolean(find && (find.text || find.author));
  const findAuthors = useMemo(() => {
    const map = new Map<string, { name: string; email: string; lastCommitTime: number }>();
    for (const c of commits) {
      const key = `${c.author.email.toLowerCase()}\0${c.author.name.toLowerCase()}`;
      // commits are newest-first — first hit is this author's latest commit.
      if (!map.has(key)) {
        map.set(key, {
          name: c.author.name,
          email: c.author.email,
          lastCommitTime: c.author.time,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.lastCommitTime - a.lastCommitTime);
  }, [commits]);

  const onFindQueryChange = (query: { text: string; author: string }) => {
    const current = useGraph.getState().find;
    if ((current?.text ?? '') === query.text && (current?.author ?? '') === query.author) return;
    void setFind(path, query);
  };

  useEffect(() => {
    if (pendingScrollIndex === null || pendingScrollIndex >= rows.length) return;
    virtualizer.scrollToIndex(pendingScrollIndex, { align: 'center' });
    clearPendingScroll();
  }, [pendingScrollIndex, rows.length, virtualizer, clearPendingScroll]);

  const laneWidth = compact ? LANE_WIDTH : laneWidthFor(maxLane);
  const gutterWidth = compact ? COMPACT_GUTTER_WIDTH : gutterWidthFor(maxLane, laneWidth);
  const gutterGap = compact ? COMPACT_GUTTER_GAP : GUTTER_GAP;
  const filtersActive = Boolean(filters.branch);

  const moveSelection = useCallback(
    (step: 1 | -1 | 'home' | 'end') => {
      const ui = useUi.getState();
      if (ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return;
      const focus = document.activeElement;
      if (focus?.closest('[aria-label="Commit files"], [aria-label="Changed files"]')) return;
      listFocusRef.current?.focus({ preventScroll: true });
      const g = useGraph.getState();
      const find = g.find;
      const findRestricts = Boolean(find && (find.text || find.author));
      const next = nextGraphCursor(
        g.selectedOid,
        g.commits.map((c) => c.oid),
        step,
        (useRepo.getState().status?.files.length ?? 0) > 0,
        findRestricts ? new Set(find!.matches.map((m) => m.oid)) : null,
      );
      if (!next) return;
      g.select(next.oid, 'idle');
      if (next.index != null) virtualizer.scrollToIndex(next.index, { align: 'auto' });
    },
    [virtualizer],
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
          useGraph.getState().flushInspector();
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
      if (reorderMode) {
        if (!reorderChain.has(oid)) {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          select(oid);
          return;
        }
        if (event.shiftKey) {
          const range = rangeSelectOnChain(useGraph.getState().selectedOid, oid, reorderChainList);
          if (range) applyGraphSelection(oid, range);
          return;
        }
        if (event.metaKey || event.ctrlKey) {
          toggleSelect(oid);
          return;
        }
        select(oid);
        return;
      }
      if (event.shiftKey) rangeSelect(oid);
      else if (event.metaKey || event.ctrlKey) toggleSelect(oid);
      else select(oid);
    },
    [
      applyGraphSelection,
      rangeSelect,
      reorderChain,
      reorderChainList,
      reorderMode,
      select,
      toggleSelect,
    ],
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
      <PaneHeader className="overflow-hidden">
        <GraphFindBar
          find={find}
          authors={findAuthors}
          inputRef={searchInputRef}
          onQueryChange={onFindQueryChange}
          onStep={(delta) => void stepFind(path, delta)}
        />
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
          <Hint
            label={
              reorderMode
                ? 'Exit reorder mode (Esc)'
                : 'Reorder commits — drag the handle on the date column'
            }
          >
            <span
              className="flex shrink-0 items-center justify-end"
              style={{ width: REORDER_HANDLE_WIDTH }}
            >
              <ToggleButton
                pressed={reorderMode}
                aria-label={reorderMode ? 'Exit reorder mode' : 'Enter reorder mode'}
                onClick={() => toggleReorderMode()}
              >
                <Hand className="size-3.5" />
              </ToggleButton>
            </span>
          </Hint>
        </div>
      </PaneHeader>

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
              'flex h-6 shrink-0 select-none items-center gap-2 border-b border-border-subtle bg-surface pr-3 text-[10px] font-semibold uppercase tracking-wide text-faint',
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
              style={{ width: gutterWidth, marginRight: gutterGap }}
            >
              {compact ? null : 'Graph'}
            </span>
            {graphColumns.message && (
              <span className="min-w-0 flex-1 truncate">
                Message
                {(historyTotal != null || commits.length > 0) && (
                  <span className="ml-1 font-normal normal-case tracking-normal">
                    (
                    {historyTotal != null
                      ? historyTotal.toLocaleString()
                      : `${commits.length.toLocaleString()}${hasMore ? '+' : ''}`}
                    )
                  </span>
                )}
              </span>
            )}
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
                  className="flex shrink-0 items-center justify-end tracking-normal"
                  style={{ width: REORDER_HANDLE_WIDTH }}
                >
                  Move
                </span>
              ) : compact ? (
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-faint">
                  Date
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
            <WipRow
              gutterWidth={gutterWidth}
              gutterGap={gutterGap}
              showRefs={graphColumns.refs}
              trailingWidth={
                displayColumns.date ? (reorderMode ? REORDER_HANDLE_WIDTH : undefined) : undefined
              }
            />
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
                  const row = listRows[item.index];
                  const commit = listCommits[item.index];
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
                        gutterGap={gutterGap}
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
                        reorderDragging={dragOids.includes(commit.oid)}
                        reorderInsertBefore={
                          dropTarget?.oid === commit.oid && dropTarget.mode === 'before'
                        }
                        reorderInsertAfter={
                          dropTarget?.oid === commit.oid && dropTarget.mode === 'after'
                        }
                        reorderSquashTarget={
                          dropTarget?.oid === commit.oid && dropTarget.mode === 'squash'
                        }
                        findDisabled={findRestricts && !matchOids.has(commit.oid)}
                        equalDateWidth={!compact}
                        onReorderPointerDown={onReorderPointerDown}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {ghost &&
              createPortal(
                <CommitDragGhost
                  summary={ghost.summary}
                  shortOid={ghost.shortOid}
                  count={ghost.count}
                  tip={ghost.tip}
                  x={ghost.x}
                  y={ghost.y}
                />,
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
