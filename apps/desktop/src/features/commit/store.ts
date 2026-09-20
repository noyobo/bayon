import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface RewordSession {
  path: string;
  oid: string;
  message: string;
}

interface CommitDraftState {
  drafts: Record<string, string>;
  amendFor: string | null;
  /** Edit an unpushed commit message via the Commit box dialog — separate from WIP drafts. */
  reword: RewordSession | null;
  setDraft: (path: string, message: string) => void;
  clearDraft: (path: string) => void;
  setAmend: (path: string, amend: boolean) => void;
  setReword: (session: RewordSession | null) => void;
  setRewordMessage: (message: string) => void;
}

export const useCommitDraft = create<CommitDraftState>()(
  persist(
    (set) => ({
      drafts: {},
      amendFor: null,
      reword: null,
      setDraft: (path, message) =>
        set((s) => {
          const drafts = { ...s.drafts };
          if (message) drafts[path] = message;
          else delete drafts[path];
          return { drafts };
        }),
      clearDraft: (path) =>
        set((s) => {
          if (!(path in s.drafts)) return s;
          const drafts = { ...s.drafts };
          delete drafts[path];
          return { drafts };
        }),
      setAmend: (path, amend) =>
        set((s) => ({
          amendFor: amend ? path : null,
          reword: amend ? null : s.reword,
        })),
      setReword: (reword) =>
        set((s) => ({
          reword,
          amendFor: reword ? null : s.amendFor,
        })),
      setRewordMessage: (message) =>
        set((s) => (s.reword ? { reword: { ...s.reword, message } } : s)),
    }),
    {
      name: 'angkorgit-commit-drafts',
      partialize: (s) => ({ drafts: s.drafts }),
    },
  ),
);
