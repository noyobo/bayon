import { create } from 'zustand';

export function countChangedFiles(files: readonly { path: string }[]): number {
  return new Set(files.map((file) => file.path)).size;
}

export function repoTabChangeDescription(count: number | null | undefined): string {
  if (count === undefined) return 'Checking changes';
  if (count === null) return 'Change status unavailable';
  if (count === 0) return 'No uncommitted changes';
  return `${count} changed ${count === 1 ? 'file' : 'files'}`;
}

export const useRepoTabStatus = create<{
  counts: Record<string, number | null>;
  publish: (path: string, count: number | null) => void;
  retain: (paths: readonly string[]) => void;
}>((set) => ({
  counts: {},
  publish: (path, count) =>
    set((state) =>
      state.counts[path] === count ? state : { counts: { ...state.counts, [path]: count } },
    ),
  retain: (paths) =>
    set((state) => {
      const keep = new Set(paths);
      if (Object.keys(state.counts).every((path) => keep.has(path))) return state;
      return {
        counts: Object.fromEntries(Object.entries(state.counts).filter(([path]) => keep.has(path))),
      };
    }),
}));
