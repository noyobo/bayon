import { create } from 'zustand';

export type AppPage = '/repo' | '/welcome';

type NavState = {
  page: AppPage | null;
  /** `replace` is accepted so call sites match the old router. There is only one page slot. */
  go: (page: string, opts?: { replace?: boolean }) => void;
};

export const useNav = create<NavState>((set) => ({
  page: null,
  go: (page) => {
    if (page === '/repo' || page === '/welcome') set({ page });
  },
}));
