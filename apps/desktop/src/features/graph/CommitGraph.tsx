import {
  type CommitInfo,
  filterSelectionToChain,
  firstParentChainFromHead,
  joinCommitMessage,
  planGraphReorder,
  type RefInfo,
  rangeSelectOnChain,
} from '@bayon/core';
import {
  Button,
  Checkbox,
  ContextMenu,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  Hint,
  InputClearButton,
  Kbd,
  menuItemClass,
  PaneEmpty,
  PaneHeader,
  ToggleButton,
} from '@bayon/design-system';
import { Popover, PopoverContent, PopoverTrigger } from '@bayon/design-system/popover';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  ArchiveRestore,
  ArchiveX,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  CircleMinus,
  Cloud,
  Combine,
  Copy,
  FastForward,
  Filter,
  FolderTree,
  GitBranch,
  GitBranchPlus,
  GitCommitHorizontal,
  GitFork,
  GitMerge,
  Hand,
  ListOrdered,
  ListRestart,
  Locate,
  MessageCircleDashedCheck,
  RefreshCw,
  RotateCcw,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import {
  lazy,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import type { ConfirmOptions } from '@/components/confirm';
import { RelativeTime } from '@/components/RelativeTime';
import { ScrollView } from '@/components/ScrollView';
import { TagPlus } from '@/components/TagPlus';
import { ipc } from '@/core/ipc';
import { openRewordCommitBox } from '@/features/commit/openCommitBox';
import { checkoutBranchWithChanges } from '@/features/repository/branchSwitch';
import type { OperationContext } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { fileViewFollowMode } from '@/features/ui/fileViewFollow';
import { useUi } from '@/features/ui/store';
import { whenIdle } from '@/shared/idle';
import { copyToClipboard } from '@/shared/opFeedback';
import { graphActionAnnounces, toastOutcome } from '@/shared/toastOutcome';
import { useShortcuts } from '@/shared/useShortcuts';
import { modKey } from '@/shared/utils';
import {
  AUTHOR_COL_WIDTH,
  CommitRow,
  contentInsetFor,
  GRAPH_ROW_INSET_CLASS,
  gutterWidthFor,
  laneWidthFor,
  REORDER_HANDLE_WIDTH,
  ROW_HEIGHT,
} from './GraphRow';
import { nextGraphCursor } from './graphCursor';
import { AUTO_SCOPE, useGraph } from './store';

const graphScopeRowClass = cn(menuItemClass, 'w-full');

const GraphFindBar = lazy(() =>
  import('./GraphFindBar').then((m) => ({ default: m.GraphFindBar })),
);
const CommitDragGhost = lazy(() =>
  import('./CommitDragGhost').then((m) => ({ default: m.CommitDragGhost })),
);

function confirmDialog(options: ConfirmOptions) {
  return import('@/components/confirm').then((m) => m.confirmDialog(options));
}

interface MenuState {
  x: number;
  y: number;
  commit: CommitInfo;
}

interface RefMenuState {
  x: number;
  y: number;
  ref: RefInfo;
  commit: CommitInfo;
}

const stashIndexOf = (ref: RefInfo) => Number(/\{(\d+)\}/.exec(ref.name)?.[1] ?? 0);

/** Void git commands resolve to `undefined`. Graph actions need an outcome to toast. */
function settled(op: () => Promise<unknown>): Promise<{ status: 'ok' }> {
  return op().then(() => ({ status: 'ok' }));
}

const PREVIEW_COLUMNS = {
  author: false,
  message: true,
  hash: false,
  date: true,
} as const;

export function CommitGraph() {
  // Compiler caches getVirtualItems() on the stable virtualizer — first window never scrolls.
  'use no memo';
  const repo = useRepo((s) => s.repo);
  const busy = useRepo((s) => s.busy);
  const refresh = useRepo((s) => s.refresh);
  const worktrees = useRepo((s) => s.worktrees);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const unpushedOidList = useRepo((s) => s.unpushedOids);
  const commits = useGraph((s) => s.commits);
  const listRows = useGraph((s) => s.rows);
  const maxLane = useGraph((s) => s.maxLane);
  const hasMore = useGraph((s) => s.hasMore);
  const historyTotal = useGraph((s) => s.total);
  const loading = useGraph((s) => s.loading);
  const error = useGraph((s) => s.error);
  const scope = useGraph((s) => s.scope);
  const find = useGraph((s) => s.find);
  const locatedOid = useGraph((s) => s.locatedOid);
  const selectedOid = useGraph((s) => s.selectedOid);
  const selectedOids = useGraph((s) => s.selectedOids);
  const pendingScrollIndex = useGraph((s) => s.pendingScrollIndex);
  const loadMore = useGraph((s) => s.loadMore);
  const reload = useGraph((s) => s.reload);
  const setScope = useGraph((s) => s.setScope);
  const setFind = useGraph((s) => s.setFind);
  const stepFind = useGraph((s) => s.stepFind);
  const select = useGraph((s) => s.select);
  const toggleSelect = useGraph((s) => s.toggleSelect);
  const rangeSelect = useGraph((s) => s.rangeSelect);
  const clearPendingScroll = useGraph((s) => s.clearPendingScroll);
  const openDialog = useUi((s) => s.openDialog);
  const reorderMode = useUi((s) => s.reorderMode);
  const showIncomingChanges = useUi((s) => s.showIncomingChanges);
  const setReorderMode = useUi((s) => s.setReorderMode);
  const setHintsSuspended = useUi((s) => s.setHintsSuspended);
  const graphColumns = PREVIEW_COLUMNS;
  const authorAsAvatar = useUi((s) => s.graphAuthorMode) === 'avatar';
  const displayColumns = reorderMode ? { ...graphColumns, date: true } : graphColumns;
  const scrollRef = useRef<HTMLDivElement>(null!);
  const listRef = useRef<HTMLDivElement>(null!);
  const listFocusRef = useRef<HTMLDivElement>(null!);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [branchFilter, setBranchFilter] = useState('');
  const [graphMenuCursor, setGraphMenuCursor] = useState(0);
  const branchFilterRef = useRef<HTMLInputElement>(null);
  const activeGraphMenuRow = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) setScrollMargin((prev) => (prev === el.offsetTop ? prev : el.offsetTop));
  });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [refMenu, setRefMenu] = useState<RefMenuState | null>(null);
  const [refMenuFf, setRefMenuFf] = useState<boolean | null>(null);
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

  // Tip Frame paints the list first. Find and Hover warm after that frame.
  useEffect(
    () =>
      whenIdle(() => {
        void import('./GraphFindBar');
        void import('./CommitHoverCard');
      }),
    [],
  );

  const refMenuSource =
    refMenu && (refMenu.ref.kind === 'localBranch' || refMenu.ref.kind === 'remoteBranch')
      ? refMenu.ref.shorthand
      : null;
  useEffect(() => {
    setRefMenuFf(null);
    if (!refMenuSource) return;
    const head = useRepo.getState().repo?.headBranch;
    if (!head || head === refMenuSource) {
      setRefMenuFf(false);
      return;
    }
    let cancelled = false;
    void ipc
      .mergeCanFastForward(path, head, refMenuSource)
      .then((ok) => !cancelled && setRefMenuFf(ok))
      .catch(() => !cancelled && setRefMenuFf(false));
    return () => {
      cancelled = true;
    };
  }, [path, refMenuSource]);
  const reorderChainList = (() => {
    if (!reorderMode || !headOid) return [] as string[];
    return firstParentChainFromHead(commits, headOid);
  })();
  const reorderChain = new Set(reorderChainList);

  const reorderSelectionSnapshot = useRef<{
    selectedOid: string | null;
    selectedOids: string[];
  } | null>(null);

  const applyGraphSelection = (selectedOid: string | null, selectedOids: string[]) => {
    useGraph.getState().setSelection(selectedOid, selectedOids, 'now');
  };

  const clearReorderDrag = () => {
    setDraggingOid(null);
    setDragOids([]);
    setHintsSuspended(false);
    setGhost(null);
    setDropTarget(null);
    dragRef.current = null;
  };

  const enterReorderMode = () => {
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
  };

  const exitReorderMode = () => {
    clearReorderDrag();
    const snap = reorderSelectionSnapshot.current;
    reorderSelectionSnapshot.current = null;
    if (snap) applyGraphSelection(snap.selectedOid, snap.selectedOids);
    setReorderMode(false);
  };

  const toggleReorderMode = () => {
    if (reorderMode) exitReorderMode();
    else enterReorderMode();
  };

  const listCommits = commits;

  const finishReorderDrag = async (drag: NonNullable<typeof dragRef.current>) => {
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
      await ipc.rebaseInteractive(path, plan.baseOid, todo);
      toast.success('Commits reordered');
      await useRepo.getState().refresh();
      await useGraph.getState().reload(path);
    } catch (error) {
      toast.error(`Reorder failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const onReorderPointerDown = (e: ReactPointerEvent, oid: string) => {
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
  };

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

  const worktreeBranches = (() => {
    const map = new Map<string, string>();
    for (const wt of worktrees) if (wt.branch && !wt.isCurrent) map.set(wt.branch, wt.name);
    return map;
  })();

  const virtualizer = useVirtualizer({
    count: historyTotal ?? listRows.length,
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

  const matchOids = new Set(find?.matches.map((m) => m.oid) ?? []);
  const findRestricts = Boolean(find && (find.text || find.author));
  const findAuthors = (() => {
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
  })();

  const onFindQueryChange = (query: { text: string; author: string }) => {
    const current = useGraph.getState().find;
    if ((current?.text ?? '') === query.text && (current?.author ?? '') === query.author) return;
    void setFind(path, query);
  };

  useEffect(() => {
    if (pendingScrollIndex === null || pendingScrollIndex >= listRows.length) return;
    virtualizer.scrollToIndex(pendingScrollIndex, { align: 'center' });
    clearPendingScroll();
  }, [pendingScrollIndex, listRows.length, virtualizer, clearPendingScroll]);

  const laneWidth = laneWidthFor(maxLane);
  const gutterWidth = gutterWidthFor(maxLane, laneWidth);
  const scopeLabel =
    scope.kind === 'all'
      ? 'All branches'
      : scope.kind === 'refs'
        ? scope.names.length === 1
          ? scope.names[0]
          : `${scope.names.length} branches`
        : (repo?.headBranch ?? 'HEAD');
  const graphScopeMode =
    scope.kind === 'all' ? 'All branches' : scope.kind === 'refs' ? scopeLabel : 'Current branch';
  const branchQuery = branchFilter.trim().toLowerCase();
  const branchMatches = (name: string) => !branchQuery || name.toLowerCase().includes(branchQuery);
  const graphMenuLocals = branches
    .filter((branch) => !branch.isRemote)
    .sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name));
  const graphMenuRemotes = branches
    .filter((branch) => branch.isRemote)
    .sort((a, b) => a.name.localeCompare(b.name));
  const visibleGraphLocals = graphMenuLocals.filter((branch) => branchMatches(branch.name));
  const visibleGraphRemotes = graphMenuRemotes.filter((branch) => branchMatches(branch.name));
  const pickedBranches = scope.kind === 'refs' ? scope.names : [];
  const graphMenuRows: Array<
    { kind: 'incoming' | 'current' | 'all' | 'head' | 'refresh' } | { kind: 'branch'; name: string }
  > = [
    { kind: 'incoming' },
    { kind: 'current' },
    { kind: 'all' },
    ...visibleGraphLocals.map((branch) => ({ kind: 'branch' as const, name: branch.name })),
    ...visibleGraphRemotes.map((branch) => ({ kind: 'branch' as const, name: branch.name })),
  ];
  if (headOid) graphMenuRows.push({ kind: 'head' });
  if (path && !busy) graphMenuRows.push({ kind: 'refresh' });
  const menuCursor =
    graphMenuRows.length === 0 ? 0 : Math.min(graphMenuCursor, graphMenuRows.length - 1);
  const branchRowStart = 3;
  const actionRowStart = branchRowStart + visibleGraphLocals.length + visibleGraphRemotes.length;
  const togglePickedBranch = (name: string, checked: boolean) => {
    if (!path) return;
    const names = checked
      ? pickedBranches.includes(name)
        ? pickedBranches
        : [...pickedBranches, name]
      : pickedBranches.filter((item) => item !== name);
    setScope(path, names.length === 0 ? AUTO_SCOPE : { kind: 'refs', names });
  };
  const activateGraphMenuRow = (row: (typeof graphMenuRows)[number] | undefined) => {
    if (!row) return;
    if (row.kind === 'incoming') {
      useUi.getState().setShowIncomingChanges(!showIncomingChanges);
      if (scope.kind === 'auto' && path) void reload(path);
      return;
    }
    if (row.kind === 'current') {
      if (path && scope.kind !== 'auto') setScope(path, AUTO_SCOPE);
      return;
    }
    if (row.kind === 'all') {
      if (path && scope.kind !== 'all') setScope(path, { kind: 'all' });
      return;
    }
    if (row.kind === 'branch') {
      togglePickedBranch(row.name, !pickedBranches.includes(row.name));
      return;
    }
    if (row.kind === 'head') scrollToHead();
    else refreshGraph();
  };
  const onGraphMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (graphMenuRows.length === 0) return;
    const inField = event.target instanceof HTMLInputElement;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const dir = event.key === 'ArrowDown' ? 1 : -1;
      setGraphMenuCursor((menuCursor + dir + graphMenuRows.length) % graphMenuRows.length);
      return;
    }
    if (event.key === ' ' && inField) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activateGraphMenuRow(graphMenuRows[menuCursor]);
  };
  const graphMenuRowProps = (index: number) => ({
    id: `graph-scope-row-${index}`,
    role: 'option' as const,
    'aria-selected': index === menuCursor,
    className: graphScopeRowClass,
    'data-highlighted': index === menuCursor ? true : undefined,
    onPointerEnter: () => setGraphMenuCursor(index),
    ref: (node: HTMLElement | null) => {
      if (index === menuCursor) activeGraphMenuRow.current = node;
    },
  });
  useEffect(() => {
    activeGraphMenuRow.current?.scrollIntoView({ block: 'nearest' });
  }, [menuCursor, branchFilter]);
  const headerInset = contentInsetFor(0, laneWidth);

  const moveSelection = (step: 1 | -1 | 'home' | 'end') => {
    const ui = useUi.getState();
    if (ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return false;
    const g = useGraph.getState();
    const find = g.find;
    const findRestricts = Boolean(find && (find.text || find.author));
    const oids = g.commits.map((c) => c.oid);
    const selectable = findRestricts ? new Set(find!.matches.map((m) => m.oid)) : null;
    const next = nextGraphCursor(g.selectedOid, oids, step, selectable);
    if (!next) return false;
    const further =
      step === 'home' || step === 'end' ? null : nextGraphCursor(next.oid, oids, step, selectable);
    g.select(next.oid, fileViewFollowMode(further != null));
    virtualizer.scrollToIndex(next.index, { align: 'auto' });
    return true;
  };

  const onGraphKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      moveSelection(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      moveSelection(event.key === 'Home' ? 'home' : 'end');
    }
  };

  useShortcuts([
    {
      combo: 'mod+f',
      handler: () => {
        const ui = useUi.getState();
        if (ui.fileView || ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile)
          return;
        searchInputRef.current?.select();
      },
    },
  ]);

  const act = async (label: string, op: () => Promise<unknown>) => {
    if (busy) {
      toast.info(`${label} already in progress`);
      return;
    }
    try {
      const result = (await op()) as { status?: string; message?: string } | false | undefined;
      if (!graphActionAnnounces(result)) return;
      toastOutcome(result, `${label} done`);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      await refresh();
      await reload(path);
    }
  };

  const pushBranch = async (branch: string) => {
    const makeContext = (): OperationContext => ({
      path,
      branches,
      remotes,
      source: 'graph-commit-menu',
    });
    const { pushOperation } = await import('@/features/repository/operations');
    await pushOperation(makeContext(), { branch, label: `Push ${branch}` });
  };

  const aheadOf = (branch: string): number =>
    branches.find((b) => !b.isRemote && b.name === branch)?.ahead ?? 0;

  const onContextMenu = (event: React.MouseEvent, commit: CommitInfo) => {
    event.preventDefault();
    const stashRef = commit.refs.find((ref) => ref.kind === 'stash');
    if (stashRef) {
      setRefMenu({ x: event.clientX, y: event.clientY, ref: stashRef, commit });
      return;
    }
    setMenu({ x: event.clientX, y: event.clientY, commit });
  };

  const onRowSelect = (oid: string, event: React.MouseEvent) => {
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
  };

  const multiSelection = (() => {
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
  })();

  const pickSelection = (() => {
    if (!menu || selectedOids.length < 2 || !selectedOids.includes(menu.commit.oid)) return null;
    const indices = selectedOids.map((oid) => commits.findIndex((c) => c.oid === oid));
    if (indices.some((i) => i < 0)) return null;
    if (indices.some((i) => commits[i].parents.length > 1)) return null;
    return [...indices].sort((a, b) => b - a).map((i) => commits[i].oid);
  })();

  const checkoutRef = (ref: RefInfo) => {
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
    void act(`Checkout ${ref.shorthand}`, () => checkoutBranchWithChanges(path, ref.shorthand));
  };

  const onRefMenu = (event: React.MouseEvent, ref: RefInfo, commit: CommitInfo) => {
    setRefMenu({ x: event.clientX, y: event.clientY, ref, commit });
  };

  const resetToRemote = (ref: RefInfo, commit: CommitInfo) => {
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
          await ipc.checkout(path, name);
        } catch (error) {
          toast.error(
            `Checkout ${name} failed: ${(error as { message?: string }).message ?? error}`,
          );
          return;
        }
      }
      await act(`Reset ${name} to ${ref.shorthand}`, () =>
        settled(() => ipc.reset(path, commit.oid, 'hard')),
      );
    });
  };

  const unpushedOids = new Set(unpushedOidList);

  const scrollToHead = () => {
    if (!path || !headOid) return;
    void useGraph.getState().revealCommit(path, headOid);
  };

  const refreshGraph = () => {
    if (!path) return;
    void refresh().then(() => {
      if (useRepo.getState().repo?.path === path) void reload(path);
    });
  };

  return (
    <section
      data-graph-lanes
      className="flex h-full flex-col bg-transparent"
      aria-label="Commit history"
    >
      <PaneHeader className="overflow-hidden">
        <Suspense fallback={<div className="h-7 min-w-0 flex-1" aria-hidden />}>
          <GraphFindBar
            find={find}
            authors={findAuthors}
            inputRef={searchInputRef}
            onQueryChange={onFindQueryChange}
            onStep={(delta) => void stepFind(path, delta)}
          />
        </Suspense>
        {/* Default scope is the current branch — the title bar already names it. */}
        {scope.kind === 'refs' && (
          <span className="flex shrink-0 items-center gap-1 rounded-pill border border-accent-40 bg-accent-10 px-2 py-0.5 text-xs text-primary">
            <Filter className="size-3" />
            <span className="max-w-[10rem] truncate">{scopeLabel}</span>
            <button
              type="button"
              aria-label="Show the current branch on the graph"
              className="rounded-shape-sm p-0.5 focus-visible:bg-accent-20 focus-visible:outline-none focus-visible:ring-0"
              onClick={() => setScope(path, AUTO_SCOPE)}
            >
              <X className="size-3" />
            </button>
          </span>
        )}
        {selectedOids.length >= 2 && (
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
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
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <Popover
            onOpenChange={(open) => {
              if (!open) return;
              setBranchFilter('');
              setGraphMenuCursor(0);
            }}
          >
            <Hint label={graphScopeMode}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-0.5 px-1.5"
                  aria-label="Graph actions"
                >
                  {scope.kind === 'all' ? (
                    <GitFork className="size-3.5 text-primary" />
                  ) : (
                    <GitBranch className="size-3.5" />
                  )}
                  <ChevronDown className="size-3 text-faint" />
                </Button>
              </PopoverTrigger>
            </Hint>
            <PopoverContent
              align="start"
              side="bottom"
              className="flex w-80 flex-col overflow-hidden p-0"
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                branchFilterRef.current?.focus();
              }}
              onEscapeKeyDown={(event) => {
                if (branchFilter === '') return;
                event.preventDefault();
                setBranchFilter('');
              }}
              onKeyDown={onGraphMenuKeyDown}
            >
              <div className="border-b border-border px-[var(--menu-pad)] py-[var(--menu-item-pad-y)]">
                <div className="truncate text-[length:var(--menu-font)] font-medium text-foreground">
                  Graph scope
                </div>
                <div className="truncate text-xs text-menu-label">{graphScopeMode}</div>
              </div>
              <div className="flex min-h-0 flex-col overflow-hidden">
                <div className="order-2 border-t border-border p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
                    <input
                      ref={branchFilterRef}
                      role="combobox"
                      aria-expanded
                      aria-controls="graph-scope-list"
                      aria-activedescendant={`graph-scope-row-${menuCursor}`}
                      aria-autocomplete="list"
                      value={branchFilter}
                      onChange={(event) => setBranchFilter(event.target.value)}
                      placeholder="Filter branches…"
                      aria-label="Filter branches"
                      className={cn(
                        'h-7 w-full rounded-shape border border-field-border bg-field-bg pl-8 text-xs text-foreground shadow-raised outline-none placeholder:text-faint',
                        branchFilter && 'pr-7',
                      )}
                    />
                    {branchFilter ? (
                      <InputClearButton
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2"
                        onClick={() => {
                          setBranchFilter('');
                          branchFilterRef.current?.focus();
                        }}
                      />
                    ) : null}
                  </div>
                </div>
                <div
                  id="graph-scope-list"
                  role="listbox"
                  aria-label="Graph scope"
                  className="contents"
                >
                  <div className="order-1 p-[var(--menu-pad)]">
                    <Hint
                      side="right"
                      triggerClassName="flex w-full"
                      label="Upstream and base commits. Off walks only the checked-out branch."
                    >
                      <label {...graphMenuRowProps(0)}>
                        <Checkbox
                          tabIndex={-1}
                          checked={showIncomingChanges}
                          onCheckedChange={(checked) => {
                            useUi.getState().setShowIncomingChanges(checked === true);
                            if (scope.kind === 'auto' && path) void reload(path);
                          }}
                          aria-label="Incoming changes"
                        />
                        <span className="min-w-0 flex-1 truncate text-left">Incoming changes</span>
                      </label>
                    </Hint>
                    <Hint
                      side="right"
                      triggerClassName="flex w-full"
                      label="Checked-out branch. Incoming changes adds the upstream and the base."
                    >
                      <label {...graphMenuRowProps(1)}>
                        <Checkbox
                          tabIndex={-1}
                          checked={scope.kind === 'auto'}
                          onCheckedChange={(checked) => {
                            if (checked === true && path) setScope(path, AUTO_SCOPE);
                          }}
                          aria-label="Current branch"
                        />
                        <span className="min-w-0 flex-1 truncate text-left">Current branch</span>
                      </label>
                    </Hint>
                    <Hint
                      side="right"
                      triggerClassName="flex w-full"
                      label="Every branch, tag, and stash."
                    >
                      <label {...graphMenuRowProps(2)}>
                        <Checkbox
                          tabIndex={-1}
                          checked={scope.kind === 'all'}
                          onCheckedChange={(checked) => {
                            if (checked === true && path) setScope(path, { kind: 'all' });
                          }}
                          aria-label="All branches"
                        />
                        <span className="min-w-0 flex-1 truncate text-left">All branches</span>
                      </label>
                    </Hint>
                  </div>
                  <ScrollView topFlush className="order-3 max-h-72 border-t border-border">
                    <div className="p-[var(--menu-pad)]">
                      {visibleGraphLocals.length === 0 && visibleGraphRemotes.length === 0 ? (
                        <div className="px-3 py-6 text-center text-xs text-faint">
                          No branches match “{branchFilter.trim()}”.
                        </div>
                      ) : (
                        <>
                          {visibleGraphLocals.map((branch, index) => (
                            <label key={branch.name} {...graphMenuRowProps(branchRowStart + index)}>
                              <Checkbox
                                tabIndex={-1}
                                checked={pickedBranches.includes(branch.name)}
                                onCheckedChange={(checked) =>
                                  togglePickedBranch(branch.name, checked === true)
                                }
                                aria-label={branch.name}
                              />
                              <span className="min-w-0 flex-1 truncate text-left font-mono">
                                {branch.name}
                              </span>
                              <RelativeTime
                                time={branch.targetTime}
                                className="shrink-0 text-[10px] tabular-nums text-faint"
                              />
                            </label>
                          ))}
                          {visibleGraphRemotes.map((branch, index) => (
                            <label
                              key={`remote:${branch.name}`}
                              {...graphMenuRowProps(
                                branchRowStart + visibleGraphLocals.length + index,
                              )}
                            >
                              <Checkbox
                                tabIndex={-1}
                                checked={pickedBranches.includes(branch.name)}
                                onCheckedChange={(checked) =>
                                  togglePickedBranch(branch.name, checked === true)
                                }
                                aria-label={branch.name}
                              />
                              <Cloud className="shrink-0 text-muted" />
                              <span className="min-w-0 flex-1 truncate text-left font-mono">
                                {branch.name}
                              </span>
                              <RelativeTime
                                time={branch.targetTime}
                                className="shrink-0 text-[10px] tabular-nums text-faint"
                              />
                            </label>
                          ))}
                        </>
                      )}
                    </div>
                  </ScrollView>
                  <div className="order-4 border-t border-border p-[var(--menu-pad)]">
                    <button
                      type="button"
                      {...(headOid
                        ? graphMenuRowProps(actionRowStart)
                        : { className: graphScopeRowClass })}
                      className={cn(graphScopeRowClass, 'disabled:opacity-disabled')}
                      disabled={!headOid}
                      onClick={scrollToHead}
                    >
                      <Locate />
                      <span className="min-w-0 flex-1 truncate text-left">Scroll to HEAD</span>
                    </button>
                    <button
                      type="button"
                      {...(path && !busy
                        ? graphMenuRowProps(actionRowStart + (headOid ? 1 : 0))
                        : { className: graphScopeRowClass })}
                      className={cn(graphScopeRowClass, 'disabled:opacity-disabled')}
                      disabled={!path || Boolean(busy)}
                      onClick={refreshGraph}
                    >
                      <RefreshCw />
                      <span className="min-w-0 flex-1 truncate text-left">Refresh</span>
                      <span className="ml-auto flex items-center gap-0.5">
                        <Kbd className="h-4 min-w-4 px-1 text-[10px] font-normal">{modKey()}</Kbd>
                        <Kbd className="h-4 min-w-4 px-1 text-[10px] font-normal">R</Kbd>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
          <Hint
            label={
              reorderMode
                ? 'Exit reorder mode (Esc)'
                : 'Reorder commits — drag the handle on the date column'
            }
          >
            <ToggleButton
              pressed={reorderMode}
              aria-label={reorderMode ? 'Exit reorder mode' : 'Enter reorder mode'}
              onClick={() => toggleReorderMode()}
            >
              <Hand className="size-3.5" />
            </ToggleButton>
          </Hint>
        </div>
      </PaneHeader>

      <div
        ref={listFocusRef}
        tabIndex={0}
        role="table"
        aria-label="Commits"
        data-focus-ring
        className="flex min-h-0 flex-1 flex-col rounded-shape outline-none"
        onKeyDown={onGraphKeyDown}
        onPointerDown={() => listFocusRef.current?.focus({ preventScroll: true })}
      >
        <div
          className={cn(
            'flex h-6 shrink-0 select-none items-center gap-2 border-b border-border-subtle bg-surface text-[10px] font-semibold uppercase tracking-wide text-faint',
            GRAPH_ROW_INSET_CLASS,
          )}
          role="button"
          tabIndex={0}
          aria-label="Clear commit selection"
          onClick={() => useGraph.getState().select(null)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            useGraph.getState().select(null);
          }}
        >
          <span className="shrink-0 truncate" style={{ width: headerInset }} />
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
          {graphColumns.author && !authorAsAvatar && (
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
            ) : (
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-faint">
                Date
              </span>
            ))}
          {!graphColumns.message && <span className="min-w-0 flex-1" />}
        </div>
        <ScrollView
          ref={scrollRef}
          // The Date/Move column-header bar sits directly above, filling the top edge.
          topFlush
          className="graph-scroll min-h-0 flex-1 scroll-pt-9 outline-none"
        >
          {commits.length === 0 && !loading ? (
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
                column
                icon={scope.kind === 'all' ? <GitCommitHorizontal /> : <Filter />}
                title={scope.kind === 'all' ? 'No commits yet' : 'No matching commits'}
                description={
                  scope.kind === 'all'
                    ? 'The first commit will appear here.'
                    : `Nothing on ${scopeLabel} to show.`
                }
              >
                {scope.kind === 'all' ? null : (
                  <Button variant="ghost" size="sm" onClick={() => setScope(path, { kind: 'all' })}>
                    Show all branches
                  </Button>
                )}
              </PaneEmpty>
            )
          ) : (
            <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
              {items.map((item) => {
                const row = listRows[item.index];
                const commit = listCommits[item.index];
                if (!row || !commit) return null;
                return (
                  <div
                    key={commit.oid}
                    className={cn(
                      'overflow-visible',
                      locatedOid === commit.oid
                        ? 'animate-locate rounded-shape bg-accent-10 shadow-locate'
                        : matchOids.has(commit.oid) && 'shadow-locate-quiet',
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
                      showTail={false}
                      unpushed={unpushedOids.has(commit.oid)}
                      worktrees={worktreeBranches}
                      onSelect={onRowSelect}
                      onContextMenu={onContextMenu}
                      onCompareRef={(ref, commit) => {
                        const toOid = repo?.headOid;
                        if (!toOid || commit.oid === toOid) return;
                        useUi.getState().openRangeDiff({
                          fromOid: commit.oid,
                          toOid,
                          fromLabel: ref.shorthand,
                          toLabel: repo?.headBranch ?? 'HEAD',
                        });
                      }}
                      onRefMenu={onRefMenu}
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
                      equalDateWidth={false}
                      onReorderPointerDown={onReorderPointerDown}
                    />
                  </div>
                );
              })}
            </div>
          )}
          {ghost &&
            createPortal(
              <Suspense fallback={null}>
                <CommitDragGhost
                  summary={ghost.summary}
                  shortOid={ghost.shortOid}
                  count={ghost.count}
                  tip={ghost.tip}
                  x={ghost.x}
                  y={ghost.y}
                />
              </Suspense>,
              document.body,
            )}
          {error && commits.length > 0 && !loading && (
            <div className="flex items-center justify-center gap-2 px-3 py-2 text-xs text-danger">
              <span className="[overflow-wrap:anywhere]">Could not load more commits: {error}</span>
              <button
                type="button"
                className="shrink-0 rounded-shape-sm px-1 underline underline-offset-2"
                onClick={() => void reload(path)}
              >
                Retry
              </button>
            </div>
          )}
        </ScrollView>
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
                  void act('Apply stash', () =>
                    settled(() => ipc.stashApply(path, stashIndexOf(refMenu.ref))),
                  )
                }
              >
                <Archive /> Apply stash (keep it)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act('Pop stash', () =>
                    settled(() => ipc.stashPop(path, stashIndexOf(refMenu.ref))),
                  )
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
                    if (ok)
                      void act('Drop stash', () =>
                        settled(() => ipc.stashDrop(path, stashIndexOf(ref))),
                      );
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
              {refMenu.ref.kind === 'remoteBranch' &&
                branches.some(
                  (b) =>
                    !b.isRemote && b.name === refMenu.ref.shorthand.split('/').slice(1).join('/'),
                ) && (
                  <DropdownMenuItem onClick={() => resetToRemote(refMenu.ref, refMenu.commit)}>
                    <RotateCcw /> Reset local branch to this
                  </DropdownMenuItem>
                )}
              <DropdownMenuItem
                onClick={() =>
                  void act(`Merge ${refMenu.ref.shorthand}`, () =>
                    ipc.merge(path, refMenu.ref.shorthand, true),
                  )
                }
              >
                <GitMerge /> Merge into current branch
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={refMenuFf !== true}
                onClick={() =>
                  void act(`Fast-forward to ${refMenu.ref.shorthand}`, () =>
                    ipc.merge(path, refMenu.ref.shorthand, false),
                  )
                }
              >
                <FastForward /> Fast-forward current to this
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act(`Squash merge ${refMenu.ref.shorthand}`, () =>
                    ipc.squashMerge(path, refMenu.ref.shorthand),
                  )
                }
              >
                <GitMerge /> Squash and merge into current branch
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act(`Rebase onto ${refMenu.ref.shorthand}`, () =>
                    ipc.rebase(path, refMenu.ref.shorthand),
                  )
                }
              >
                <ListRestart /> Rebase current branch onto this
              </DropdownMenuItem>
              {refMenu.ref.kind === 'localBranch' && (
                <>
                  <DropdownMenuItem
                    onClick={() =>
                      void act(`Pull ${refMenu.ref.shorthand}`, async () => {
                        const { runRepositoryNetworkOperation } = await import(
                          '@/features/repository/operations'
                        );
                        return runRepositoryNetworkOperation(
                          path,
                          `Pull ${refMenu.ref.shorthand}`,
                          () => ipc.pullBranch(path, refMenu.ref.shorthand),
                        );
                      })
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
              void copyToClipboard(refMenu.ref.shorthand, 'Name copied');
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
              void act(`Checkout ${menu.commit.shortOid}`, () =>
                settled(() => ipc.checkoutDetached(path, menu.commit.oid)),
              )
            }
          >
            <Check /> Checkout commit (detached)
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!unpushedOids.has(menu.commit.oid)}
            onClick={() => {
              select(menu.commit.oid);
              openRewordCommitBox(
                menu.commit.oid,
                joinCommitMessage(menu.commit.summary, menu.commit.body),
              );
            }}
          >
            <MessageCircleDashedCheck /> Edit commit message…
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
              void act(`Revert ${menu.commit.shortOid}`, () => ipc.revert(path, menu.commit.oid))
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
              void act(`Soft reset to ${menu.commit.shortOid}`, () =>
                settled(() => ipc.reset(path, menu.commit.oid, 'soft')),
              )
            }
          >
            <RotateCcw /> Reset here (soft)
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              void act(`Mixed reset to ${menu.commit.shortOid}`, () =>
                settled(() => ipc.reset(path, menu.commit.oid, 'mixed')),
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
                  void act(`Hard reset to ${menu.commit.shortOid}`, () =>
                    settled(() => ipc.reset(path, menu.commit.oid, 'hard')),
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
