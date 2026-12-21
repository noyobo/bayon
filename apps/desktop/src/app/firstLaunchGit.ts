import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useUi } from '@/features/ui/store';
import { gitSummary } from './gitSummary';

const marker = 'bayon.git-environment.v1';
let started = false;

export async function checkFirstLaunchGit(preview: boolean) {
  if (started) return;
  started = true;
  const action = {
    label: 'Git settings',
    onClick: () => useUi.getState().openDialog('settings', 'git'),
  };
  try {
    if (!preview && localStorage.getItem(marker)) return;
    const [git, name, email, cli] = await Promise.all([
      ipc.gitInstall(),
      ipc.configGet(null, 'user.name'),
      ipc.configGet(null, 'user.email'),
      ipc.cliStatus(),
    ]);
    const summary = gitSummary(
      git,
      Boolean(name?.trim() && email?.trim()),
      preview ? git.cliPath : (cli?.path ?? null),
    );
    const notify = summary.warning ? toast.warning : toast.success;
    notify(summary.title, { description: summary.description, duration: 10000, action });
    if (!preview) localStorage.setItem(marker, '1');
  } catch {
    toast.warning('Could not check your Git environment', { action });
  }
}
