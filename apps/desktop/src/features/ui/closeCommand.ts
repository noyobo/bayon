export const CLOSE_TERMINAL_TAB_EVENT = 'bayon-close-terminal-tab';

export function runCloseCommand(actions: {
  closeTerminal: () => boolean;
  closeRepository: () => boolean;
  hideWindow: () => void;
}): void {
  if (actions.closeTerminal()) return;
  if (actions.closeRepository()) return;
  actions.hideWindow();
}
