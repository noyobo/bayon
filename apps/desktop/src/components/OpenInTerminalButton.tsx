import { DropdownMenuItem, SplitButton } from '@bayon/design-system';
import { toast } from 'sonner';
import { TerminalIcon } from '@/components/TerminalIcon';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import {
  type ExternalTerminal,
  externalTerminalLabel,
  useSettings,
} from '@/features/settings/store';
import {
  isStaleEditor,
  openInChosenTerminal,
  showOpenInEditorControl,
  useTerminals,
} from '@/features/settings/terminals';

export function OpenInTerminalButton() {
  const repo = useRepo((s) => s.repo);
  const terminalId = useSettings((s) => s.externalTerminal);
  const setExternalTerminal = useSettings((s) => s.setExternalTerminal);
  const { terminals, loading } = useTerminals();

  if (!repo || !showOpenInEditorControl(terminals, terminalId, loading)) return null;

  const label = externalTerminalLabel(terminalId);
  const stale = !loading && isStaleEditor(terminals, terminalId);

  const openCurrent = () => {
    void logger.click('open-in-terminal', 'title-bar');
    if (terminalId === 'none') {
      toast.error('Configure an external terminal in Settings first');
      return;
    }
    if (stale) {
      toast.error(
        `${label} is not installed on this machine any more — pick another terminal in Settings → Integrations`,
      );
      return;
    }
    void openInChosenTerminal(repo.path, terminalId);
  };

  const menu =
    terminals.length > 0
      ? terminals.map((terminal) => (
          <DropdownMenuItem
            key={terminal.id}
            className={terminal.id === terminalId ? 'bg-primary/10' : undefined}
            onClick={() => {
              void logger.click('switch-terminal', 'title-bar');
              setExternalTerminal(terminal.id as ExternalTerminal);
            }}
          >
            <TerminalIcon id={terminal.id} />
            {terminal.label}
          </DropdownMenuItem>
        ))
      : undefined;

  return (
    <SplitButton
      className="no-drag shrink-0 self-center"
      size="icon-sm"
      aria-label={`Open repository in ${label}`}
      hint={`Open repository in ${label}`}
      menuLabel="Choose terminal"
      menuAlign="end"
      menu={menu}
      onClick={openCurrent}
    >
      <TerminalIcon id={terminalId} />
    </SplitButton>
  );
}
