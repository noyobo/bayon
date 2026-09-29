import { create } from 'zustand';
import { type HostingAccount, ipc } from '@/core/ipc';

/** Reconnect keeps the account identity. Add leaves provider, host, and username editable. */
export function reconnectForm(
  account: { username: string; host: string } | null,
  accountCount: number,
): {
  title: string;
  lockIdentity: boolean;
  lockUsername: boolean;
  submit: 'Reconnect' | 'Connect';
  connected: 'Reconnected' | 'Connected';
} {
  if (!account) {
    return {
      title: accountCount === 0 ? 'Connect your first account' : 'Add account',
      lockIdentity: false,
      lockUsername: false,
      submit: 'Connect',
      connected: 'Connected',
    };
  }
  return {
    title: `Reconnect ${account.username} @ ${account.host}`,
    lockIdentity: true,
    lockUsername: account.username.trim() !== '',
    submit: 'Reconnect',
    connected: 'Reconnected',
  };
}

interface AccountsState {
  accounts: HostingAccount[];
  loading: boolean;
  loadFailed: boolean;
  loaded: boolean;
  load: (force?: boolean) => Promise<HostingAccount[]>;
  setAccounts: (accounts: HostingAccount[]) => void;
}

let inflight: Promise<HostingAccount[]> | null = null;
let seq = 0;

export const useAccounts = create<AccountsState>((set, get) => ({
  accounts: [],
  loading: true,
  loadFailed: false,
  loaded: false,

  load: async (force = false) => {
    if (!force && get().loaded) return get().accounts;
    if (inflight && !force) return inflight;
    const token = ++seq;
    if (!get().loaded) set({ loading: true, loadFailed: false });
    const req = ipc
      .accountList()
      .then((accounts) => {
        if (token !== seq) return get().accounts;
        set({ accounts, loading: false, loadFailed: false, loaded: true });
        return accounts;
      })
      .catch((error: unknown) => {
        if (token === seq) set({ loading: false, loadFailed: true });
        throw error;
      })
      .finally(() => {
        if (inflight === req) inflight = null;
      });
    inflight = req;
    return req;
  },

  setAccounts: (accounts) => set({ accounts, loaded: true, loading: false, loadFailed: false }),
}));
