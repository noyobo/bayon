import {
  type AheadBehind,
  type CommitInfo,
  checkoutDetachedBlocked,
  cherryPickBlocked,
  cherryPickOrder,
  filterSelectionToChain,
  firstParentChainFromHead,
  joinCommitMessage,
  nearestBranchContexts,
  operationBlocksRewrite,
  planGraphReorder,
  type RefInfo,
  rangeSelectOnChain,
  refCheckoutBlocked,
  refFastForwardBlocked,
  refMergeBlocked,
  refPullBlocked,
  refPushBlocked,
  refRebaseBlocked,
  resetBlocked,
  revertBlocked,
  rewriteBaseOid,
  rewriteSelectionBlocked,
  trackedWorkingTreeDirty,
} from '@bayon/core';
import {
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  Hint,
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
  MessageCircleDashedCheck,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import {
  Fragment,
  lazy,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import type { ConfirmOptions } from '@/components/confirm';
import { ScrollView } from '@/components/ScrollView';
import { TagPlus } from '@/components/TagPlus';
import { ipc } from '@/core/ipc';
import { openRewordCommitBox } from '@/features/commit/openCommitBox';
import { checkoutBranchWithChanges } from '@/features/repository/branchSwitch';
import {
  mergeOperation,
  type OperationContext,
  rebaseOperation,
  squashMergeOperation,
} from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { takeColumnArrow } from '@/features/ui/columnArrows';
import { fileViewFollowMode } from '@/features/ui/fileViewFollow';
import { useUi } from '@/features/ui/store';
import { whenIdle } from '@/shared/idle';
import { copyToClipboard } from '@/shared/opFeedback';
import { graphActionAnnounces, toastOutcome } from '@/shared/toastOutcome';
import { useShortcuts } from '@/shared/useShortcuts';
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
import { graphScopeLabel, graphScopeModeLabel, incomingFor, useGraphScopes } from './graphScopes';
import { reloadAfterRewrite } from './reloadAfterRewrite';
import { useGraph } from './store';

const GraphFindBar = lazy(() =>
  import('./GraphFindBar').then((m) => ({ default: m.GraphFindBar })),
);
const GraphScopeMenu = lazy(() =>
  import('./GraphScopeMenu').then((m) => ({ default: m.GraphScopeMenu })),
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

/** Hover tip on the right. Disabled rows ignore the pointer; the wrapper still does. */
function MenuHint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Hint side="right" triggerClassName="block w-full" label={label}>
      {children}
    </Hint>
  );
}

export function CommitGraph() {
  // Compiler caches getVirtualItems() on the stable virtualizer — first window never scrolls.
  'use no memo';
  const repo = useRepo((s) => s.repo);
  const path = repo?.path ?? '';
  const busy = useRepo((s) => s.busy);
  const refresh = useRepo((s) => s.refresh);
  const worktrees = useRepo((s) => s.worktrees);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const unpushedOidList = useRepo((s) => s.unpushedOids);
  const trackedDirty = useRepo((s) => trackedWorkingTreeDirty(s.status?.files ?? []));
  const commits = useGraph((s) => s.commits);
  const branchContexts = useMemo(() => nearestBranchContexts(commits), [commits]);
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
  const setFind = useGraph((s) => s.setFind);
  const stepFind = useGraph((s) => s.stepFind);
  const select = useGraph((s) => s.select);
  const toggleSelect = useGraph((s) => s.toggleSelect);
  const rangeSelect = useGraph((s) => s.rangeSelect);
  const clearPendingScroll = useGraph((s) => s.clearPendingScroll);
  const openDialog = useUi((s) => s.openDialog);
  const reorderModeStored = useUi((s) => s.reorderMode);
  const reorderModePath = useUi((s) => s.reorderModePath);
  // Reorder mode belongs to the repository it was enabled for.
  const reorderMode = reorderModeStored && reorderModePath === path;
  const setReorderMode = useUi((s) => s.setReorderMode);
  const setHintsSuspended = useUi((s) => s.setHintsSuspended);
  const graphColumns = PREVIEW_COLUMNS;
  const authorAsAvatar = useUi((s) => s.graphAuthorMode) === 'avatar';
  const displayColumns = reorderMode ? { ...graphColumns, date: true } : graphColumns;
  const scrollRef = useRef<HTMLDivElement>(null!);
  const listRef = useRef<HTMLDivElement>(null!);
  const listFocusRef = useRef<HTMLDivElement>(null!);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [scopeOpen, setScopeOpen] = useState(false);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) setScrollMargin((prev) => (prev === el.offsetTop ? prev : el.offsetTop));
  });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [refMenu, setRefMenu] = useState<RefMenuState | null>(null);
  const [refRelation, setRefRelation] = useState<AheadBehind | null>(null);
  const [contained, setContained] = useState<ReadonlySet<string> | null>(null);
  const [rebaseBaseOk, setRebaseBaseOk] = useState<boolean | null>(null);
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
  const rewriteBusyRef = useRef(false);
  const dragCancelRef = useRef<((ev: Event) => void) | null>(null);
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

  const selectCurrentScope = useGraph((s) => s.selectCurrentScope);
  const selectAllScope = useGraph((s) => s.selectAllScope);
  const storedIncoming = useGraphScopes((s) => (path ? s.incoming[path] : undefined));
  const showIncomingChanges = storedIncoming ?? true;
  useEffect(() => {
    if (path) incomingFor(path);
  }, [path]);
  const headOid = repo?.headOid ?? commits.find((c) => c.isHead)?.oid ?? '';
  const initialHistory = scope.kind === 'all' || (scope.kind === 'auto' && repo?.headOid === null);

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
    setRefRelation(null);
    if (!refMenuSource) return;
    const head = useRepo.getState().repo?.headBranch;
    if (head && head === refMenuSource) {
      setRefRelation({ headUnique: 0, sourceUnique: 0 });
      return;
    }
    const target = head ?? 'HEAD';
    let cancelled = false;
    void ipc
      .branchAheadBehind(path, target, refMenuSource)
      .then((relation) => !cancelled && setRefRelation(relation))
      .catch(() => !cancelled && setRefRelation({ headUnique: 0, sourceUnique: 0 }));
    return () => {
      cancelled = true;
    };
  }, [path, refMenuSource]);

  const menuCommitOid = menu?.commit.oid ?? null;
  const menuIsHead = menu?.commit.isHead ?? false;
  const menuSelection =
    menu && selectedOids.length >= 2 && selectedOids.includes(menu.commit.oid)
      ? selectedOids
      : null;
  const containedKey = (menuSelection ?? (menuCommitOid ? [menuCommitOid] : [])).join('\0');
  const operationInProgress = operationBlocksRewrite(repo?.state);
  useEffect(() => {
    if (!path || !menuCommitOid) {
      setContained(null);
      setRebaseBaseOk(null);
      return;
    }
    setContained(null);
    setRebaseBaseOk(null);
    const oids = containedKey.length > 0 ? containedKey.split('\0') : [menuCommitOid];
    let cancelled = false;
    void ipc
      .commitsContained(path, oids)
      .then((flags) => {
        if (cancelled) return;
        const next = new Set<string>();
        oids.forEach((oid, index) => {
          if (flags[index]) next.add(oid);
        });
        setContained(next);
      })
      .catch(() => {
        if (!cancelled) setContained(null);
      });
    if (menuIsHead) {
      setRebaseBaseOk(false);
    } else {
      void ipc
        .rebaseBaseOk(path, menuCommitOid)
        .then((ok) => {
          if (!cancelled) setRebaseBaseOk(ok);
        })
        .catch(() => {
          if (!cancelled) setRebaseBaseOk(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [path, menuCommitOid, menuIsHead, containedKey]);

  const reorderChainList = useMemo(
    () => (reorderMode && headOid ? firstParentChainFromHead(commits, headOid) : ([] as string[])),
    [reorderMode, headOid, commits],
  );
  const reorderChain = useMemo(() => new Set(reorderChainList), [reorderChainList]);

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
    if (chain.length === 0) return;
    reorderSelectionSnapshot.current = {
      selectedOid: g.selectedOid,
      selectedOids: [...g.selectedOids],
    };
    const next = filterSelectionToChain(g.selectedOid, g.selectedOids, chain);
    applyGraphSelection(next.selectedOid, next.selectedOids);
    setReorderMode(true, path);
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

  useEffect(() => {
    if (!reorderModeStored || reorderModePath === path) return;
    reorderSelectionSnapshot.current = null;
    setReorderMode(false);
  }, [reorderModeStored, reorderModePath, path, setReorderMode]);

  // A tab switch unmounts the Graph mid-drag; drop the window listeners.
  useEffect(() => () => dragCancelRef.current?.(new Event('cancel')), []);

  const listCommits = commits;

  const finishReorderDrag = async (drag: NonNullable<typeof dragRef.current>) => {
    const drop = drag.drop;
    clearReorderDrag();
    if (!drop) {
      toast.info('Reorder cancelled');
      return;
    }
    if (!path || !headOid) return;
    if (operationInProgress) {
      toast.error('Finish the current operation before rewriting commits');
      return;
    }
    // A rebase rewrites every commit from the oldest involved one up to HEAD,
    // so nothing in that range may be published. Without remote-tracking refs
    // nothing is published.
    if (branches.some((b) => b.isRemote)) {
      const unpushed = new Set(unpushedOidList);
      if ([...drag.oids, drop.oid].some((oid) => !unpushed.has(oid))) {
        toast.error('Only unpushed commits can be reordered or squashed');
        return;
      }
    }

    if (drop.mode === 'squash') {
      const squashOids = [...drag.oids, drop.oid];
      const indices = squashOids.map((oid) => commits.findIndex((c) => c.oid === oid));
      if (indices.some((i) => i < 0)) {
        toast.error('A selected commit is no longer in the loaded history');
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
        toSquashOids: drag.oids,
      });
      return;
    }

    const plan = planGraphReorder(commits, headOid, drag.oids, drop.oid, drop.mode);
    if (!plan.ok) {
      if (plan.reason !== 'unchanged') toast.error(plan.reason);
      return;
    }
    const todo = plan.orderOids.map((oid) => ({ oid, action: 'pick' as const }));
    if (rewriteBusyRef.current) {
      toast.info('A rewrite is already running');
      return;
    }
    rewriteBusyRef.current = true;
    try {
      await ipc.rebaseInteractive(path, plan.baseOid, todo);
      toast.success('Commits reordered');
      // The snapshot names commits this rebase just rewrote.
      reorderSelectionSnapshot.current = null;
      await reloadAfterRewrite(path);
    } catch (error) {
      toast.error(`Reorder failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      rewriteBusyRef.current = false;
    }
  };

  const onReorderPointerDown = (e: ReactPointerEvent, oid: string) => {
    if (e.button !== 0 || e.shiftKey) return;
    if (!reorderChain.has(oid) || !headOid) return;
    e.preventDefault();
    const commit = commits.find((c) => c.oid === oid);
    if (!commit) return;
    const pointerId = e.pointerId;
    const handle = e.currentTarget;
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // Capture is best-effort; the window listeners still cover the drag.
    }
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

    const scrollEl = scrollRef.current;
    let lastX = e.clientX;
    let lastY = e.clientY;
    let autoScrollFrame = 0;
    let chainCache: { commits: typeof commits; headOid: string; set: Set<string> } | null = null;
    const liveChain = () => {
      const g = useGraph.getState();
      const head = useRepo.getState().repo?.headOid ?? headOid;
      if (!chainCache || chainCache.commits !== g.commits || chainCache.headOid !== head) {
        chainCache = {
          commits: g.commits,
          headOid: head,
          set: new Set(firstParentChainFromHead(g.commits, head)),
        };
      }
      return chainCache.set;
    };

    const resolveDrop = (
      overOid: string,
      clientY: number,
      rowTop: number,
      rowHeight: number,
    ): { oid: string; mode: 'squash' | 'before' | 'after' } | null => {
      if (!liveChain().has(overOid)) return null;
      // Any row in the dragged block would land where it already is.
      if (oids.includes(overOid)) return null;
      const y = clientY - rowTop;
      const edge = Math.min(10, rowHeight * 0.3);
      if (y <= edge) return { oid: overOid, mode: 'before' };
      if (y >= rowHeight - edge) return { oid: overOid, mode: 'after' };
      return { oid: overOid, mode: 'squash' };
    };

    const tipFor = (drop: { oid: string; mode: 'squash' | 'before' | 'after' } | null) => {
      if (!drop) return null;
      if (drop.mode === 'squash') return `Squash ${oids.length + 1} commits`;
      return oids.length === 1 ? 'Move commit here' : `Move ${oids.length} commits here`;
    };

    const resolveAt = (x: number, y: number) => {
      const drag = dragRef.current;
      if (!drag) return;
      const el = document.elementFromPoint(x, y);
      const target = el?.closest('[data-graph-oid]') as HTMLElement | null;
      const overOid = target?.dataset.graphOid;
      let drop: typeof drag.drop = null;
      if (overOid && target) {
        const rect = target.getBoundingClientRect();
        drop = resolveDrop(overOid, y, rect.top, rect.height);
      }
      drag.drop = drop;
      setDropTarget((prev) => (prev?.oid === drop?.oid && prev?.mode === drop?.mode ? prev : drop));
      setGhost({
        summary: drag.summary,
        shortOid: drag.shortOid,
        count: oids.length,
        tip: tipFor(drop),
        x,
        y,
      });
    };

    const autoScroll = () => {
      const drag = dragRef.current;
      if (!drag?.started || !scrollEl) return;
      const rect = scrollEl.getBoundingClientRect();
      const margin = 28;
      let dy = 0;
      if (lastY < rect.top + margin) dy = -14;
      else if (lastY > rect.bottom - margin) dy = 14;
      if (dy !== 0) {
        const before = scrollEl.scrollTop;
        scrollEl.scrollTop += dy;
        if (scrollEl.scrollTop !== before) resolveAt(lastX, lastY);
      }
      autoScrollFrame = requestAnimationFrame(autoScroll);
    };

    let resolveFrame = 0;
    let pendingResolve: { x: number; y: number } | null = null;
    const flushResolve = () => {
      resolveFrame = 0;
      const pending = pendingResolve;
      pendingResolve = null;
      if (pending) resolveAt(pending.x, pending.y);
    };
    const queueResolve = (x: number, y: number) => {
      pendingResolve = { x, y };
      if (!resolveFrame) resolveFrame = requestAnimationFrame(flushResolve);
    };

    const onScroll = () => {
      if (dragRef.current?.started) queueResolve(lastX, lastY);
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      // A lost pointerup (native chrome, focus loss) leaves no button pressed.
      if (ev.buttons === 0) {
        onCancel(ev);
        return;
      }
      const drag = dragRef.current;
      if (!drag || drag.primaryOid !== oid) return;
      lastX = ev.clientX;
      lastY = ev.clientY;
      const dx = ev.clientX - drag.originX;
      const dy = ev.clientY - drag.originY;
      if (!drag.started) {
        if (dx * dx + dy * dy < 25) return;
        drag.started = true;
        setDraggingOid(oid);
        setDragOids(oids);
        autoScrollFrame = requestAnimationFrame(autoScroll);
      }
      queueResolve(ev.clientX, ev.clientY);
    };

    const cleanup = () => {
      if (dragCancelRef.current === onCancel) dragCancelRef.current = null;
      cancelAnimationFrame(autoScrollFrame);
      cancelAnimationFrame(resolveFrame);
      pendingResolve = null;
      scrollEl?.removeEventListener('scroll', onScroll);
      try {
        handle.releasePointerCapture(pointerId);
      } catch {
        // Already released by the browser.
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('contextmenu', onCancel, true);
      window.removeEventListener('pointerdown', onAnyDown, true);
    };

    const onCancel = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
      cleanup();
      clearReorderDrag();
    };

    // Any new press mid-drag means the previous release was lost: cancel
    // instead of letting the next pointerup apply a stale drop.
    dragCancelRef.current = onCancel;
    const onAnyDown = (ev: PointerEvent) => {
      onCancel(ev);
      if (ev.button !== 2) return;
      // The context menu for this press dispatches after the pointerdown, so
      // swallow it before the row handlers see it.
      let timer = 0;
      const remove = () => {
        window.removeEventListener('contextmenu', swallow, true);
        window.clearTimeout(timer);
      };
      const swallow = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        remove();
      };
      timer = window.setTimeout(remove, 1000);
      window.addEventListener('contextmenu', swallow, true);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || ev.button !== 0) return;
      const drag = dragRef.current;
      if (drag?.started && drag.primaryOid === oid) {
        // Release point wins over the last painted frame.
        cancelAnimationFrame(resolveFrame);
        resolveFrame = 0;
        pendingResolve = null;
        resolveAt(ev.clientX, ev.clientY);
      }
      cleanup();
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
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('contextmenu', onCancel, true);
    window.addEventListener('pointerdown', onAnyDown, true);
    scrollEl?.addEventListener('scroll', onScroll, { passive: true });
  };

  useEffect(() => {
    if (!reorderMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const ui = useUi.getState();
      // Esc belongs to the dialog/palette/editor that covers the Graph.
      if (ui.dialog || ui.paletteOpen || ui.centerEditor || ui.conflictFile) return;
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

  const onFindQueryChange = (query: { text: string; author: string }, since?: number) => {
    const current = useGraph.getState().find;
    if ((current?.text ?? '') === query.text && (current?.author ?? '') === query.author) return;
    void setFind(path, query, since);
  };

  useEffect(() => {
    if (pendingScrollIndex === null || pendingScrollIndex >= listRows.length) return;
    virtualizer.scrollToIndex(pendingScrollIndex, { align: 'center' });
    clearPendingScroll();
  }, [pendingScrollIndex, listRows.length, virtualizer, clearPendingScroll]);

  const laneWidth = laneWidthFor(maxLane);
  const gutterWidth = gutterWidthFor(maxLane, laneWidth);
  const scopeLabel = graphScopeLabel(scope, repo?.headBranch ?? null);
  const graphScopeMode = graphScopeModeLabel(scope, repo?.headBranch ?? null);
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
    if (takeColumnArrow(event, 'graph', useUi.getState())) return;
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

  const operationContext = (): OperationContext => ({
    path,
    branches,
    remotes,
    source: 'graph-commit-menu',
  });

  const pushBranch = async (branch: string) => {
    const { pushOperation } = await import('@/features/repository/operations');
    await pushOperation(operationContext(), { branch, label: `Push ${branch}` });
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
  const rewriteBase = menuSelection ? rewriteBaseOid(menuSelection, commits, headOid) : null;
  const selectionRewriteBlocked = (contiguous: boolean) => {
    if (!menuSelection || !rewriteBase) return true;
    return rewriteSelectionBlocked({
      oids: menuSelection,
      commits,
      headOid,
      unpushed: unpushedOids,
      contiguous,
    });
  };
  const squashBlocked = selectionRewriteBlocked(true);
  const dropBlocked = selectionRewriteBlocked(false);
  const refLocalBranch =
    refMenu?.ref.kind === 'localBranch'
      ? branches.find((branch) => !branch.isRemote && branch.name === refMenu.ref.shorthand)
      : undefined;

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
              onClick={() => selectCurrentScope(path)}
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
          <Popover open={scopeOpen} onOpenChange={setScopeOpen}>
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
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              {scopeOpen ? (
                <Suspense fallback={null}>
                  <GraphScopeMenu
                    path={path}
                    scope={scope}
                    showIncoming={showIncomingChanges}
                    branches={branches}
                    headOid={headOid}
                    busy={Boolean(busy)}
                    headBranch={repo?.headBranch ?? null}
                    onScrollToHead={scrollToHead}
                    onRefresh={refreshGraph}
                  />
                </Suspense>
              ) : null}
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
              disabled={!reorderMode && (!path || operationInProgress || !headOid)}
              aria-label={reorderMode ? 'Exit reorder mode' : 'Enter reorder mode'}
              onClick={() => toggleReorderMode()}
            >
              <Hand className="size-3.5" />
            </ToggleButton>
          </Hint>
        </div>
      </PaneHeader>

      {/* Same px-2 as the list scrollport, so column labels stay on the rows. */}
      <div className="shrink-0 px-2">
        <div
          className={cn(
            'flex h-6 select-none items-center gap-2 border-b border-border-subtle bg-surface text-[10px] font-semibold uppercase tracking-wide text-faint',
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
      </div>
      <div
        ref={listFocusRef}
        tabIndex={0}
        role="table"
        aria-label="Commits"
        data-list-shell
        className="flex min-h-0 flex-1 flex-col outline-none"
        onKeyDown={onGraphKeyDown}
        onPointerDown={() => listFocusRef.current?.focus({ preventScroll: true })}
      >
        <ScrollView
          ref={scrollRef}
          data-list-frame
          // Column header sits outside. topFlush keeps scroll-pt-9; pt-2 is the list plate.
          topFlush
          className="graph-scroll min-h-0 flex-1 px-2 pt-2 scroll-pt-9 outline-none"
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
                icon={initialHistory ? <GitCommitHorizontal /> : <Filter />}
                title={initialHistory ? 'No commits yet' : 'No matching commits'}
                description={
                  initialHistory
                    ? repo?.headOid === null
                      ? 'Add files in your repository, then review them in Changes to create your first commit.'
                      : 'The first commit will appear here.'
                    : `Nothing on ${scopeLabel} to show.`
                }
              >
                {initialHistory && repo?.headOid === null ? (
                  <div className="flex flex-col items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        void import('@/features/ui/workspaceNavigation').then(({ showChanges }) =>
                          showChanges(),
                        )
                      }
                    >
                      Go to Changes
                    </Button>
                    {remotes.length === 0 && (
                      <Fragment>
                        <p className="text-xs leading-relaxed text-muted">
                          To publish your work, add a remote such as origin with your repository
                          URL.
                        </p>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => useUi.getState().openDialog('editRemotes')}
                        >
                          Add remote
                        </Button>
                      </Fragment>
                    )}
                  </div>
                ) : initialHistory ? null : (
                  <Button variant="ghost" size="sm" onClick={() => selectAllScope(path)}>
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
                        ? 'animate-locate rounded-list bg-accent-10 shadow-locate'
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
                      branchContextRefs={branchContexts.get(commit.oid)?.refs}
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
              <MenuHint label="Put the stashed changes back and leave the stash in the list.">
                <DropdownMenuItem
                  onClick={() =>
                    void act('Apply stash', () =>
                      settled(() => ipc.stashApply(path, stashIndexOf(refMenu.ref))),
                    )
                  }
                >
                  <Archive /> Apply stash (keep it)
                </DropdownMenuItem>
              </MenuHint>
              <MenuHint label="Put the stashed changes back and delete the stash.">
                <DropdownMenuItem
                  onClick={() =>
                    void act('Pop stash', () =>
                      settled(() => ipc.stashPop(path, stashIndexOf(refMenu.ref))),
                    )
                  }
                >
                  <ArchiveRestore /> Pop stash
                </DropdownMenuItem>
              </MenuHint>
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
              <DropdownMenuItem
                disabled={refCheckoutBlocked(refLocalBranch?.isHead === true)}
                onClick={() => checkoutRef(refMenu.ref)}
              >
                <Check /> Checkout {refMenu.ref.shorthand}
              </DropdownMenuItem>
              {refMenu.ref.kind === 'remoteBranch' &&
                branches.some(
                  (b) =>
                    !b.isRemote && b.name === refMenu.ref.shorthand.split('/').slice(1).join('/'),
                ) && (
                  <MenuHint label="Move the local branch to this remote tip. Commits that exist only on the local branch are left behind.">
                    <DropdownMenuItem onClick={() => resetToRemote(refMenu.ref, refMenu.commit)}>
                      <RotateCcw /> Reset local branch to this
                    </DropdownMenuItem>
                  </MenuHint>
                )}
              <MenuHint label="Join this into the current branch with a merge commit, even when a fast-forward is possible.">
                <DropdownMenuItem
                  disabled={refMergeBlocked(refRelation, operationInProgress)}
                  onClick={() =>
                    void mergeOperation(operationContext(), refMenu.ref.shorthand, true)
                  }
                >
                  <GitMerge /> Merge into current branch
                </DropdownMenuItem>
              </MenuHint>
              <MenuHint label="Move the current branch up to this tip. Only when this is strictly ahead and the current branch has nothing of its own.">
                <DropdownMenuItem
                  disabled={refFastForwardBlocked(refRelation)}
                  onClick={() =>
                    void mergeOperation(operationContext(), refMenu.ref.shorthand, false)
                  }
                >
                  <FastForward /> Fast-forward current to this
                </DropdownMenuItem>
              </MenuHint>
              <MenuHint label="Apply this branch's changes as one new commit on the current branch. No merge commit.">
                <DropdownMenuItem
                  disabled={refMergeBlocked(refRelation, operationInProgress)}
                  onClick={() =>
                    void squashMergeOperation(operationContext(), refMenu.ref.shorthand)
                  }
                >
                  <GitMerge /> Squash and merge into current branch
                </DropdownMenuItem>
              </MenuHint>
              <MenuHint label="Replay the current branch's unique commits on top of this one.">
                <DropdownMenuItem
                  disabled={refRebaseBlocked(refRelation, operationInProgress)}
                  onClick={() => void rebaseOperation(operationContext(), refMenu.ref.shorthand)}
                >
                  <ListRestart /> Rebase current branch onto this
                </DropdownMenuItem>
              </MenuHint>
              {refMenu.ref.kind === 'localBranch' && (
                <>
                  <DropdownMenuItem
                    disabled={refPullBlocked(refLocalBranch?.upstream, refLocalBranch?.behind ?? 0)}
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
                  <DropdownMenuItem
                    disabled={refPushBlocked(refLocalBranch?.upstream, refLocalBranch?.ahead ?? 0)}
                    onClick={() => void pushBranch(refMenu.ref.shorthand)}
                  >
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
          <MenuHint label="Leave the branch. HEAD points at this commit, and anything you commit next is not on a branch.">
            <DropdownMenuItem
              disabled={checkoutDetachedBlocked(menu.commit.isHead, repo?.isDetached === true)}
              onClick={() =>
                void act(`Checkout ${menu.commit.shortOid}`, () =>
                  settled(() => ipc.checkoutDetached(path, menu.commit.oid)),
                )
              }
            >
              <Check /> Checkout commit (detached)
            </DropdownMenuItem>
          </MenuHint>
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
          {menuSelection ? (
            <MenuHint label="Copy these commits onto the current branch, oldest first. The originals stay where they are.">
              <DropdownMenuItem
                disabled={cherryPickBlocked({
                  oids: menuSelection,
                  commits,
                  contained,
                  operationInProgress,
                  trackedDirty,
                })}
                onClick={() =>
                  openDialog('cherryPick', { oids: cherryPickOrder(menuSelection, commits) })
                }
              >
                <ListRestart /> Cherry-pick {menuSelection.length} commits onto current branch…
              </DropdownMenuItem>
            </MenuHint>
          ) : (
            <MenuHint label="Copy this commit onto the current branch as a new commit. The original stays where it is.">
              <DropdownMenuItem
                disabled={cherryPickBlocked({
                  oids: [menu.commit.oid],
                  commits,
                  contained,
                  operationInProgress,
                  trackedDirty,
                })}
                onClick={() => openDialog('cherryPick', menu.commit.oid)}
              >
                <ListRestart /> Cherry-pick onto current branch…
              </DropdownMenuItem>
            </MenuHint>
          )}
          <MenuHint label="Add a new commit that undoes this one. The commit has to already be in the current branch's history.">
            <DropdownMenuItem
              disabled={revertBlocked({
                oid: menu.commit.oid,
                contained,
                operationInProgress,
                trackedDirty,
              })}
              onClick={() =>
                void act(`Revert ${menu.commit.shortOid}`, () => ipc.revert(path, menu.commit.oid))
              }
            >
              <Undo2 /> Revert commit
            </DropdownMenuItem>
          </MenuHint>
          {menuSelection && (
            <MenuHint label="Fold these commits into one. They must be a contiguous unpushed stretch back from HEAD.">
              <DropdownMenuItem
                disabled={squashBlocked}
                onClick={() => {
                  if (!rewriteBase) return;
                  openDialog('interactiveRebase', {
                    baseOid: rewriteBase,
                    squashOids: selectedOids,
                  });
                }}
              >
                <Combine /> Squash {menuSelection.length} commits
              </DropdownMenuItem>
            </MenuHint>
          )}
          {menuSelection && (
            <MenuHint label="Remove these commits from the branch. They must be a contiguous unpushed stretch back from HEAD.">
              <DropdownMenuItem
                destructive
                disabled={dropBlocked}
                onClick={() => {
                  if (!rewriteBase) return;
                  openDialog('interactiveRebase', {
                    baseOid: rewriteBase,
                    dropOids: selectedOids,
                  });
                }}
              >
                <CircleMinus /> Drop {menuSelection.length} commits
              </DropdownMenuItem>
            </MenuHint>
          )}
          {!menu.commit.isHead && (
            <MenuHint label="Replay the commits after this one onto it, so you can reorder, squash, or drop them.">
              <DropdownMenuItem
                disabled={rebaseBaseOk !== true}
                onClick={() => openDialog('interactiveRebase', menu.commit.oid)}
              >
                <ListOrdered /> Interactively rebase onto here…
              </DropdownMenuItem>
            </MenuHint>
          )}
          <DropdownMenuSeparator />
          <MenuHint label="Move the branch to this commit and keep every change staged.">
            <DropdownMenuItem
              disabled={resetBlocked('soft', menu.commit.isHead, trackedDirty)}
              onClick={() =>
                void act(`Soft reset to ${menu.commit.shortOid}`, () =>
                  settled(() => ipc.reset(path, menu.commit.oid, 'soft')),
                )
              }
            >
              <RotateCcw /> Reset here (soft)
            </DropdownMenuItem>
          </MenuHint>
          <MenuHint label="Move the branch to this commit and keep the changes in the working tree, unstaged.">
            <DropdownMenuItem
              disabled={resetBlocked('mixed', menu.commit.isHead, trackedDirty)}
              onClick={() =>
                void act(`Mixed reset to ${menu.commit.shortOid}`, () =>
                  settled(() => ipc.reset(path, menu.commit.oid, 'mixed')),
                )
              }
            >
              <RotateCcw /> Reset here (mixed)
            </DropdownMenuItem>
          </MenuHint>
          <MenuHint label="Move the branch, index, and working tree to this commit. Uncommitted work is discarded.">
            <DropdownMenuItem
              destructive
              disabled={resetBlocked('hard', menu.commit.isHead, trackedDirty)}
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
          </MenuHint>
          <CopyCommitHashItem oid={menu.commit.oid} />
        </ContextMenu>
      )}
    </section>
  );
}
