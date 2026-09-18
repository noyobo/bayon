import { toast } from 'sonner';
import { create } from 'zustand';
import { type EditorInfo, ipc, isTauri } from '@/core/ipc';
import { type ExternalEditor, externalEditorLabel } from '@/features/settings/store';
import { whenIdle } from '@/shared/idle';
import { isStaleEditor, showOpenInEditorControl } from '@/shared/openInEditor';

export { isStaleEditor, showOpenInEditorControl };

interface EditorsState {
  editors: EditorInfo[];
  loading: boolean;
  load: (force?: boolean) => Promise<EditorInfo[]>;
}

let inflight: Promise<EditorInfo[]> | null = null;
let seq = 0;

export const useEditors = create<EditorsState>((set, get) => ({
  editors: [],
  loading: true,
  load: async (force = false) => {
    if (!force && !get().loading) return get().editors;
    if (inflight && !force) return inflight;
    const token = ++seq;
    const req = ipc
      .editorsDetect()
      .catch(() => [] as EditorInfo[])
      .then((editors) => {
        if (token !== seq) return get().editors;
        set({ editors, loading: false });
        return editors;
      })
      .finally(() => {
        if (inflight === req) inflight = null;
      });
    inflight = req;
    return req;
  },
}));

export function loadEditors(force = false): Promise<EditorInfo[]> {
  return useEditors.getState().load(force);
}

// Detection walks the filesystem for installed editors (~200ms of IPC). Nothing on the
// first frame reads it — the Open-in-editor control hides while `loading` — so let the
// repo open first.
whenIdle(() => void loadEditors());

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
