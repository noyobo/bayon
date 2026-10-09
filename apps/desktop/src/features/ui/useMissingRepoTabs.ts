import { useEffect } from 'react';
import { toast } from 'sonner';
import { useNav } from '@/app/nav';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { missingRepoTabs, missingRepoTabsNotice } from './repoTabs';
import { useUi } from './store';

/** Reconcile persisted and open tabs even while the welcome page is visible. */
export function useMissingRepoTabs() {
  const tabs = useUi((s) => s.repoTabs);
  const navigate = useNav((s) => s.go);
  const tabsKey = tabs.join('\0');
  useEffect(() => {
    const paths = tabsKey ? tabsKey.split('\0') : [];
    if (paths.length === 0) return;
    let cancelled = false;
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const flags = await ipc.pathsExist(paths);
        if (cancelled) return;
        const ui = useUi.getState();
        const gone = missingRepoTabs(paths, flags).filter((path) => ui.repoTabs.includes(path));
        if (gone.length === 0) return;
        const current = useRepo.getState().repo?.path ?? null;
        for (const path of gone) {
          killTerminalSession(path);
          useUi.getState().closeRepoTab(path);
        }
        if (current && gone.includes(current)) {
          useRepo.getState().close();
          const remaining = useUi.getState().repoTabs;
          const next = remaining[remaining.length - 1];
          navigate('/welcome', { replace: true });
          if (next) {
            try {
              await useRepo.getState().open(next);
              if (useRepo.getState().repo?.path === next) navigate('/repo', { replace: true });
            } catch (error) {
              toast.error(`Could not open: ${(error as { message?: string }).message ?? error}`);
            }
          }
        }
        toast.info(missingRepoTabsNotice(gone), { description: gone.join('\n') });
      } catch {
        // A failed existence check is not evidence that a folder disappeared.
      } finally {
        checking = false;
      }
    };
    const onFocus = () => void check();
    void check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(onFocus, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [tabsKey, navigate]);
}
