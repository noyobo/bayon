import { toast } from 'sonner';
import { useRepo } from '@/features/repository/store';
import { useGraph } from './store';

/**
 * Reload the repository and Graph after a successful rewrite. A reload failure
 * must not be reported as a failed rewrite, and a rewritten-away selection
 * lands on HEAD.
 */
export async function reloadAfterRewrite(path: string): Promise<void> {
  try {
    await useRepo.getState().refresh();
    await useGraph.getState().reload(path);
    useGraph.getState().keepSelection();
  } catch {
    toast.error('The rewrite was applied, but the Graph could not reload');
  }
}
