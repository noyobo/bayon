import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { type EditorInfo, ipc, isTauri } from '@/core/ipc';
import { type ExternalEditor, externalEditorLabel } from '@/features/settings/store';
import { isStaleEditor, showOpenInEditorControl } from '@/shared/openInEditor';

export { isStaleEditor, showOpenInEditorControl };

let cache: Promise<EditorInfo[]> | null = null;
const listeners = new Set<(editors: EditorInfo[]) => void>();

export function loadEditors(force = false): Promise<EditorInfo[]> {
  if (force || !cache) {
    cache = ipc.editorsDetect().catch(() => []);
    void cache.then((editors) => listeners.forEach((fn) => fn(editors)));
  }
  return cache;
}

export function useEditors(): {
  editors: EditorInfo[];
  loading: boolean;
} {
  const [editors, setEditors] = useState<EditorInfo[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const apply = (found: EditorInfo[]) => {
      if (cancelled) return;
      setEditors(found);
      setLoading(false);
    };
    listeners.add(apply);
    void loadEditors().then(apply);
    return () => {
      cancelled = true;
      listeners.delete(apply);
    };
  }, []);
  return { editors, loading };
}

export async function openInChosenEditor(target: string, editorId: string): Promise<void> {
  if (editorId === 'none') {
    toast.error('Configure an external editor in Settings first');
    return;
  }
  try {
    await ipc.openInEditor(target, editorId);
    if (!isTauri()) {
      toast.info(`Demo: would open in ${externalEditorLabel(editorId as ExternalEditor)}`);
    }
  } catch (error) {
    toast.error(`Could not open in editor: ${(error as { message?: string }).message ?? error}`);
    void loadEditors(true);
  }
}
