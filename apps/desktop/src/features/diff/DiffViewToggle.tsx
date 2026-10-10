import { Button, Hint } from '@bayon/design-system';
import { useUi } from '@/features/ui/store';
import { AutoDiffIcon, InlineDiffIcon, SplitDiffIcon } from './DiffLayoutIcons';

const options = [
  { value: 'auto', label: 'Automatic', icon: AutoDiffIcon },
  { value: 'inline', label: 'Inline', icon: InlineDiffIcon },
  { value: 'split', label: 'Side-by-side', icon: SplitDiffIcon },
] as const;

export function DiffViewToggle() {
  const view = useUi((state) => state.diffView);
  const index = options.findIndex((option) => option.value === view);
  const current = options[index];
  const next = options[(index + 1) % options.length];
  const Icon = current.icon;
  const label = `Diff layout: ${current.label}. Switch to ${next.label}`;
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        onClick={() => useUi.getState().setDiffView(next.value)}
      >
        <Icon className="size-3.5" />
      </Button>
    </Hint>
  );
}
