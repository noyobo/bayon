import type { TagInfo } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { Command } from 'cmdk';
import { ArrowUp, Check, Cloud, Tag as TagIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { TagMinus } from '@/components/TagMinus';
import { TagPlus } from '@/components/TagPlus';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { runRepositoryNetworkOperation } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { PaletteShell } from './PaletteShell';

type PanelMode = { kind: 'list' } | { kind: 'tag'; tag: TagInfo };

const UNPUSHED_LABEL = 'This tag has not been pushed to the remote repository';

/**
 * Palette panel for Tags (⌘K → Manage tags…).
 * List → filter → Enter opens per-tag actions; Esc backs out of actions then closes.
 */
export function ManageTagsPanel() {
  const repo = useRepo((s) => s.repo);
  const tags = useRepo((s) => s.tags);
  const remotes = useRepo((s) => s.remotes);
  const unpushedTags = useRepo((s) => s.unpushedTags);
  const refresh = useRepo((s) => s.refresh);
  const tagsPanelOpen = useUi((s) => s.tagsPanelOpen);
  const setTagsPanelOpen = useUi((s) => s.setTagsPanelOpen);
  const openDialog = useUi((s) => s.openDialog);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<PanelMode>({ kind: 'list' });

  const unpushedSet = new Set(unpushedTags);
  const remote = remotes[0]?.name ?? 'origin';

  useEffect(() => {
    if (tagsPanelOpen) {
      setQuery('');
      setMode({ kind: 'list' });
    }
  }, [tagsPanelOpen]);

  const sorted = [...tags].sort((a, b) => {
    const au = unpushedSet.has(a.name) ? 0 : 1;
    const bu = unpushedSet.has(b.name) ? 0 : 1;
    if (au !== bu) return au - bu;
    return b.name.localeCompare(a.name);
  });

  const tagQuery = query.trim().toLowerCase();
  const filtered = tagQuery
    ? sorted.filter(
        (t) =>
          t.name.toLowerCase().includes(tagQuery) ||
          (t.message ?? '').toLowerCase().includes(tagQuery),
      )
    : sorted;

  const close = () => setTagsPanelOpen(false);

  const goToCommit = (tag: TagInfo) => {
    useGraph.getState().select(tag.targetOid);
    close();
  };

  const run = async (label: string, op: () => Promise<unknown>) => {
    if (!repo) return;
    try {
      const result = await op();
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
      await refresh();
      setMode({ kind: 'list' });
      setQuery('');
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const pushTag = (tag: TagInfo) => {
    if (!repo) return;
    void run(`Push tag ${tag.name}`, () =>
      runRepositoryNetworkOperation(repo.path, `Push tag ${tag.name}`, () =>
        ipc.pushTag(repo.path, remote, tag.name),
      ),
    );
  };

  const pushAllUnpushed = () => {
    if (!repo || unpushedTags.length === 0) return;
    void runRepositoryNetworkOperation(repo.path, 'Push tags', async () => {
      try {
        for (const name of unpushedTags) {
          await ipc.pushTag(repo.path, remote, name);
        }
        toast.success(
          unpushedTags.length === 1
            ? `Pushed tag ${unpushedTags[0]}`
            : `Pushed ${unpushedTags.length} tags`,
        );
        await refresh();
      } catch (error) {
        toast.error(`Push tags failed: ${(error as { message?: string }).message ?? error}`);
      }
    });
  };

  const deleteLocal = async (tag: TagInfo) => {
    if (!repo) return;
    const ok = await confirmDialog({
      title: `Delete tag "${tag.name}"?`,
      description: 'Removes the tag from this repository only. The remote is unchanged.',
      confirmLabel: 'Delete tag',
      destructive: true,
    });
    if (!ok) return;
    void run(`Delete tag ${tag.name}`, () => ipc.tagDelete(repo.path, tag.name));
  };

  const deleteLocalAndRemote = async (tag: TagInfo) => {
    if (!repo) return;
    const ok = await confirmDialog({
      title: `Delete tag "${tag.name}" locally and remotely?`,
      description: `Removes refs/tags/${tag.name} here and on ${remote}.`,
      confirmLabel: 'Delete tag locally and remotely',
      destructive: true,
    });
    if (!ok) return;
    void run(`Delete tag ${tag.name}`, () =>
      ipc.deleteTagLocalAndRemote(repo.path, tag.name, remote),
    );
  };

  const checkoutDetached = (tag: TagInfo) => {
    if (!repo) return;
    void run(`Checkout ${tag.name}`, () => ipc.checkoutDetached(repo.path, tag.name));
    close();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'n' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    }
    if (e.key === 'p' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
    }
  };

  useEffect(() => {
    if (!tagsPanelOpen || mode.kind !== 'tag') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setMode({ kind: 'list' });
      setQuery('');
    };
    document.addEventListener('keydown', onKey, { capture: true });
    return () => document.removeEventListener('keydown', onKey, { capture: true });
  }, [tagsPanelOpen, mode.kind]);

  const listLabel = mode.kind === 'list' ? 'Manage tags' : `Tag ${mode.tag.name}`;

  return (
    <PaletteShell
      open={tagsPanelOpen}
      onOpenChange={(open) => {
        if (!open) {
          setMode({ kind: 'list' });
          setQuery('');
        }
        setTagsPanelOpen(open);
      }}
      label={listLabel}
      search={query}
      onSearchChange={setQuery}
      searchPlaceholder={mode.kind === 'list' ? 'Filter tags…' : 'Filter actions…'}
      shouldFilter={mode.kind === 'tag'}
      headerIcon={<TagIcon />}
      dataAttribute="data-tags-panel-open"
      onSearchKeyDown={handleSearchKeyDown}
    >
      {mode.kind === 'list' ? (
        <>
          <Command.Group heading="Actions">
            <Command.Item
              value="create-tag"
              keywords={['new', 'add']}
              onSelect={() => {
                close();
                openDialog('createTag');
              }}
              className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
            >
              <TagPlus className="size-3.5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">Create tag…</span>
            </Command.Item>
            {unpushedTags.length > 0 && (
              <Command.Item
                value="push-all-unpushed-tags"
                keywords={['push', 'unpushed', 'remote']}
                onSelect={() => pushAllUnpushed()}
                className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
              >
                <Cloud className="size-3.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">
                  Push {unpushedTags.length} unpushed tag
                  {unpushedTags.length === 1 ? '' : 's'}
                </span>
              </Command.Item>
            )}
          </Command.Group>

          {filtered.length === 0 && tags.length === 0 ? (
            <div className="py-8 text-center text-sm text-faint">
              <p>No tags yet</p>
              <p className="mt-1 text-xs">Create a tag to mark a release or milestone.</p>
            </div>
          ) : filtered.length === 0 ? (
            <Command.Empty className="py-8 text-center text-sm text-faint">
              No tags match &quot;{query.trim()}&quot;.
            </Command.Empty>
          ) : (
            <Command.Group heading={`Tags · ${filtered.length}`}>
              {filtered.map((tag) => {
                const toPush = unpushedSet.has(tag.name);
                return (
                  <Command.Item
                    key={tag.name}
                    value={tag.name}
                    keywords={[tag.message ?? '', toPush ? 'unpushed' : '']}
                    onSelect={() => {
                      setMode({ kind: 'tag', tag });
                      setQuery('');
                    }}
                    className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
                  >
                    <TagIcon className="size-3.5 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate font-mono">{tag.name}</span>
                    {toPush ? (
                      <span
                        role="img"
                        aria-label={UNPUSHED_LABEL}
                        title={UNPUSHED_LABEL}
                        className="flex size-4 shrink-0 items-center justify-center rounded-pill bg-surface-raised text-foreground"
                      >
                        <ArrowUp className="size-2.5" strokeWidth={2.75} aria-hidden />
                      </span>
                    ) : null}
                    {tag.isAnnotated && (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-faint">
                        annotated
                      </span>
                    )}
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}
        </>
      ) : (
        <Command.Group heading={mode.tag.name}>
          <Command.Item
            value="go-to-commit"
            onSelect={() => goToCommit(mode.tag)}
            className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
          >
            <Check className="size-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">Go to commit</span>
            <span className="shrink-0 font-mono text-[10px] text-faint">
              {mode.tag.targetOid.slice(0, 7)}
            </span>
          </Command.Item>
          <Command.Item
            value="checkout-detached"
            onSelect={() => checkoutDetached(mode.tag)}
            className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
          >
            <Check className="size-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">Checkout (detached)</span>
          </Command.Item>
          <Command.Item
            value="push-tag"
            keywords={['remote', 'unpushed']}
            onSelect={() => pushTag(mode.tag)}
            className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-list-selected"
          >
            <Cloud className="size-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">Push to {remote}</span>
            {unpushedSet.has(mode.tag.name) && (
              <ArrowUp
                className={cn('size-3 shrink-0 text-foreground')}
                strokeWidth={2.75}
                aria-hidden
              />
            )}
          </Command.Item>
          <Command.Item
            value="delete-tag-local"
            keywords={['remove']}
            onSelect={() => void deleteLocal(mode.tag)}
            className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-danger data-[selected=true]:bg-list-selected"
          >
            <TagMinus className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">Delete tag…</span>
          </Command.Item>
          {remotes[0] && (
            <Command.Item
              value="delete-tag-local-and-remote"
              keywords={['remove', 'remote']}
              onSelect={() => void deleteLocalAndRemote(mode.tag)}
              className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-danger data-[selected=true]:bg-list-selected"
            >
              <TagMinus className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">Delete tag locally and remotely…</span>
            </Command.Item>
          )}
          <Command.Item
            value="back-to-tags"
            onSelect={() => {
              setMode({ kind: 'list' });
              setQuery('');
            }}
            className="flex cursor-default select-none items-center gap-3 rounded-shape px-2.5 py-2.5 text-sm text-muted data-[selected=true]:bg-list-selected"
          >
            <span className="min-w-0 flex-1 truncate">← Back to tags</span>
          </Command.Item>
        </Command.Group>
      )}
    </PaletteShell>
  );
}
