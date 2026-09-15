import type {
  BranchInfo,
  PullRequestInfo,
  RemoteInfo,
  StashInfo,
  SubmoduleInfo,
  TagInfo,
  WorktreeInfo,
} from '@angkorgit/core';
import { forgeNoun, pullRequestCheckoutSpec, remoteDeleteTarget } from '@angkorgit/core';
import {
  Badge,
  Button,
  cn,
  ContextMenu,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  Hint,
  Logo,
  PaneHeader,
  SearchInput,
} from '@angkorgit/design-system';
import {
  AlertTriangle,
  Archive,
  ArchiveX,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpFromLine,
  Boxes,
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Cloud,
  CloudOff,
  Copy,
  Eraser,
  FastForward,
  Folder,
  FolderGit2,
  FolderMinus,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GitBranch,
  GitBranchMinus,
  GitBranchPlus,
  GitMerge,
  GitPullRequest,
  GitPullRequestCreate,
  Home,
  ListRestart,
  Lock,
  MoreHorizontal,
  MoveRight,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Tag as TagIcon,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { TagMinus } from '@/components/TagMinus';
import { TagPlus } from '@/components/TagPlus';
import { ipc, openExternal } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { type UndoKind, useUndo } from '@/features/history/store';
import { openDeleteBranches } from '@/features/repository/deleteBranches';
import {
  fetchOperation,
  pushOperation,
  selectRemoteForFetch,
} from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { useSettings } from '@/features/settings/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { capCount, isMac } from '@/shared/utils';
import {
  SIDEBAR_SECTIONS,
  sidebarCanCollapse,
  sidebarSectionDefaults,
} from './sidebarSections';

export { SIDEBAR_SECTIONS } from './sidebarSections';

interface BranchTreeNode {
  key: string;
  path: string;
  branch?: BranchInfo;
  children: BranchTreeNode[];
}

function buildBranchTree(branches: BranchInfo[]): BranchTreeNode[] {
  const root: BranchTreeNode = { key: '', path: '', children: [] };
  const folders = new Map<string, BranchTreeNode>([['', root]]);
  for (const branch of branches) {
    const segments = branch.name.split('/');
    let parentPath = '';
    for (let i = 0; i < segments.length - 1; i++) {
      const folderPath = parentPath ? `${parentPath}/${segments[i]}` : segments[i];
      if (!folders.has(folderPath)) {
        const node: BranchTreeNode = { key: segments[i], path: folderPath, children: [] };
        folders.get(parentPath)?.children.push(node);
        folders.set(folderPath, node);
      }
      parentPath = folderPath;
    }
    folders.get(parentPath)?.children.push({
      key: segments[segments.length - 1],
      path: branch.name,
      branch,
      children: [],
    });
  }
  const sortNodes = (nodes: BranchTreeNode[]) => {
    nodes.sort((a, b) => (a.branch ? 1 : 0) - (b.branch ? 1 : 0) || a.key.localeCompare(b.key));
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(root.children);
  return root.children;
}

function leafCount(node: BranchTreeNode): number {
  return node.branch ? 1 : node.children.reduce((sum, child) => sum + leafCount(child), 0);
}

function ancestorFolders(branchName: string): string[] {
  const segments = branchName.split('/');
  segments.pop();
  const paths: string[] = [];
  let acc = '';
  for (const segment of segments) {
    acc = acc ? `${acc}/${segment}` : segment;
    paths.push(acc);
  }
  return paths;
}

function HeadMark({ active }: { active: boolean }) {
  return (
    <span className="flex size-3.5 shrink-0 items-center justify-center">
      {active && <Check className="size-3.5" />}
    </span>
  );
}

const outcomeOk = (result: unknown) => {
  const status = (result as { status?: string } | undefined)?.status;
  return status === undefined || status === 'ok' || status === 'fast_forward';
};

const FLAT_FILTER_CAP = 300;

function SidebarEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-1 mb-1 mt-0.5 flex flex-col gap-2 rounded-lg border border-dashed border-border-subtle bg-surface-raised p-3">
      <div className="flex items-start gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary [&_svg]:size-3.5">
          {icon}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-medium text-foreground">{title}</span>
          <span className="text-[11px] leading-relaxed text-muted">{description}</span>
        </span>
      </div>
      {action}
    </div>
  );
}

function Section({
  icon,
  title,
  count,
  children,
  open,
  onToggle,
  action,
  onContextMenu,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  children: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  action?: React.ReactNode;
  onContextMenu?: (e: React.MouseEvent) => void;
}) {
  return (
    <div className={cn('flex flex-col', open ? 'min-h-[5.5rem] shrink' : 'shrink-0')}>
      <div
        className="group flex w-full shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted hover:bg-surface-raised"
        onContextMenu={onContextMenu}
      >
        <button
          className="flex min-w-0 flex-1 select-none items-center gap-1.5"
          aria-expanded={open}
          onClick={onToggle}
        >
          <ChevronRight
            className={cn(
              'size-3.5 shrink-0 transition-transform duration-150',
              open && 'rotate-90',
            )}
          />
          {icon}
          <span className="truncate">{title}</span>
          <span className="text-faint">{count}</span>
        </button>
        {action && (
          <span className="opacity-0 transition-opacity group-hover:opacity-100">{action}</span>
        )}
      </div>
      {open && <div className="mt-0.5 min-h-0 flex-1 overflow-y-auto pb-1">{children}</div>}
    </div>
  );
}

export function Sidebar({ preview = false }: { preview?: boolean } = {}) {
  const repo = useRepo((s) => s.repo);
  const busy = useRepo((s) => s.busy);
  const branches = useRepo((s) => s.branches);
  const tags = useRepo((s) => s.tags);
  const unpushedTags = useRepo((s) => s.unpushedTags);
  const stashes = useRepo((s) => s.stashes);
  const remotes = useRepo((s) => s.remotes);
  const submodules = useRepo((s) => s.submodules);
  const worktrees = useRepo((s) => s.worktrees);
  const status = useRepo((s) => s.status);
  const refresh = useRepo((s) => s.refresh);
  const repoRefreshing = useRepo((s) => s.refreshing);
  const graphReload = useGraph((s) => s.reload);
  const setFilters = useGraph((s) => s.setFilters);
  const filters = useGraph((s) => s.filters);
  const openDialog = useUi((s) => s.openDialog);
  const sidebarSections = useUi((s) => s.sidebarSections);
  const setSidebarSection = useUi((s) => s.setSidebarSection);
  const collapseEpoch = useUi((s) => s.sidebarCollapseEpoch);
  const sectionDefaults = sidebarSectionDefaults(preview, stashes.length > 0);
  const sectionOpen = (id: (typeof SIDEBAR_SECTIONS)[number]) =>
    sidebarSections[id] ?? sectionDefaults[id];
  const section = (id: (typeof SIDEBAR_SECTIONS)[number]) => ({
    open: sectionOpen(id),
    onToggle: () => setSidebarSection(id, !sectionOpen(id)),
  });
  const [query, setQuery] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  useEffect(() => {
    const handle = window.setTimeout(() => setFilterQuery(query), 150);
    return () => window.clearTimeout(handle);
  }, [query]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dropAction, setDropAction] = useState<{
    source: string;
    target: string;
    canFf?: boolean;
  } | null>(null);
  const [branchMenu, setBranchMenu] = useState<{ x: number; y: number; branch: BranchInfo } | null>(
    null,
  );
  const [branchSectionMenu, setBranchSectionMenu] = useState<{ x: number; y: number } | null>(null);
  const [subMenu, setSubMenu] = useState<{ x: number; y: number; sub: SubmoduleInfo } | null>(null);
  const [remoteMenu, setRemoteMenu] = useState<{ x: number; y: number; remote: RemoteInfo } | null>(
    null,
  );
  const [worktreeMenu, setWorktreeMenu] = useState<{
    x: number;
    y: number;
    worktree: WorktreeInfo;
  } | null>(null);
  const [stashMenu, setStashMenu] = useState<{ x: number; y: number; stash: StashInfo } | null>(
    null,
  );
  const [tagMenu, setTagMenu] = useState<{ x: number; y: number; tag: TagInfo } | null>(null);
  const [prMenu, setPrMenu] = useState<{ x: number; y: number; pr: PullRequestInfo } | null>(null);
  const openSubmodule = (sub: SubmoduleInfo) => {
    void useRepo
      .getState()
      .open(`${path}/${sub.path}`)
      .catch(() =>
        toast.error(
          `Could not open ${sub.path} — the submodule may not be initialized. Run "Update" on it first.`,
        ),
      );
  };

  const path = repo?.path ?? '';

  const heldBy = new Map<string, WorktreeInfo>();
  for (const wt of worktrees) if (wt.branch && !wt.isCurrent) heldBy.set(wt.branch, wt);
  const worktreeDirty = (wt: WorktreeInfo) =>
    wt.isCurrent ? (status?.files.length ?? 0) > 0 : wt.isDirty === true;
  const openWorktree = (wt: WorktreeInfo) => {
    if (wt.isCurrent || wt.isMissing) return;
    void useRepo
      .getState()
      .open(wt.path)
      .catch((error) =>
        toast.error(
          `Could not open ${wt.name}: ${(error as { message?: string }).message ?? error}`,
        ),
      );
  };

  const refreshAll = async () => {
    await refresh();
    await graphReload(path);
  };

  const act = async (
    label: string,
    op: () => Promise<unknown>,
    undoable?: { kind: UndoKind; extra?: Record<string, string> },
  ) => {
    if (busy) {
      toast.info(`${label} already in progress`);
      return;
    }
    try {
      const result = undoable
        ? await useUndo.getState().tracked({
            path,
            kind: undoable.kind,
            label,
            extra: undoable.extra,
            action: op,
            shouldRecord: outcomeOk,
          })
        : await op();
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
      await refreshAll();
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const deleteRemoteFor = (name: string, upstream: string | null) =>
    remoteDeleteTarget(name, upstream, remotes[0]?.name);

  const requestDeleteLocalAndRemote = async (input: {
    kind: 'branch' | 'tag';
    name: string;
    remote: string;
    remoteName: string;
    oid?: string;
    heldPath?: string;
  }) => {
    if (input.heldPath) {
      toast.error(
        `'${input.name}' is already checked out in the worktree at ${input.heldPath}. Switch to that worktree to work on it, or check out a different branch here.`,
      );
      return;
    }
    const gitRef =
      input.kind === 'branch' ? `refs/heads/${input.remoteName}` : `refs/tags/${input.remoteName}`;
    const checking = toast.loading('Checking the remote…');
    let exists: boolean;
    try {
      exists = await ipc.remoteHasRef(path, input.remote, gitRef);
    } catch (error) {
      toast.error(
        `Could not reach ${input.remote}: ${(error as { message?: string }).message ?? error}`,
        { id: checking },
      );
      return;
    }
    toast.dismiss(checking);
    if (!exists) {
      const onlyLocal = await confirmDialog({
        title: `This ${input.kind} is not on the remote`,
        path: input.name,
        description: `${input.remote} has no ${input.remoteName}. You can still remove the local ${input.kind}.`,
        confirmLabel: `Delete ${input.kind} locally`,
        cancelLabel: 'Close',
        destructive: true,
      });
      if (!onlyLocal) return;
      if (input.kind === 'branch') {
        await act(`Delete branch ${input.name}`, () => ipc.deleteBranch(path, input.name, false), {
          kind: 'branchDelete',
          extra: { branch: input.name, ...(input.oid ? { oid: input.oid } : {}) },
        });
        return;
      }
      await act(`Delete tag ${input.name}`, () => ipc.tagDelete(path, input.name));
      return;
    }
    const ok = await confirmDialog({
      title: `Delete this ${input.kind} on the remote too?`,
      path: input.name,
      description: `Removes the local ${input.kind} and ${input.remote}/${input.remoteName}. This cannot be undone from AngKorGit.`,
      confirmLabel: `Delete ${input.kind} locally and remotely`,
      destructive: true,
    });
    if (!ok) return;
    await ensureRepoProfile(path);
    const label = `Delete ${input.name} and ${input.remote}/${input.remoteName}`;
    if (input.kind === 'branch') {
      await act(label, () =>
        ipc.deleteBranchLocalAndRemote(path, input.name, input.remote, input.remoteName),
      );
      return;
    }
    await act(label, () => ipc.deleteTagLocalAndRemote(path, input.name, input.remote));
  };

  const removeWorktree = async (wt: WorktreeInfo) => {
    if (wt.isMain) return;
    if (wt.isMissing) {
      await act(`Forget ${wt.name}`, () => ipc.worktreeRemove(path, wt.name, false));
      return;
    }
    const dirty = worktreeDirty(wt);
    const branchNote = wt.branch
      ? ` The branch ${wt.branch} and its commits stay in the repository.`
      : ' Commits stay in the repository.';
    const ok = await confirmDialog({
      title: `Remove worktree "${wt.name}"?`,
      description: dirty
        ? `This folder has uncommitted changes. Removing it deletes the folder and everything in it.${branchNote}`
        : `The folder is deleted.${branchNote}`,
      path: wt.path,
      confirmLabel: dirty ? 'Delete changes and remove' : 'Remove worktree',
      destructive: true,
    });
    if (!ok) return;
    if (!wt.isCurrent) {
      await act(`Remove worktree ${wt.name}`, () => ipc.worktreeRemove(path, wt.name, dirty));
      return;
    }
    const main = worktrees.find((w) => w.isMain);
    if (!main) return;
    try {
      await useRepo.getState().open(main.path);
    } catch (error) {
      toast.error(
        `Could not switch to ${main.name}: ${(error as { message?: string }).message ?? error}`,
      );
      return;
    }
    useUi.getState().closeRepoTab(wt.path);
    killTerminalSession(wt.path);
    try {
      await ipc.worktreeRemove(main.path, wt.name, dirty);
      toast.success(`Removed worktree ${wt.name}`);
      await useRepo.getState().refresh();
      await graphReload(main.path);
    } catch (error) {
      toast.error(`Remove worktree failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const dropMerge = async (source: string, target: string, noFf: boolean) => {
    setDropAction(null);
    try {
      const info = await ipc.repoInfo(path);
      if (info.headBranch !== target) {
        await useUndo.getState().tracked({
          path,
          kind: 'checkout',
          label: `Checkout ${target}`,
          action: () => ipc.checkout(path, target),
        });
      }
      await act(`Merge ${source} into ${target}`, () => ipc.merge(path, source, noFf), {
        kind: 'merge',
      });
    } catch (error) {
      toast.error(`Merge failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const dropRebase = async (source: string, target: string) => {
    setDropAction(null);
    try {
      const info = await ipc.repoInfo(path);
      if (info.headBranch !== source) {
        await useUndo.getState().tracked({
          path,
          kind: 'checkout',
          label: `Checkout ${source}`,
          action: () => ipc.checkout(path, source),
        });
      }
      await act(`Rebase ${source} onto ${target}`, () => ipc.rebase(path, target), {
        kind: 'rebase',
      });
    } catch (error) {
      toast.error(`Rebase failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeRemote = useForge((s) => s.remote);
  const forgeRemoteName = useForge((s) => s.remoteName);
  const forgeAccount = useForge((s) => s.hasAccount);
  const forgePrs = useForge((s) => s.prs);
  const forgeLoading = useForge((s) => s.loading);
  const forgeError = useForge((s) => s.error);
  const forgeErrorDetail = useForge((s) => s.errorDetail);
  const forgeLoadedAt = useForge((s) => s.loadedAt);
  const showPullRequests = useSettings((s) => s.showPullRequests);

  const checkoutPullRequest = (pr: PullRequestInfo) => {
    const spec = forgeRemote ? pullRequestCheckoutSpec(forgeRemote.kind, pr) : null;
    if (!spec) {
      toast.error(
        `This ${forgeNoun(forgeRemote?.kind)} cannot be checked out from AngKorGit — open it in the browser instead.`,
      );
      return;
    }
    void act(
      `Checkout #${pr.number}`,
      () =>
        ipc.prCheckout(
          path,
          forgeRemoteName ?? 'origin',
          spec.sourceRef,
          spec.localBranch,
          spec.track,
        ),
      { kind: 'checkout' },
    );
  };

  const q = filterQuery.trim().toLowerCase();
  const locals = branches.filter((b) => !b.isRemote && (!q || b.name.toLowerCase().includes(q)));
  const remoteBranches = branches.filter(
    (b) => b.isRemote && (!q || b.name.toLowerCase().includes(q)),
  );
  const filteredTags = tags.filter((t) => !q || t.name.toLowerCase().includes(q));
  const unpushedTagSet = new Set(unpushedTags);
  const filteredWorktrees = worktrees.filter(
    (w) => !q || w.name.toLowerCase().includes(q) || (w.branch ?? '').toLowerCase().includes(q),
  );
  const filteredPrs = forgePrs.filter(
    (pr) =>
      !q ||
      pr.title.toLowerCase().includes(q) ||
      pr.sourceBranch.toLowerCase().includes(q) ||
      `#${pr.number}`.includes(q),
  );

  const localTree = buildBranchTree(locals);
  const remoteTree = buildBranchTree(remoteBranches);

  const noFilterMatches =
    q !== '' &&
    locals.length === 0 &&
    remoteBranches.length === 0 &&
    filteredTags.length === 0 &&
    stashes.length === 0;
  const hasRemoteBranches = branches.some((b) => b.isRemote);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  useEffect(() => {
    const head = branches.find((b) => b.isHead);
    if (!head) return;
    const paths = ancestorFolders(head.name);
    if (paths.length > 0) {
      setExpandedFolders((prev) =>
        paths.every((p) => prev.has(p)) ? prev : new Set([...prev, ...paths]),
      );
    }
  }, [branches]);
  useEffect(() => {
    if (collapseEpoch > 0) setExpandedFolders(new Set());
  }, [collapseEpoch]);
  const anySectionOpen = SIDEBAR_SECTIONS.some(sectionOpen);
  const showPullRequestSection = Boolean(
    forgeRemote && showPullRequests && forgeRepoPath === repo?.path,
  );
  const visibleSections: (typeof SIDEBAR_SECTIONS)[number][] = [
    'branches',
    'worktrees',
    ...(showPullRequestSection ? (['pullRequests'] as const) : []),
    'remotes',
    'tags',
    'stashes',
    ...(submodules.length > 0 ? (['submodules'] as const) : []),
  ];
  const lastOpenSection = [...visibleSections].reverse().find(sectionOpen) ?? null;
  const spacerAfter = (id: (typeof SIDEBAR_SECTIONS)[number]) =>
    lastOpenSection === id ? <div key={`spacer:${id}`} className="min-h-0 flex-1" /> : null;
  const canCollapse = sidebarCanCollapse(anySectionOpen, expandedFolders.size);
  const collapseAll = () => {
    useUi.getState().collapseSidebarSections(SIDEBAR_SECTIONS);
    setExpandedFolders(new Set());
  };
  const expandAll = () => {
    useUi.getState().expandSidebarSections(SIDEBAR_SECTIONS);
  };
  const toggleFolder = (folderPath: string) =>
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });

  if (!repo) return null;

  const branchMenuLocalName = branchMenu
    ? branchMenu.branch.isRemote
      ? branchMenu.branch.name.split('/').slice(1).join('/')
      : branchMenu.branch.name
    : '';
  const branchMenuHeld = branchMenu ? heldBy.get(branchMenuLocalName) : undefined;

  const renderWorktree = (wt: WorktreeInfo) => {
    const dirty = worktreeDirty(wt);
    const subtitle = wt.isMissing
      ? 'folder missing'
      : wt.isDetached
        ? `detached @ ${wt.headOid?.slice(0, 8) ?? '?'}`
        : (wt.branch ?? 'no branch');
    return (
      <div
        key={wt.path}
        role="button"
        tabIndex={0}
        onClick={() => openWorktree(wt)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') openWorktree(wt);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setWorktreeMenu({ x: e.clientX, y: e.clientY, worktree: wt });
        }}
        className={cn(
          'group flex items-center gap-2 rounded-md px-2 py-1 pl-7 text-sm hover:bg-surface-raised',
          wt.isCurrent
            ? 'cursor-default text-primary'
            : wt.isMissing
              ? 'cursor-default text-muted'
              : 'cursor-pointer',
        )}
        title={
          wt.isMissing
            ? `${wt.path} — this folder no longer exists`
            : wt.isCurrent
              ? `${wt.path} — open in this tab`
              : `${wt.path} — click to switch to this worktree`
        }
      >
        <HeadMark active={wt.isCurrent} />
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate">{wt.name}</span>
            {wt.isMain && (
              <Home className="size-3 shrink-0 text-faint" aria-label="Main worktree" />
            )}
            {wt.isLocked && <Lock className="size-3 shrink-0 text-faint" aria-label="Locked" />}
            {wt.isMissing ? (
              <AlertTriangle className="size-3 shrink-0 text-danger" aria-label="Folder missing" />
            ) : dirty ? (
              <span
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-label="Uncommitted changes"
              />
            ) : null}
          </span>
          <span className="truncate font-mono text-[10px] text-faint">{subtitle}</span>
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
          aria-label={`${wt.name} actions`}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            setWorktreeMenu({ x: rect.left, y: rect.bottom + 4, worktree: wt });
          }}
        >
          <MoreHorizontal className="size-3.5" />
        </Button>
      </div>
    );
  };

  const renderLocalBranch = (branch: BranchInfo, label: string, depth: number) => (
    <div
      key={branch.name}
      draggable
      onDragStart={(e) => {
        setDragging(branch.name);
        e.dataTransfer.setData('text/angkorgit-branch', branch.name);
        e.dataTransfer.effectAllowed = 'link';
      }}
      onDragEnd={() => {
        setDragging(null);
        setDropTarget(null);
      }}
      onDragOver={(e) => {
        const source = dragging;
        if (source && source !== branch.name) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'link';
          setDropTarget((t) => (t === branch.name ? t : branch.name));
        }
      }}
      onDragLeave={() => setDropTarget((t) => (t === branch.name ? null : t))}
      onDrop={(e) => {
        e.preventDefault();
        const source = e.dataTransfer.getData('text/angkorgit-branch');
        setDropTarget(null);
        setDragging(null);
        if (source && source !== branch.name) {
          const target = branch.name;
          setDropAction({ source, target });
          void ipc
            .mergeCanFastForward(path, target, source)
            .then((canFf) => {
              setDropAction((cur) =>
                cur && cur.source === source && cur.target === target ? { ...cur, canFf } : cur,
              );
            })
            .catch(() => undefined);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setBranchMenu({ x: e.clientX, y: e.clientY, branch });
      }}
      style={{ paddingLeft: 28 + depth * 14 }}
      className={cn(
        'group relative flex cursor-grab items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-surface-raised active:cursor-grabbing',
        filters.branch === branch.name && 'bg-surface-raised',
        branch.isHead &&
          'font-medium text-primary before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:rounded-full before:bg-primary',
        branch.isHead &&
          (filters.branch === branch.name
            ? 'bg-primary/20 hover:bg-primary/25'
            : 'bg-primary/10 hover:bg-primary/15'),
        dragging === branch.name && 'opacity-40',
        dropTarget === branch.name && 'bg-primary/10 ring-1 ring-inset ring-primary/60',
      )}
      title={`${branch.name} — drag onto another branch to merge or rebase`}
    >
      <button
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onDoubleClick={() => {
          const held = heldBy.get(branch.name);
          if (held) openWorktree(held);
          else
            void act(`Checkout ${branch.name}`, () => ipc.checkout(path, branch.name), {
              kind: 'checkout',
            });
        }}
        onClick={() =>
          setFilters(path, { branch: filters.branch === branch.name ? '' : branch.name })
        }
        title={
          heldBy.has(branch.name)
            ? `${branch.name} — checked out in worktree ${heldBy.get(branch.name)?.name}; double-click to switch there`
            : `${branch.name} — click to filter graph, double-click to checkout`
        }
      >
        <HeadMark active={branch.isHead} />
        <span className="min-w-0 truncate">{label}</span>
        {heldBy.has(branch.name) && (
          <FolderTree
            className="size-3 shrink-0 text-faint"
            aria-label={`Checked out in worktree ${heldBy.get(branch.name)?.name}`}
          />
        )}
        {branch.ahead > 0 && <Badge tone="primary">↑{capCount(branch.ahead)}</Badge>}
        {branch.behind > 0 && <Badge tone="info">↓{capCount(branch.behind)}</Badge>}
      </button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
        aria-label={`${branch.name} actions`}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          setBranchMenu({ x: rect.left, y: rect.bottom + 4, branch });
        }}
      >
        <MoreHorizontal className="size-3.5" />
      </Button>
    </div>
  );

  const renderRemoteBranch = (branch: BranchInfo, label: string, depth: number) => (
    <div
      key={branch.name}
      draggable
      onDragStart={(e) => {
        setDragging(branch.name);
        e.dataTransfer.setData('text/angkorgit-branch', branch.name);
        e.dataTransfer.effectAllowed = 'link';
      }}
      onDragEnd={() => {
        setDragging(null);
        setDropTarget(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setBranchMenu({ x: e.clientX, y: e.clientY, branch });
      }}
      style={{ paddingLeft: 28 + depth * 14 }}
      className={cn(
        'group flex cursor-grab items-center gap-2 rounded-md px-2 py-1 text-sm text-muted hover:bg-surface-raised active:cursor-grabbing',
        dragging === branch.name && 'opacity-40',
      )}
      title={`${branch.name} — drag onto a local branch to merge or rebase`}
    >
      <button
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onDoubleClick={() =>
          void act(`Checkout ${branch.name}`, () => ipc.checkout(path, branch.name), {
            kind: 'checkout',
          })
        }
        title={`${branch.name} — double-click to checkout`}
      >
        <HeadMark active={false} />
        <span className="min-w-0 truncate">{label}</span>
      </button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
        aria-label={`${branch.name} actions`}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          setBranchMenu({ x: rect.left, y: rect.bottom + 4, branch });
        }}
      >
        <MoreHorizontal className="size-3.5" />
      </Button>
    </div>
  );

  const renderTree = (
    nodes: BranchTreeNode[],
    depth: number,
    kind: 'local' | 'remote',
  ): React.ReactNode =>
    nodes.map((node) => {
      if (node.branch) {
        return kind === 'local'
          ? renderLocalBranch(node.branch, node.key, depth)
          : renderRemoteBranch(node.branch, node.key, depth);
      }
      const expanded = expandedFolders.has(node.path);
      const remote =
        kind === 'remote' && depth === 0 ? remotes.find((r) => r.name === node.key) : undefined;
      return (
        <div key={`folder:${node.path}`}>
          <div
            className="group flex items-center rounded-md hover:bg-surface-raised"
            onContextMenu={
              remote
                ? (e) => {
                    e.preventDefault();
                    setRemoteMenu({ x: e.clientX, y: e.clientY, remote });
                  }
                : undefined
            }
          >
            <button
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted"
              style={{ paddingLeft: 10 + depth * 14 }}
              onClick={() => toggleFolder(node.path)}
              title={remote ? `${remote.name} — ${remote.url}` : node.path}
            >
              <ChevronRight
                className={cn(
                  'size-3.5 shrink-0 text-faint transition-transform duration-150',
                  expanded && 'rotate-90',
                )}
              />
              {remote ? (
                <Cloud
                  className={cn('size-3.5 shrink-0', expanded ? 'text-primary/70' : 'text-faint')}
                />
              ) : expanded ? (
                <FolderOpen className="size-3.5 shrink-0 text-primary/70" />
              ) : (
                <Folder className="size-3.5 shrink-0 text-faint" />
              )}
              <span className="min-w-0 truncate">{node.key}</span>
              <span className="text-[10px] text-faint">{leafCount(node)}</span>
            </button>
            {remote && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="mr-0.5 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                aria-label={`Remote ${remote.name} actions`}
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setRemoteMenu({ x: rect.left, y: rect.bottom + 4, remote });
                }}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            )}
          </div>
          {expanded && renderTree(node.children, depth + 1, kind)}
        </div>
      );
    });

  const renderBranchlessRemote = (remote: RemoteInfo) => (
    <div
      key={`remote:${remote.name}`}
      className="group flex items-center rounded-md hover:bg-surface-raised"
      onContextMenu={(e) => {
        e.preventDefault();
        setRemoteMenu({ x: e.clientX, y: e.clientY, remote });
      }}
    >
      <div
        className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1 text-sm text-muted"
        style={{ paddingLeft: 10 }}
        title={`${remote.name} — ${remote.url} (no branches fetched yet)`}
      >
        <span className="size-3.5 shrink-0" />
        <Cloud className="size-3.5 shrink-0 text-faint" />
        <span className="min-w-0 truncate">{remote.name}</span>
        <span className="text-[10px] text-faint">0</span>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="mr-0.5 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
        aria-label={`Remote ${remote.name} actions`}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          setRemoteMenu({ x: rect.left, y: rect.bottom + 4, remote });
        }}
      >
        <MoreHorizontal className="size-3.5" />
      </Button>
    </div>
  );

  return (
    <aside
      className="flex h-full flex-col bg-surface"
      aria-label="Branches and refs"
      {...(preview ? { 'data-preview-sidebar': '' } : {})}
    >
      <PaneHeader>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Filter refs…"
          className="min-w-0 flex-1"
        />
        <Hint label={canCollapse ? 'Collapse all sections' : 'Expand all sections'}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-faint hover:text-foreground"
            aria-label={canCollapse ? 'Collapse all sections' : 'Expand all sections'}
            onClick={canCollapse ? collapseAll : expandAll}
          >
            {canCollapse ? (
              <ChevronsDownUp className="size-3.5" />
            ) : (
              <ChevronsUpDown className="size-3.5" />
            )}
          </Button>
        </Hint>
        {preview && (
          <Hint label="Back to graph">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Back to graph"
              onClick={() => useUi.getState().setPreviewSidebarOpen(false)}
            >
              <X className="size-4" />
            </Button>
          </Hint>
        )}
      </PaneHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-2">
        <Section
          {...section('branches')}
          icon={<GitBranch className="size-3.5" />}
          title="Branches"
          count={locals.length}
          onContextMenu={(e) => {
            e.preventDefault();
            setBranchSectionMenu({ x: e.clientX, y: e.clientY });
          }}
          action={
            <span className="flex items-center">
              <Hint label="Branch actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Branch actions"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setBranchSectionMenu({ x: rect.left, y: rect.bottom + 4 });
                  }}
                >
                  <MoreHorizontal className="size-3.5" />
                </Button>
              </Hint>
              <Hint label="New branch">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="New branch"
                  onClick={() => openDialog('createBranch')}
                >
                  <GitBranchPlus className="size-3.5" />
                </Button>
              </Hint>
            </span>
          }
        >
          {repoRefreshing && locals.length === 0 && (
            <div className="flex flex-col gap-1.5 py-1 pl-7 pr-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-surface-raised" />
              ))}
            </div>
          )}
          {q
            ? locals
                .slice(0, FLAT_FILTER_CAP)
                .map((branch) => renderLocalBranch(branch, branch.name, 0))
            : renderTree(localTree, 0, 'local')}
          {q && locals.length > FLAT_FILTER_CAP && (
            <div className="px-2 py-1 pl-7 text-xs text-faint">
              +{locals.length - FLAT_FILTER_CAP} more…
            </div>
          )}
          {noFilterMatches && (
            <div className="px-2 py-1 pl-7 text-xs text-faint">No refs match the filter.</div>
          )}
        </Section>
        {spacerAfter('branches')}

        <Section
          {...section('worktrees')}
          icon={<FolderTree className="size-3.5" />}
          title="Worktrees"
          count={worktrees.length}
          action={
            <span className="flex items-center">
              {worktrees.some((w) => w.isMissing) && (
                <Hint label="Forget worktrees whose folder is gone">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Prune missing worktrees"
                    onClick={() => void act('Prune worktrees', () => ipc.worktreePrune(path))}
                  >
                    <Eraser className="size-3.5" />
                  </Button>
                </Hint>
              )}
              <Hint label="New worktree">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="New worktree"
                  onClick={() => openDialog('createWorktree')}
                >
                  <FolderPlus className="size-3.5" />
                </Button>
              </Hint>
            </span>
          }
        >
          {repoRefreshing && worktrees.length === 0 && (
            <div className="flex flex-col gap-1.5 py-1 pl-7 pr-3">
              {[0, 1].map((i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-surface-raised" />
              ))}
            </div>
          )}
          {!repoRefreshing && worktrees.length <= 1 && (
            <SidebarEmpty
              icon={<FolderTree />}
              title="Two branches, two folders"
              description="Fix a bug or run an agent beside your work. No stashing."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => openDialog('createWorktree')}
                >
                  <FolderPlus className="size-3.5" /> New worktree
                </Button>
              }
            />
          )}
          {worktrees.length > 1 && filteredWorktrees.map(renderWorktree)}
          {worktrees.length > 1 && q && filteredWorktrees.length === 0 && (
            <div className="px-2 py-1 pl-7 text-xs text-faint">No worktrees match the filter.</div>
          )}
        </Section>
        {spacerAfter('worktrees')}

        {showPullRequestSection && forgeRemote && (
          <>
            <Section
              {...section('pullRequests')}
              icon={<GitPullRequest className="size-3.5" />}
              title={forgeNoun(forgeRemote.kind, { plural: true, capitalize: true })}
              count={filteredPrs.length}
              action={
                <span className="flex items-center">
                  <Hint label="Refresh pull requests">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Refresh pull requests"
                      onClick={() => void useForge.getState().load(true)}
                    >
                      <RefreshCw className={cn('size-3.5', forgeLoading && 'animate-spin')} />
                    </Button>
                  </Hint>
                  <Hint label="Create pull request">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Create pull request"
                      onClick={() => openDialog('createPullRequest')}
                    >
                      <GitPullRequestCreate className="size-3.5" />
                    </Button>
                  </Hint>
                </span>
              }
            >
              {!forgeAccount && forgeLoadedAt !== null && (
                <button
                  className="w-full rounded-md px-2 py-1 pl-7 text-left text-xs text-muted [overflow-wrap:anywhere] hover:bg-surface-raised"
                  onClick={() => openDialog('settings')}
                >
                  Connect a {forgeRemote.host} account in Settings → Authentication to see{' '}
                  {forgeNoun(forgeRemote.kind, { plural: true })}.
                </button>
              )}
              {forgeAccount && forgeError && (
                <button
                  className="w-full rounded-md px-2 py-1 pl-7 text-left text-xs text-muted [overflow-wrap:anywhere] hover:bg-surface-raised"
                  title={forgeErrorDetail ?? forgeError}
                  onClick={() => void useForge.getState().load(true)}
                >
                  {forgeError}
                  <span className="mt-0.5 block text-primary">Click to retry</span>
                </button>
              )}
              {forgeAccount && !forgeError && filteredPrs.length === 0 && !forgeLoading && (
                <div className="px-2 py-1 pl-7 text-xs text-faint">
                  No open {forgeNoun(forgeRemote.kind, { plural: true })}
                </div>
              )}
              {forgeLoading && filteredPrs.length === 0 && (
                <div className="flex items-center gap-2 px-2 py-1 pl-7 text-xs text-faint">
                  <Logo size={14} animated="loop" className="logo-draw-loop shrink-0" />
                  Loading…
                </div>
              )}
              {filteredPrs.map((pr) => (
                <div
                  key={pr.number}
                  className="group flex items-center gap-2 rounded-md px-2 py-1 pl-7 text-sm hover:bg-surface-raised"
                  title={`#${pr.number} ${pr.title} — ${pr.author} wants to merge ${pr.sourceBranch} into ${pr.targetBranch}. Double-click to check out, right-click for actions.`}
                  onDoubleClick={() => checkoutPullRequest(pr)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setPrMenu({ x: e.clientX, y: e.clientY, pr });
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-faint">#{pr.number}</span> {pr.title}
                  </span>
                  {pr.isDraft && <Badge>Draft</Badge>}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                    aria-label={`Pull request #${pr.number} actions`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setPrMenu({ x: rect.left, y: rect.bottom + 4, pr });
                    }}
                  >
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </div>
              ))}
            </Section>
            {spacerAfter('pullRequests')}
          </>
        )}

        <Section
          {...section('remotes')}
          icon={<Cloud className="size-3.5" />}
          title="Remotes"
          count={remoteBranches.length}
          action={
            <span className="flex items-center">
              <Hint label={`Fetch ${selectRemoteForFetch(remotes)}`}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Fetch ${selectRemoteForFetch(remotes)}`}
                  disabled={busy || remotes.length === 0}
                  onClick={() => {
                    if (!repo) return;
                    void fetchOperation({
                      path: repo.path,
                      branches,
                      remotes,
                      source: 'sidebar-remotes',
                    });
                  }}
                >
                  <ArrowDownToLine className="size-3.5" />
                </Button>
              </Hint>
              <Hint label="Edit remotes">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit remotes"
                  onClick={() => openDialog('editRemotes')}
                >
                  <Pencil className="size-3.5" />
                </Button>
              </Hint>
            </span>
          }
        >
          {remotes.length === 0 && !hasRemoteBranches && !repoRefreshing && (
            <SidebarEmpty
              icon={<Cloud />}
              title="No remotes"
              description="This repository lives only on this machine. Add a remote to push, pull and open pull requests."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => openDialog('editRemotes')}
                >
                  <Cloud className="size-3.5" /> Add remote
                </Button>
              }
            />
          )}
          {q
            ? remoteBranches
                .slice(0, FLAT_FILTER_CAP)
                .map((branch) => renderRemoteBranch(branch, branch.name, 0))
            : renderTree(remoteTree, 0, 'remote')}
          {q && remoteBranches.length > FLAT_FILTER_CAP && (
            <div className="px-2 py-1 pl-7 text-xs text-faint">
              +{remoteBranches.length - FLAT_FILTER_CAP} more…
            </div>
          )}
          {!q &&
            remotes
              .filter((r) => !remoteTree.some((node) => !node.branch && node.key === r.name))
              .map(renderBranchlessRemote)}
        </Section>
        {spacerAfter('remotes')}

        <Section
          icon={<TagIcon className="size-3.5" />}
          title="Tags"
          count={filteredTags.length}
          {...section('tags')}
          action={
            <span className="flex items-center gap-0.5">
              <Hint label="Manage tags">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Manage tags"
                  onClick={() => useUi.getState().setTagsPanelOpen(true)}
                >
                  <Search className="size-3.5" />
                </Button>
              </Hint>
              <Hint label="New tag">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="New tag"
                  onClick={() => openDialog('createTag')}
                >
                  <TagPlus className="size-3.5" />
                </Button>
              </Hint>
            </span>
          }
        >
          {tags.length === 0 && !repoRefreshing && (
            <SidebarEmpty
              icon={<TagIcon />}
              title="No tags yet"
              description="Mark releases and milestones so they stand out in the graph."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => openDialog('createTag')}
                >
                  <TagPlus className="size-3.5" /> New tag
                </Button>
              }
            />
          )}
          {filteredTags.map((tag) => {
            const toPush = unpushedTagSet.has(tag.name);
            const unpushedLabel = 'This tag has not been pushed to the remote repository';
            return (
              <div
                key={tag.name}
                className="group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 pl-7 text-sm hover:bg-surface-raised"
                onClick={() => useGraph.getState().select(tag.targetOid)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTagMenu({ x: e.clientX, y: e.clientY, tag });
                }}
              >
                <span
                  className="min-w-0 flex-1 truncate"
                  title={`${tag.message ?? tag.name} — click to show the commit, right-click for actions`}
                >
                  {tag.name}
                </span>
                {toPush ? (
                  <Hint label={unpushedLabel} side="right">
                    <span
                      role="img"
                      aria-label={unpushedLabel}
                      className="flex size-4 shrink-0 items-center justify-center rounded-full bg-surface-raised text-foreground"
                    >
                      <ArrowUp className="size-2.5" strokeWidth={2.75} aria-hidden />
                    </span>
                  </Hint>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                  aria-label={`${tag.name} actions`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setTagMenu({ x: rect.left, y: rect.bottom + 4, tag });
                  }}
                >
                  <MoreHorizontal className="size-3.5" />
                </Button>
              </div>
            );
          })}
        </Section>
        {spacerAfter('tags')}

        <Section
          icon={<Archive className="size-3.5" />}
          title="Stashes"
          count={stashes.length}
          {...section('stashes')}
          action={
            <Hint label="New stash">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="New stash"
                onClick={() => openDialog('createStash')}
              >
                <Archive className="size-3.5" />
              </Button>
            </Hint>
          }
        >
          {stashes.length === 0 && !repoRefreshing && (
            <SidebarEmpty
              icon={<Archive />}
              title="Nothing stashed"
              description="Set changes aside without committing, then pop them back later."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => openDialog('createStash')}
                >
                  <Archive className="size-3.5" /> Stash changes
                </Button>
              }
            />
          )}
          {stashes.map((stash) => (
            <div
              key={stash.oid}
              className="group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 pl-7 text-sm hover:bg-surface-raised"
              onClick={() => useGraph.getState().select(stash.oid)}
              onContextMenu={(e) => {
                e.preventDefault();
                setStashMenu({ x: e.clientX, y: e.clientY, stash });
              }}
            >
              <span
                className="min-w-0 flex-1 truncate"
                title={`${stash.message} — click to preview, right-click for actions`}
              >
                {stash.message}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                aria-label="Stash actions"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setStashMenu({ x: rect.left, y: rect.bottom + 4, stash });
                }}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </div>
          ))}
        </Section>
        {spacerAfter('stashes')}

        {submodules.length > 0 && (
          <>
            <Section
              {...section('submodules')}
              icon={<Boxes className="size-3.5" />}
              title="Submodules"
              count={submodules.length}
            >
              {submodules.map((sub) => (
                <div
                  key={sub.name}
                  className="group flex cursor-default items-center gap-2 rounded-md px-2 py-1 pl-7 text-sm text-muted hover:bg-surface-raised"
                  title={sub.url ?? sub.path}
                  onDoubleClick={() => openSubmodule(sub)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setSubMenu({ x: e.clientX, y: e.clientY, sub });
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{sub.path}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                    aria-label={`${sub.name} actions`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setSubMenu({ x: rect.left, y: rect.bottom + 4, sub });
                    }}
                  >
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </div>
              ))}
            </Section>
            {spacerAfter('submodules')}
          </>
        )}
      </div>

      {subMenu && (
        <ContextMenu x={subMenu.x} y={subMenu.y} onClose={() => setSubMenu(null)}>
          <DropdownMenuSubject className="font-mono">{subMenu.sub.path}</DropdownMenuSubject>
          <DropdownMenuItem onClick={() => openSubmodule(subMenu.sub)}>
            <FolderGit2 /> Open as repository
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              const sub = subMenu.sub;
              void act(`Update ${sub.name}`, () => ipc.submoduleUpdate(path, sub.name));
            }}
          >
            <ListRestart /> Update (checkout recorded commit)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard.writeText(`${path}/${subMenu.sub.path}`);
              toast.success('Path copied');
            }}
          >
            <Copy /> Copy path
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {prMenu && (
        <ContextMenu x={prMenu.x} y={prMenu.y} onClose={() => setPrMenu(null)}>
          <DropdownMenuSubject>
            #{prMenu.pr.number} {prMenu.pr.title}
          </DropdownMenuSubject>
          <DropdownMenuItem onClick={() => checkoutPullRequest(prMenu.pr)}>
            <Check /> Checkout
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void openExternal(prMenu.pr.url)}>
            <Cloud /> Open in browser
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard.writeText(prMenu.pr.url);
              toast.success('URL copied');
            }}
          >
            <Copy /> Copy URL
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {tagMenu && (
        <ContextMenu x={tagMenu.x} y={tagMenu.y} onClose={() => setTagMenu(null)}>
          <DropdownMenuSubject className="font-mono">{tagMenu.tag.name}</DropdownMenuSubject>
          <DropdownMenuItem
            onClick={() => {
              const tag = tagMenu.tag;
              void act(`Checkout ${tag.name}`, () => ipc.checkoutDetached(path, tag.name), {
                kind: 'checkout',
              });
            }}
          >
            <Check /> Checkout (detached)
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              const tag = tagMenu.tag;
              void act(`Push tag ${tag.name}`, () =>
                ipc.pushTag(path, remotes[0]?.name ?? 'origin', tag.name),
              );
            }}
          >
            <Cloud /> Push to remote
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            destructive
            onClick={() => {
              const tag = tagMenu.tag;
              void act(`Delete tag ${tag.name}`, () => ipc.tagDelete(path, tag.name));
            }}
          >
            <TagMinus /> Delete tag
          </DropdownMenuItem>
          {remotes[0] && (
            <DropdownMenuItem
              destructive
              onClick={() => {
                const tag = tagMenu.tag;
                const remote = remotes[0]?.name;
                if (!remote) return;
                void requestDeleteLocalAndRemote({
                  kind: 'tag',
                  name: tag.name,
                  remote,
                  remoteName: tag.name,
                  oid: tag.targetOid,
                });
              }}
            >
              <TagMinus /> Delete tag locally and remotely…
            </DropdownMenuItem>
          )}
        </ContextMenu>
      )}

      {stashMenu && (
        <ContextMenu x={stashMenu.x} y={stashMenu.y} onClose={() => setStashMenu(null)}>
          <DropdownMenuSubject className="max-w-72">{stashMenu.stash.message}</DropdownMenuSubject>
          <DropdownMenuItem
            onClick={() => {
              const stash = stashMenu.stash;
              void act('Apply stash', () => ipc.stashApply(path, stash.index));
            }}
          >
            <Play /> Apply stash
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              const stash = stashMenu.stash;
              void act('Pop stash', () => ipc.stashPop(path, stash.index));
            }}
          >
            <Undo2 /> Pop stash
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            destructive
            onClick={() => {
              const stash = stashMenu.stash;
              void act('Drop stash', () => ipc.stashDrop(path, stash.index));
            }}
          >
            <ArchiveX /> Drop stash
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {worktreeMenu && (
        <ContextMenu x={worktreeMenu.x} y={worktreeMenu.y} onClose={() => setWorktreeMenu(null)}>
          <DropdownMenuSubject className="max-w-72 font-mono">
            {worktreeMenu.worktree.path}
          </DropdownMenuSubject>
          <DropdownMenuItem
            disabled={worktreeMenu.worktree.isCurrent || worktreeMenu.worktree.isMissing}
            onClick={() => openWorktree(worktreeMenu.worktree)}
          >
            <FolderTree />{' '}
            {worktreeMenu.worktree.isCurrent ? 'Open in this tab' : 'Switch to this worktree'}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={worktreeMenu.worktree.isMissing}
            onClick={() => void ipc.revealPath(worktreeMenu.worktree.path)}
          >
            <FolderOpen /> {isMac ? 'Reveal in Finder' : 'Show in file manager'}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard.writeText(worktreeMenu.worktree.path);
              toast.success('Path copied');
            }}
          >
            <Copy /> Copy path
          </DropdownMenuItem>
          {!worktreeMenu.worktree.isMain && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                onClick={() => void removeWorktree(worktreeMenu.worktree)}
              >
                {worktreeMenu.worktree.isMissing ? (
                  <>
                    <Eraser /> Forget missing worktree
                  </>
                ) : (
                  <>
                    <FolderMinus /> Remove worktree…
                  </>
                )}
              </DropdownMenuItem>
            </>
          )}
        </ContextMenu>
      )}

      {remoteMenu && (
        <ContextMenu x={remoteMenu.x} y={remoteMenu.y} onClose={() => setRemoteMenu(null)}>
          <DropdownMenuSubject className="font-mono">{remoteMenu.remote.name}</DropdownMenuSubject>
          <DropdownMenuItem
            onClick={() => {
              const r = remoteMenu.remote;
              void act(`Fetch ${r.name}`, () => ipc.fetch(path, r.name, true, true));
            }}
          >
            <ArrowDownToLine /> Fetch {remoteMenu.remote.name}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog('editRemotes')}>
            <Pencil /> Edit remotes…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            destructive
            onClick={() => {
              const r = remoteMenu.remote;
              void confirmDialog({
                title: `Remove remote "${r.name}"?`,
                description:
                  'The remote and its remote-tracking branches are removed from this repository. Nothing is deleted on the server.',
                confirmLabel: 'Remove remote',
                destructive: true,
              }).then((ok) => {
                if (ok) void act(`Remove ${r.name}`, () => ipc.remoteRemove(path, r.name));
              });
            }}
          >
            <CloudOff /> Remove remote…
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {branchSectionMenu && (
        <ContextMenu
          x={branchSectionMenu.x}
          y={branchSectionMenu.y}
          onClose={() => setBranchSectionMenu(null)}
        >
          <DropdownMenuItem destructive onClick={() => void openDeleteBranches(refreshAll)}>
            <GitBranchMinus /> Delete branches…
          </DropdownMenuItem>
        </ContextMenu>
      )}

      {branchMenu && (
        <ContextMenu x={branchMenu.x} y={branchMenu.y} onClose={() => setBranchMenu(null)}>
          <DropdownMenuSubject className="font-mono">{branchMenu.branch.name}</DropdownMenuSubject>
          {branchMenuHeld ? (
            <DropdownMenuItem onClick={() => openWorktree(branchMenuHeld)}>
              <FolderTree /> Switch to worktree {branchMenuHeld.name}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              disabled={branchMenu.branch.isHead}
              onClick={() =>
                void act(
                  `Checkout ${branchMenu.branch.name}`,
                  () => ipc.checkout(path, branchMenu.branch.name),
                  {
                    kind: 'checkout',
                  },
                )
              }
            >
              <Check /> Checkout
            </DropdownMenuItem>
          )}
          {!branchMenu.branch.isHead && !branchMenuHeld && (
            <DropdownMenuItem
              onClick={() => openDialog('createWorktree', { branch: branchMenu.branch.name })}
            >
              <FolderTree /> Open in new worktree…
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={branchMenu.branch.isHead}
            onClick={() =>
              void act(
                `Merge ${branchMenu.branch.name}`,
                () => ipc.merge(path, branchMenu.branch.name, true),
                {
                  kind: 'merge',
                },
              )
            }
          >
            <GitMerge /> Merge into current
          </DropdownMenuItem>
          {!branchMenu.branch.isRemote && (
            <DropdownMenuItem
              disabled={branchMenu.branch.isHead}
              onClick={() =>
                void act(
                  `Rebase onto ${branchMenu.branch.name}`,
                  () => ipc.rebase(path, branchMenu.branch.name),
                  {
                    kind: 'rebase',
                  },
                )
              }
            >
              <ListRestart /> Rebase current onto this
            </DropdownMenuItem>
          )}
          {!branchMenu.branch.isRemote && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!branchMenu.branch.upstream}
                onClick={() =>
                  void act(`Pull ${branchMenu.branch.name}`, () =>
                    ipc.pullBranch(path, branchMenu.branch.name),
                  )
                }
              >
                <ArrowDownToLine /> Pull
                {branchMenu.branch.behind > 0 && (
                  <Badge tone="info">↓{capCount(branchMenu.branch.behind)}</Badge>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  void act(`Push ${branchMenu.branch.name}`, () =>
                    pushOperation(
                      {
                        path,
                        branches,
                        remotes,
                        source: 'sidebar-branch-menu',
                      },
                      { branch: branchMenu.branch.name, label: `Push ${branchMenu.branch.name}` },
                    ),
                  )
                }
              >
                <ArrowUpFromLine /> Push
                {branchMenu.branch.ahead > 0 && (
                  <Badge tone="primary">↑{capCount(branchMenu.branch.ahead)}</Badge>
                )}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openDialog('createBranch', branchMenu.branch.targetOid)}>
            <GitBranchPlus /> Create branch here…
          </DropdownMenuItem>
          {!branchMenu.branch.isRemote && (
            <>
              <DropdownMenuItem onClick={() => openDialog('rename', branchMenu.branch.name)}>
                <Pencil /> Rename…
              </DropdownMenuItem>
              <DropdownMenuItem
                destructive
                disabled={branchMenu.branch.isHead}
                onClick={() =>
                  void act(
                    `Delete branch ${branchMenu.branch.name}`,
                    () => ipc.deleteBranch(path, branchMenu.branch.name, false),
                    {
                      kind: 'branchDelete',
                      extra: { branch: branchMenu.branch.name, oid: branchMenu.branch.targetOid },
                    },
                  )
                }
              >
                <GitBranchMinus /> Delete branch
              </DropdownMenuItem>
              {deleteRemoteFor(branchMenu.branch.name, branchMenu.branch.upstream) && (
                <DropdownMenuItem
                  destructive
                  disabled={branchMenu.branch.isHead}
                  onClick={() => {
                    const branch = branchMenu.branch;
                    const target = deleteRemoteFor(branch.name, branch.upstream);
                    if (!target) return;
                    void requestDeleteLocalAndRemote({
                      kind: 'branch',
                      name: branch.name,
                      remote: target.remote,
                      remoteName: target.remoteName,
                      oid: branch.targetOid,
                      heldPath: heldBy.get(branch.name)?.path,
                    });
                  }}
                >
                  <GitBranchMinus /> Delete branch locally and remotely…
                </DropdownMenuItem>
              )}
            </>
          )}
        </ContextMenu>
      )}

      <Dialog open={dropAction !== null} onOpenChange={(o) => !o && setDropAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Badge tone="info" className="min-w-0 max-w-44">
                <span className="truncate">{dropAction?.source}</span>
              </Badge>
              <MoveRight className="size-3.5 shrink-0 text-faint" />
              <Badge tone="success" className="min-w-0 max-w-44">
                <span className="truncate">{dropAction?.target}</span>
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {dropAction && useRepo.getState().repo?.headBranch !== dropAction.target
                ? `${dropAction.target} will be checked out first when merging.`
                : 'Choose what to do with these branches.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              className="h-auto justify-start whitespace-normal py-2"
              onClick={() =>
                dropAction && void dropMerge(dropAction.source, dropAction.target, true)
              }
            >
              <GitMerge className="shrink-0" />
              <span className="flex min-w-0 flex-col items-start gap-0.5 text-left">
                <span className="max-w-full truncate">
                  Merge {dropAction?.source} into {dropAction?.target}
                </span>
                <span className="text-[11px] font-normal opacity-75">
                  Records a merge commit on {dropAction?.target}
                </span>
              </span>
            </Button>
            {dropAction?.canFf && (
              <Button
                variant="secondary"
                className="h-auto justify-start whitespace-normal py-2"
                onClick={() => void dropMerge(dropAction.source, dropAction.target, false)}
              >
                <FastForward className="shrink-0" />
                <span className="flex min-w-0 flex-col items-start gap-0.5 text-left">
                  <span className="max-w-full truncate">
                    Fast-forward {dropAction.target} to {dropAction.source}
                  </span>
                  <span className="text-[11px] font-normal text-muted">
                    Moves the branch pointer without creating a merge commit
                  </span>
                </span>
              </Button>
            )}
            {dropAction && !branches.find((b) => b.name === dropAction.source)?.isRemote && (
              <Button
                variant="secondary"
                className="h-auto justify-start whitespace-normal py-2"
                onClick={() => void dropRebase(dropAction.source, dropAction.target)}
              >
                <ListRestart className="shrink-0" />
                <span className="flex min-w-0 flex-col items-start gap-0.5 text-left">
                  <span className="max-w-full truncate">
                    Rebase {dropAction.source} onto {dropAction.target}
                  </span>
                  <span className="text-[11px] font-normal text-muted">
                    Replays {dropAction.source}'s commits on top of {dropAction.target} — rewrites
                    history
                  </span>
                </span>
              </Button>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDropAction(null)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
