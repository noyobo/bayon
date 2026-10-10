import {
  clearPartialCommitSelections,
  commitDiffLines,
  type FileCommitSelection,
  type FileDiff,
  fileCommitSelection,
  toggleCommitLines,
} from '@bayon/core';
import { toast } from 'sonner';
import { create } from 'zustand';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

export const EMPTY_COMMIT_CHOICES: Readonly<Record<string, FileCommitSelection>> = {};

interface SelectionState {
  busyRepo: string | null;
  begin: (repo: string) => boolean;
  finish: (repo: string, committedFiles?: readonly string[]) => void;
  repos: Record<string, Record<string, FileCommitSelection>>;
  setFiles: (repo: string, files: readonly string[], include: boolean) => void;
  toggleLines: (repo: string, diff: FileDiff, keys: readonly string[], include?: boolean) => void;
  reconcile: (repo: string, diff: FileDiff) => void;
  prune: (repo: string, files: readonly string[]) => void;
}

export const useCommitSelection = create<SelectionState>((set, get) => ({
  repos: {},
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
    })),
  setFiles: (repo, files, include) => {
    if (get().busyRepo === repo) return;
    set((state) => ({
      repos: {
        ...state.repos,
        [repo]: {
          ...state.repos[repo],
          ...Object.fromEntries(files.map((file) => [file, { kind: include ? 'all' : 'none' }])),
        },
      },
    }));
  },
  toggleLines: (repo, diff, keys, include) => {
    if (get().busyRepo === repo) return;
    set((state) => ({
      repos: {
        ...state.repos,
        [repo]: {
          ...state.repos[repo],
          [diff.path]: toggleCommitLines(
            fileCommitSelection(state.repos[repo] ?? {}, diff.path),
            diff,
            keys,
            include,
          ),
        },
      },
    }));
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
