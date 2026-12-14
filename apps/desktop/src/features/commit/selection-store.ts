import {
  type CommitMode,
  clearPartialCommitSelections,
  commitDiffLines,
  type FileCommitSelection,
  type FileDiff,
  fileCommitSelection,
  freezeCommitChoices,
  missingCommitSelection,
  nextCommitMode,
  toggleCommitLines,
} from '@bayon/core';
import { toast } from 'sonner';
import { create } from 'zustand';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

export const EMPTY_COMMIT_CHOICES: Readonly<Record<string, FileCommitSelection>> = {};

interface SelectionState {
  busyRepo: string | null;
  /** Per repo, because a pick is not over just because the user opened another repo. */
  modes: Record<string, CommitMode>;
  /** Latest status paths per repo — what "already on screen" meant at mode-change time. */
  known: Record<string, readonly string[]>;
  begin: (repo: string) => boolean;
  finish: (repo: string, committedFiles?: readonly string[]) => void;
  repos: Record<string, Record<string, FileCommitSelection>>;
  setFiles: (repo: string, files: readonly string[], include: boolean) => void;
  includeAll: (repo: string, files: readonly string[]) => void;
  toggleLines: (repo: string, diff: FileDiff, keys: readonly string[], include?: boolean) => void;
  reconcile: (repo: string, diff: FileDiff) => void;
  prune: (repo: string, files: readonly string[]) => void;
}

export const useCommitSelection = create<SelectionState>((set, get) => ({
  repos: {},
  modes: {},
  known: {},
  busyRepo: null,
  begin: (repo) => {
    if (get().busyRepo) return false;
    set({ busyRepo: repo });
    return true;
  },
  finish: (repo, committedFiles = []) =>
    set((state) => ({
      busyRepo: state.busyRepo === repo ? null : state.busyRepo,
      repos: {
        ...state.repos,
        [repo]: {
          ...state.repos[repo],
          ...Object.fromEntries(committedFiles.map((file) => [file, { kind: 'none' as const }])),
        },
      },
      modes: { ...state.modes, [repo]: 'all' },
    })),
  setFiles: (repo, files, include) => {
    if (get().busyRepo === repo) return;
    set((state) => {
      const mode = state.modes[repo] ?? 'all';
      const next = nextCommitMode(mode, { kind: include ? 'all' : 'none' });
      const written: Record<string, FileCommitSelection> = {
        ...state.repos[repo],
        ...Object.fromEntries(
          files.map((file) => [file, { kind: include ? ('all' as const) : ('none' as const) }]),
        ),
      };
      return {
        repos: {
          ...state.repos,
          [repo]: next === mode ? written : freezeCommitChoices(written, state.known[repo] ?? []),
        },
        modes: { ...state.modes, [repo]: next },
      };
    });
  },
  includeAll: (repo, files) => {
    if (get().busyRepo === repo) return;
    set((state) => ({
      repos: {
        ...state.repos,
        [repo]: {
          ...state.repos[repo],
          ...Object.fromEntries(files.map((file) => [file, { kind: 'all' as const }])),
        },
      },
      modes: { ...state.modes, [repo]: 'all' },
    }));
  },
  toggleLines: (repo, diff, keys, include) => {
    if (get().busyRepo === repo) return;
    set((state) => {
      const current = fileCommitSelection(
        state.repos[repo] ?? {},
        diff.path,
        missingCommitSelection(state.modes[repo] ?? 'all'),
      );
      const next = toggleCommitLines(current, diff, keys, include);
      const mode = state.modes[repo] ?? 'all';
      const nextMode = nextCommitMode(mode, next);
      const written: Record<string, FileCommitSelection> = {
        ...state.repos[repo],
        [diff.path]: next,
      };
      return {
        repos: {
          ...state.repos,
          [repo]:
            nextMode === mode ? written : freezeCommitChoices(written, state.known[repo] ?? []),
        },
        modes: { ...state.modes, [repo]: nextMode },
      };
    });
  },
  reconcile: (repo, diff) => {
    const choice = get().repos[repo]?.[diff.path];
    if (choice?.kind !== 'partial') return;
    if (JSON.stringify(choice.expectedLines) === JSON.stringify(commitDiffLines(diff))) return;
    get().setFiles(repo, [diff.path], false);
    toast.info(`Partial selection cleared: ${diff.path} changed`);
  },
  prune: (repo, files) =>
    set((state) => ({
      repos: {
        ...state.repos,
        [repo]: Object.fromEntries(
          Object.entries(state.repos[repo] ?? {}).filter(([file]) => files.includes(file)),
        ),
      },
    })),
}));

useRepo.subscribe((state, previous) => {
  if (state.status === previous.status) return;
  const path = state.repo?.path;
  if (!path) return;
  const files = (state.status?.files ?? []).map((file) => file.path);
  const held = useCommitSelection.getState().known[path];
  if (held && held.length === files.length && held.every((file, at) => file === files[at])) return;
  useCommitSelection.setState({
    known: { ...useCommitSelection.getState().known, [path]: files },
  });
});

useUi.subscribe((state, previous) => {
  if (state.ignoreWhitespaceWorking === previous.ignoreWhitespaceWorking) return;
  const path = useRepo.getState().repo?.path;
  if (!path) return;
  const { repos } = useCommitSelection.getState();
  const cleared = Object.values(repos[path] ?? {}).some((choice) => choice.kind === 'partial');
  useCommitSelection.setState({
    repos: { ...repos, [path]: clearPartialCommitSelections(repos[path] ?? {}) },
  });
  if (cleared) toast.info('Partial commit selections cleared because whitespace filtering changed');
});
