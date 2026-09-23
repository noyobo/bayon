import { DropdownMenuItem } from '@bayon/design-system';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { logger } from '@/core/logger';

export type OpenInTool = { id: string; label: string };

/** Shared open-current guard for Editor / Terminal title-bar SplitButtons. */
export function runOpenInTool(opts: {
  clickEvent: string;
  selectedId: string;
  label: string;
  stale: boolean;
  noneMessage: string;
  staleKind: string;
  source?: string;
  onOpen: () => void;
}) {
  void logger.click(opts.clickEvent, opts.source ?? 'title-bar');
  if (opts.selectedId === 'none') {
    toast.error(opts.noneMessage);
    return;
  }
  if (opts.stale) {
    toast.error(
      `${opts.label} is not installed on this machine any more — pick another ${opts.staleKind} in Settings → Integrations`,
    );
    return;
  }
  opts.onOpen();
}

export function openInToolMenu(
  tools: OpenInTool[],
  selectedId: string,
  switchEvent: string,
  onSelect: (id: string) => void,
  renderIcon: (id: string) => ReactNode,
  source = 'title-bar',
) {
  if (tools.length === 0) return undefined;
  return tools.map((tool) => (
    <DropdownMenuItem
      key={tool.id}
      className={tool.id === selectedId ? 'bg-list-selected' : undefined}
      onClick={() => {
        void logger.click(switchEvent, source);
        onSelect(tool.id);
      }}
    >
      {renderIcon(tool.id)}
      {tool.label}
    </DropdownMenuItem>
  ));
}
