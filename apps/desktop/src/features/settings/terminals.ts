import { toast } from 'sonner';
import { create } from 'zustand';
import { ipc, isTauri, type TerminalInfo } from '@/core/ipc';
import { type ExternalTerminal, externalTerminalLabel } from '@/features/settings/store';
import { whenIdle } from '@/shared/idle';
import { isStaleEditor, showOpenInEditorControl } from '@/shared/openInEditor';

export { isStaleEditor, showOpenInEditorControl };

interface TerminalsState {
  terminals: TerminalInfo[];
  loading: boolean;
  load: (force?: boolean) => Promise<TerminalInfo[]>;
}

let inflight: Promise<TerminalInfo[]> | null = null;
let seq = 0;

export const useTerminals = create<TerminalsState>((set, get) => ({
  terminals: [],
  loading: true,
  load: async (force = false) => {
    if (!force && !get().loading) return get().terminals;
    if (inflight && !force) return inflight;
    const token = ++seq;
    const req = ipc
      .terminalsDetect()
      .catch(() => [] as TerminalInfo[])
      .then((terminals) => {
        if (token !== seq) return get().terminals;
        set({ terminals, loading: false });
        return terminals;
      })
      .finally(() => {
        if (inflight === req) inflight = null;
      });
    inflight = req;
    return req;
  },
}));

export function loadTerminals(force = false): Promise<TerminalInfo[]> {
  return useTerminals.getState().load(force);
}

// Detection walks the filesystem (~200ms of IPC). Hide the title-bar control while
// `loading` unless a saved default is set — same idle slot as editors.
whenIdle(() => void loadTerminals());

export async function openInChosenTerminal(target: string, terminalId: string): Promise<void> {
  if (terminalId === 'none') {
    toast.error('Configure an external terminal in Settings first');
    return;
  }
  try {
    await ipc.openInTerminal(target, terminalId);
    if (!isTauri()) {
      toast.info(`Demo: would open in ${externalTerminalLabel(terminalId as ExternalTerminal)}`);
    }
  } catch (error) {
    toast.error(`Could not open in terminal: ${(error as { message?: string }).message ?? error}`);
    void loadTerminals(true);
  }
}
