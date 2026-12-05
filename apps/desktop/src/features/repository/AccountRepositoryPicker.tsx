import {
  type AccountRepository,
  type AccountRepositoryPage,
  listAccountRepositories,
  type RepositoryCursor,
} from '@bayon/core';
import { Button, SearchInput, Spinner } from '@bayon/design-system';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@bayon/design-system/select';
import { useEffect, useRef, useState } from 'react';
import { type HostingAccount, ipc } from '@/core/ipc';
import { useAccounts } from '@/features/settings/accounts';

export interface RepositorySelection {
  account: HostingAccount;
  repository: AccountRepository;
}

type PickerProps = {
  selected: RepositorySelection | null;
  onSelect: (selection: RepositorySelection | null) => void;
  disabled: boolean;
};

function accountKey({ host, username }: HostingAccount): string {
  return JSON.stringify([host, username]);
}

export function AccountRepositoryPicker(props: PickerProps) {
  const accounts = useAccounts((state) => state.accounts);
  const load = useAccounts((state) => state.load);
  const loading = useAccounts((state) => state.loading);
  const loadFailed = useAccounts((state) => state.loadFailed);
  const [key, setKey] = useState(() => (props.selected ? accountKey(props.selected.account) : ''));
  useEffect(() => {
    void load().catch(() => {});
  }, [load]);

  const account = accounts.find((entry) => accountKey(entry) === key) ?? accounts[0];
  if (!account) {
    if (loading)
      return (
        <p role="status" className="text-sm text-muted">
          Loading saved accounts…
        </p>
      );
    if (loadFailed) {
      return (
        <div>
          <p role="alert" className="text-sm text-danger">
            Could not load saved accounts.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void load(true).catch(() => {})}>
            Retry
          </Button>
        </div>
      );
    }
    return (
      <p className="text-sm text-muted">
        Connect an account in Settings → Authentication to browse its repositories.
      </p>
    );
  }

  return (
    <>
      <Select
        disabled={props.disabled}
        value={accountKey(account)}
        onValueChange={(value) => {
          setKey(value);
          props.onSelect(null);
        }}
      >
        <SelectTrigger aria-label="Saved account">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((entry) => (
            <SelectItem key={accountKey(entry)} value={accountKey(entry)}>
              {entry.username} · {entry.host}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <RepositoryList key={accountKey(account)} account={account} {...props} />
    </>
  );
}

type Request = { cursor: RepositoryCursor | null };

function RepositoryList({
  account,
  selected,
  onSelect,
  disabled,
}: PickerProps & { account: HostingAccount }) {
  const { host, username, provider } = account;
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<AccountRepositoryPage | null>(null);
  const [request, setRequest] = useState<Request | null>({ cursor: null });
  const [failure, setFailure] = useState<{ message: string; request: Request } | null>(null);
  const visited = useRef(new Set<string>());

  useEffect(() => {
    if (!request) return;
    let active = true;
    const ref = { host, username };
    void listAccountRepositories(
      { host, provider },
      (url) => ipc.accountRepositoryRequest(ref, url),
      request.cursor,
    )
      .then((incoming) => {
        if (!active) return;
        if (incoming.next && visited.current.has(JSON.stringify(incoming.next))) {
          throw new Error('The provider repeated a repository page.');
        }
        visited.current.add(JSON.stringify(request.cursor));
        setPage((previous) => {
          const repos = new Map(previous?.repositories.map((repo) => [repo.fullName, repo]));
          for (const repo of incoming.repositories) repos.set(repo.fullName, repo);
          return {
            ...incoming,
            repositories: [...repos.values()],
          };
        });
        setFailure(null);
        setRequest(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFailure({ message: (error as { message?: string }).message ?? String(error), request });
        setRequest(null);
      });
    return () => {
      active = false;
    };
  }, [host, provider, request, username]);

  const term = query.trim().toLowerCase();
  const next = page?.next;
  const searching = Boolean(term && (request || (next && !failure)));
  useEffect(() => {
    if (term && next && !disabled && !request && !failure) setRequest({ cursor: next });
  }, [disabled, failure, next, request, term]);

  const results =
    page?.repositories.filter((repo) => repo.fullName.toLowerCase().includes(term)) ?? [];
  const selectedRepo =
    selected && accountKey(selected.account) === accountKey(account) ? selected.repository : null;
  return (
    <>
      <SearchInput
        aria-label="Search repositories"
        placeholder="Search repositories…"
        value={query}
        onChange={setQuery}
      />
      {results.length > 0 && (
        <ul
          aria-label="Repositories"
          className="max-h-44 overflow-y-auto rounded-shape border border-border-subtle p-1"
        >
          {results.map((repository) => (
            <li key={repository.fullName}>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start aria-pressed:bg-list-selected"
                aria-pressed={selectedRepo?.cloneUrl === repository.cloneUrl}
                disabled={disabled}
                onClick={() => onSelect({ account, repository })}
              >
                <span className="truncate">{repository.fullName}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {selectedRepo && !results.some((repo) => repo.cloneUrl === selectedRepo.cloneUrl) && (
        <p className="break-all text-sm text-muted">Selected repository: {selectedRepo.fullName}</p>
      )}
      {(request || searching) && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <Spinner />
          {searching ? 'Searching repository pages…' : 'Loading repositories…'}
        </p>
      )}
      {!request && !searching && !failure && results.length === 0 && (
        <p role="status" className="text-sm text-muted">
          {term
            ? 'No matching repositories.'
            : next
              ? 'No repositories on this page.'
              : 'No repositories found.'}
        </p>
      )}
      {failure && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-danger">
            {failure.message}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => setRequest(failure.request)}
          >
            Retry
          </Button>
        </div>
      )}
      {next && !request && !searching && !failure && (
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => setRequest({ cursor: next })}
        >
          Load more
        </Button>
      )}
    </>
  );
}
