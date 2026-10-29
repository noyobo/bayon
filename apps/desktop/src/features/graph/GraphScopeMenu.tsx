import type { BranchInfo, GraphScope } from '@bayon/core';
import { compareBranchNames } from '@bayon/core';
import {
  Checkbox,
  cn,
  fieldChromeClass,
  Hint,
  InputClearButton,
  Kbd,
  menuItemClass,
} from '@bayon/design-system';
import { Command } from 'cmdk';
import { Cloud, Locate, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { RelativeTime } from '@/components/RelativeTime';
import { ScrollView } from '@/components/ScrollView';
import { modKey } from '@/shared/utils';
import { graphScopeModeLabel } from './graphScopes';
import { useGraph } from './store';

const rowClass = cn(menuItemClass, 'w-full');

function ScopeCheck({ checked }: { checked: boolean }) {
  return (
    <span className="pointer-events-none" aria-hidden>
      <Checkbox tabIndex={-1} checked={checked} />
    </span>
  );
}

/**
 * Filter stays focused. cmdk moves the row. Checking does not close the popover.
 * Lazy: a static cmdk import from CommitGraph would land on the boot chunk.
 */
export function GraphScopeMenu({
  path,
  scope,
  showIncoming,
  branches,
  headOid,
  busy,
  headBranch,
  onScrollToHead,
  onRefresh,
}: {
  path: string;
  scope: GraphScope;
  showIncoming: boolean;
  branches: BranchInfo[];
  headOid: string;
  busy: boolean;
  headBranch: string | null;
  onScrollToHead: () => void;
  onRefresh: () => void;
}) {
  const selectCurrentScope = useGraph((s) => s.selectCurrentScope);
  const selectAllScope = useGraph((s) => s.selectAllScope);
  const toggleScopeRef = useGraph((s) => s.toggleScopeRef);
  const toggleIncoming = useGraph((s) => s.toggleIncoming);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const match = (name: string) => !q || name.toLowerCase().includes(q);
  const locals = branches
    .filter((branch) => !branch.isRemote && match(branch.name))
    .sort((a, b) => Number(b.isHead) - Number(a.isHead) || compareBranchNames(a.name, b.name));
  const remotes = branches
    .filter((branch) => branch.isRemote && match(branch.name))
    .sort((a, b) => compareBranchNames(a.name, b.name));
  const picked = scope.kind === 'refs' ? scope.names : [];

  return (
    <Command
      shouldFilter={false}
      label="Graph scope"
      className="flex min-h-0 flex-col"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || query === '') return;
        event.preventDefault();
        event.stopPropagation();
        setQuery('');
      }}
    >
      <div className="border-b border-border px-[var(--menu-pad)] py-[var(--menu-item-pad-y)]">
        <div className="truncate text-[length:var(--menu-font)] font-medium text-foreground">
          Graph scope
        </div>
        <div className="truncate text-xs text-menu-label">
          {graphScopeModeLabel(scope, headBranch)}
        </div>
      </div>
      <div className="p-[var(--menu-pad)]">
        <Hint
          side="right"
          triggerClassName="flex w-full"
          label="Upstream and base commits. Off walks only the checked-out branch."
        >
          <Command.Item
            value="incoming"
            onSelect={() => path && toggleIncoming(path)}
            className={rowClass}
          >
            <ScopeCheck checked={showIncoming} />
            <span className="min-w-0 flex-1 truncate text-left">Incoming changes</span>
          </Command.Item>
        </Hint>
        <Hint
          side="right"
          triggerClassName="flex w-full"
          label="Checked-out branch. Incoming changes adds the upstream and the base."
        >
          <Command.Item
            value="current"
            onSelect={() => path && selectCurrentScope(path)}
            className={rowClass}
          >
            <ScopeCheck checked={scope.kind === 'auto'} />
            <span className="min-w-0 flex-1 truncate text-left">Current branch</span>
          </Command.Item>
        </Hint>
        <Hint side="right" triggerClassName="flex w-full" label="Every branch, tag, and stash.">
          <Command.Item
            value="all"
            onSelect={() => path && selectAllScope(path)}
            className={rowClass}
          >
            <ScopeCheck checked={scope.kind === 'all'} />
            <span className="min-w-0 flex-1 truncate text-left">All branches</span>
          </Command.Item>
        </Hint>
      </div>
      <div className="border-t border-border p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Filter branches…"
            aria-label="Filter branches"
            className={cn(
              fieldChromeClass,
              'h-7 w-full pl-8 text-xs text-foreground',
              query && 'pr-7',
            )}
          />
          {query ? (
            <InputClearButton
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2"
              onClick={() => setQuery('')}
            />
          ) : null}
        </div>
      </div>
      <ScrollView topFlush className="max-h-72 border-t border-border">
        <Command.List className="p-[var(--menu-pad)]">
          {locals.length === 0 && remotes.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-faint">
              No branches match “{query.trim()}”.
            </div>
          ) : (
            <>
              {locals.map((branch) => (
                <Command.Item
                  key={branch.name}
                  value={`local ${branch.name}`}
                  onSelect={() =>
                    path && toggleScopeRef(path, branch.name, !picked.includes(branch.name))
                  }
                  className={rowClass}
                >
                  <ScopeCheck checked={picked.includes(branch.name)} />
                  <span className="min-w-0 flex-1 truncate text-left font-mono">{branch.name}</span>
                  <RelativeTime
                    time={branch.targetTime}
                    className="shrink-0 text-[10px] tabular-nums text-faint"
                  />
                </Command.Item>
              ))}
              {remotes.map((branch) => (
                <Command.Item
                  key={`remote:${branch.name}`}
                  value={`remote ${branch.name}`}
                  onSelect={() =>
                    path && toggleScopeRef(path, branch.name, !picked.includes(branch.name))
                  }
                  className={rowClass}
                >
                  <ScopeCheck checked={picked.includes(branch.name)} />
                  <Cloud className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-left font-mono">{branch.name}</span>
                  <RelativeTime
                    time={branch.targetTime}
                    className="shrink-0 text-[10px] tabular-nums text-faint"
                  />
                </Command.Item>
              ))}
            </>
          )}
        </Command.List>
      </ScrollView>
      <div className="border-t border-border p-[var(--menu-pad)]">
        <Command.Item
          value="head"
          disabled={!headOid}
          onSelect={onScrollToHead}
          className={rowClass}
        >
          <Locate />
          <span className="min-w-0 flex-1 truncate text-left">Scroll to HEAD</span>
        </Command.Item>
        <Command.Item
          value="refresh"
          disabled={!path || busy}
          onSelect={onRefresh}
          className={rowClass}
        >
          <RefreshCw />
          <span className="min-w-0 flex-1 truncate text-left">Refresh</span>
          <span className="ml-auto flex items-center gap-0.5">
            <Kbd className="h-4 min-w-4 px-1 text-[10px] font-normal">{modKey()}</Kbd>
            <Kbd className="h-4 min-w-4 px-1 text-[10px] font-normal">R</Kbd>
          </span>
        </Command.Item>
      </div>
    </Command>
  );
}
