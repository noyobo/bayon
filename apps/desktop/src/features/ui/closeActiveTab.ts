import { toast } from 'sonner';
import { useNav } from '@/app/nav';
import { hideMainWindow } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { CLOSE_TERMINAL_TAB_EVENT, runCloseCommand } from './closeCommand';
import { useUi } from './store';

export function closeRepositoryTab(path: string): void {
  const ui = useUi.getState();
  const remaining = ui.repoTabs.filter((tab) => tab !== path);
  ui.closeRepoTab(path);
  killTerminalSession(path);
  if (useRepo.getState().repo?.path !== path) return;
  const next = remaining.at(-1);
  if (next) {
    void useRepo
      .getState()
      .open(next)
      .catch((error) => {
        toast.error(`Could not open: ${(error as { message?: string }).message ?? error}`);
        useUi.getState().closeRepoTab(next);
        killTerminalSession(next);
        useRepo.getState().close();
        useNav.getState().go('/welcome');
      });
  } else {
    useRepo.getState().close();
    useNav.getState().go('/welcome');
  }
}

export function closeActiveTab(): void {
  runCloseCommand({
    closeTerminal: () => {
      const active = document.activeElement;
      const panel = active?.closest('[data-terminal-focused="true"]');
      if (!panel || !useUi.getState().terminalOpen) return false;
      panel.dispatchEvent(new Event(CLOSE_TERMINAL_TAB_EVENT));
      return true;
    },
    closeRepository: () => {
      const path = useRepo.getState().repo?.path;
      if (!path || useNav.getState().page !== '/repo') return false;
      closeRepositoryTab(path);
      return true;
    },
    hideWindow: () => {
      void hideMainWindow().catch((error) => toast.error(`Could not hide window: ${error}`));
    },
  });
}
