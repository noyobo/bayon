import { SplitButton } from '@bayon/design-system';
import { openInToolMenu, runOpenInTool } from '@/components/OpenInToolButton';
import { TerminalIcon } from '@/components/TerminalIcon';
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

  return (
    <SplitButton
      className="no-drag shrink-0 self-center"
      size="icon-sm"
      aria-label={`Open repository in ${label}`}
      hint={`Open repository in ${label}`}
      menuLabel="Choose terminal"
      menuAlign="end"
      menu={openInToolMenu(
        terminals,
        terminalId,
        'switch-terminal',
        (id) => setExternalTerminal(id as ExternalTerminal),
        (id) => <TerminalIcon id={id} />,
      )}
      onClick={() =>
        runOpenInTool({
          clickEvent: 'open-in-terminal',
          selectedId: terminalId,
          label,
          stale,
          noneMessage: 'Configure an external terminal in Settings first',
          staleKind: 'terminal',
          onOpen: () => void openInChosenTerminal(repo.path, terminalId),
        })
      }
    >
      <TerminalIcon id={terminalId} />
    </SplitButton>
  );
}
