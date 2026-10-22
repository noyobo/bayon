import { tabLabels } from '@bayon/core';
import {
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  Hint,
  TabStrip,
} from '@bayon/design-system';
import { Copy, FolderOpen, FolderTree, Pin, PinOff, Plus, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { OpenInEditorButton } from '@/components/OpenInEditorButton';
import { OpenInTerminalButton } from '@/components/OpenInTerminalButton';
import { RepoMark } from '@/components/RepoMark';
import { ipc, isTauri, pickDirectory, startWindowDrag } from '@/core/ipc';
import { repoTabChangeDescription, useRepoTabStatus } from '@/features/repository/repoTabStatus';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { closeRepositoryTab } from '@/features/ui/closeActiveTab';
import { unpinnedAfter } from '@/features/ui/repoTabs';
import { useUi } from '@/features/ui/store';
import { useAfterPaint } from '@/shared/idle';
import { copyToClipboard } from '@/shared/opFeedback';
import { useShortcuts } from '@/shared/useShortcuts';
import { isMac } from '@/shared/utils';

function shortenHome(path: string): string {
  return path.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)(?=[/\\]|$)/, '~');
}

const TAB_HINT_DELAY_MS = 200;

function overlayBlocksTabs(): boolean {
  const ui = useUi.getState();
  return Boolean(ui.dialog || ui.paletteOpen || ui.conflictFile);
}

function terminalPanelHasFocus(): boolean {
  if (typeof document === 'undefined') return false;
  return !!document.querySelector('[data-terminal-focused="true"]');
}

function activate(path: string) {
  if (path === useRepo.getState().repo?.path) return;
  void useRepo
    .getState()
    .open(path)
    .catch((error) => {
      toast.error(`Could not open: ${(error as { message?: string }).message ?? error}`);
      useUi.getState().closeRepoTab(path);
      killTerminalSession(path);
    });
}

export function TitleBarOverlay() {
  const repo = useRepo((s) => s.repo);
  const counts = useRepoTabStatus((s) => s.counts);
  const painted = useAfterPaint();
  useEffect(() => {
    if (!painted) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import('@/features/repository/startRepoTabStatus').then(({ startRepoTabStatus }) => {
      if (!cancelled) stop = startRepoTabStatus();
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [painted]);
  const tabs = useUi((s) => s.repoTabs);
  const worktreeTabs = useUi((s) => s.worktreeTabs);
  const pinnedTabs = useUi((s) => s.pinnedTabs);
  const [draggingTab, setDraggingTab] = useState<string | null>(null);
  const [dropTab, setDropTab] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [tabMenu, setTabMenu] = useState<{ x: number; y: number; path: string } | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const stripRef = useRef<HTMLDivElement>(null!);
  const rowRef = useRef<HTMLDivElement>(null);

  const activePath = repo?.path ?? null;
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !activePath) return;
    strip
      .querySelector(`[data-tab-id="${CSS.escape(activePath)}"]`)
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [activePath, tabs]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const plus = row.querySelector<HTMLElement>('[data-open-repo]');
      const gap = 8;
      setAvailableWidth(Math.max(0, row.clientWidth - (plus?.offsetWidth ?? 0) - gap));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    measure();
    return () => ro.disconnect();
  }, [repo?.path]);

  useShortcuts(
    Array.from({ length: 9 }, (_, i) => ({
      combo: `mod+${i + 1}`,
      handler: () => {
        if (overlayBlocksTabs() || terminalPanelHasFocus()) return;
        const path = useUi.getState().repoTabs[i];
        if (path) activate(path);
      },
    })),
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hide = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      setShowHints(false);
    };
    const onDown = (event: KeyboardEvent) => {
      if (overlayBlocksTabs() || terminalPanelHasFocus()) {
        hide();
        return;
      }
      const isMod = event.key === 'Meta' || event.key === 'Control';
      if (isMod && !event.altKey && !event.shiftKey) {
        if (timer !== undefined) return;
        timer = setTimeout(() => {
          timer = undefined;
          if (!overlayBlocksTabs() && !terminalPanelHasFocus()) setShowHints(true);
        }, TAB_HINT_DELAY_MS);
        return;
      }
      hide();
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.key === 'Meta' || event.key === 'Control') hide();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', hide);
    return () => {
      hide();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', hide);
    };
  }, []);

  const close = (path: string) => {
    closeRepositoryTab(path);
  };

  const closeOthers = (keep: string) => {
    const doomed = tabs.filter((path) => path !== keep && !pinnedTabs.includes(path));
    if (doomed.length === 0) return;
    useUi.getState().closeOtherTabs(keep);
    for (const path of doomed) killTerminalSession(path);
    if (repo?.path && doomed.includes(repo.path)) activate(keep);
  };

  const closeRight = (from: string) => {
    const doomed = unpinnedAfter(tabs, pinnedTabs, from);
    if (doomed.length === 0) return;
    useUi.getState().closeTabsToTheRight(from);
    for (const path of doomed) killTerminalSession(path);
    if (repo?.path && doomed.includes(repo.path)) activate(from);
  };

  const addNew = () => {
    void (async () => {
      const dir = await pickDirectory('Open a repository');
      if (!dir) return;
      try {
        await useRepo.getState().open(dir);
      } catch (error) {
        toast.error(
          `Could not open repository: ${(error as { message?: string }).message ?? error}`,
        );
      }
    })();
  };

  const labels = tabLabels(tabs);

  if (!repo) return null;

  return (
    <Fragment>
      <div
        className="flex h-titlebar shrink-0 items-stretch px-island pt-titlebar-top"
        onPointerDown={startWindowDrag}
      >
        {/* Top of the Toolbar island: tabs sit in its gutter, so the two read as one plate.
            The traffic-light space is gutter too, so the first tab keeps both shoulders. */}
        <div
          className={cn(
            'relative isolate flex min-w-0 flex-1 items-stretch gap-titlebar-gap rounded-t-island bg-island pr-titlebar-x',
            !isMac && 'pl-titlebar-x',
          )}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 rounded-t-island bg-tab-gutter"
          />
          {isMac && <div data-tauri-drag-region className="h-full w-titlebar-controls shrink-0" />}
          <div
            ref={rowRef}
            data-tauri-drag-region
            className="flex h-full min-w-0 flex-1 items-stretch gap-titlebar-gap"
          >
            <div ref={stripRef} className="h-full min-w-0">
              <TabStrip
                items={tabs.map((path) => {
                  const { name, hint } = labels.get(path)!;
                  const pinned = pinnedTabs.includes(path);
                  const worktree = worktreeTabs.includes(path);
                  const count = counts[path];
                  const description = repoTabChangeDescription(count);
                  const markClass =
                    path === activePath
                      ? 'repo-tab-mark-active'
                      : 'repo-tab-mark-muted group-hover:repo-tab-mark-hover';
                  return {
                    id: path,
                    label: hint ? `${name} · ${hint}` : name,
                    pinned,
                    title: `${path}${worktree ? ' (worktree)' : ''}\n${description}`,
                    description,
                    icon: (
                      <span className="relative inline-flex shrink-0">
                        {worktree ? (
                          <FolderTree className="size-3" />
                        ) : (
                          <RepoMark name={name} size={20} className={markClass} />
                        )}
                        {pinned && count != null && count > 0 && (
                          <span
                            aria-hidden
                            data-repo-changes
                            className="absolute right-0 top-0 size-[var(--tab-change-size)] rounded-pill bg-tab-change ring-[length:var(--tab-change-ring-width)] ring-tab-change-ring"
                          />
                        )}
                      </span>
                    ),
                  };
                })}
                availableWidth={availableWidth}
                renderExtraContent={(item) => {
                  const count = counts[item.id];
                  return count != null && count > 0 ? (
                    <span
                      aria-hidden
                      data-repo-changes
                      className="size-[var(--tab-change-size)] shrink-0 rounded-pill bg-tab-change"
                    />
                  ) : null;
                }}
                activeId={repo?.path ?? null}
                onSelect={activate}
                onClose={close}
                showHints={showHints}
                hintContent={(index) => `${isMac ? '⌘' : 'Ctrl+'} ${index + 1}`}
                size="md"
                variant="connected"
                draggable
                onDragStart={(path, e) => {
                  setDraggingTab(path);
                  e.dataTransfer.setData('text/bayon-repo-tab', path);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingTab(null);
                  setDropTab(null);
                }}
                onDragOver={(path, e) => {
                  if (draggingTab && draggingTab !== path) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDropTab(path);
                  }
                }}
                onDragLeave={(path) => setDropTab((t) => (t === path ? null : t))}
                onDrop={(path, e) => {
                  e.preventDefault();
                  const source = e.dataTransfer.getData('text/bayon-repo-tab');
                  setDraggingTab(null);
                  setDropTab(null);
                  if (source && source !== path) useUi.getState().moveRepoTab(source, path);
                }}
                onContextMenu={(path, e) => {
                  setTabMenu({ x: e.clientX, y: e.clientY, path });
                }}
                onAuxClick={(path, e) => {
                  if (e.button === 1) close(path);
                }}
                onWheel={(e) => {
                  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    e.currentTarget.scrollLeft += e.deltaY;
                  }
                }}
                draggingId={draggingTab}
                dropTargetId={dropTab}
              />
            </div>
            <Hint label="Open another repository">
              <Button
                variant="ghost"
                size="icon-sm"
                data-open-repo
                className="no-drag shrink-0 self-center"
                aria-label="Open another repository"
                onClick={addNew}
              >
                <Plus className="size-4" />
              </Button>
            </Hint>
          </div>
          <OpenInTerminalButton />
          <OpenInEditorButton />
        </div>
      </div>
      {tabMenu && (
        <ContextMenu x={tabMenu.x} y={tabMenu.y} onClose={() => setTabMenu(null)}>
          <DropdownMenuSubject className="max-w-72 font-mono">
            {shortenHome(tabMenu.path)}
          </DropdownMenuSubject>
          {pinnedTabs.includes(tabMenu.path) ? (
            <DropdownMenuItem onClick={() => useUi.getState().unpinTab(tabMenu.path)}>
              <PinOff /> Unpin tab
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => useUi.getState().pinTab(tabMenu.path)}>
              <Pin /> Pin tab
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              void ipc.revealPath(tabMenu.path).catch((error) => {
                toast.error(
                  `Could not reveal the folder: ${(error as { message?: string }).message ?? error}`,
                );
              });
            }}
          >
            <FolderOpen /> {isMac ? 'Reveal in Finder' : 'Show in file manager'}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              void copyToClipboard(tabMenu.path, 'Path copied');
            }}
          >
            <Copy /> Copy path
          </DropdownMenuItem>
          {!isTauri() && (
            <DropdownMenuItem
              onClick={() => {
                const path = tabMenu.path;
                void import('@/core/demo').then(({ demoToggleRepoTabChange }) => {
                  demoToggleRepoTabChange(path);
                  if (useRepo.getState().repo?.path === path)
                    void useRepo.getState().refreshStatus();
                });
              }}
            >
              <FolderTree /> Simulate external change
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => close(tabMenu.path)}>
            <X /> Close tab
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={
              tabs.filter((path) => path !== tabMenu.path && !pinnedTabs.includes(path)).length ===
              0
            }
            onClick={() => closeOthers(tabMenu.path)}
          >
            <X /> Close other tabs
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={unpinnedAfter(tabs, pinnedTabs, tabMenu.path).length === 0}
            onClick={() => closeRight(tabMenu.path)}
          >
            <X /> Close tabs to the right
          </DropdownMenuItem>
        </ContextMenu>
      )}
    </Fragment>
  );
}
