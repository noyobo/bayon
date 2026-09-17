import { Hint, ToggleButton } from '@angkorgit/design-system';
import { Columns2 } from 'lucide-react';
import { useUi } from '@/features/ui/store';

export function DiffViewToggle() {
  const split = useUi((state) => state.diffView === 'split');
  const label = split ? 'Show inline diff' : 'Show side-by-side diff';

  return (
    <Hint label={label}>
      <ToggleButton
        pressed={split}
        aria-label={label}
        onClick={() => useUi.getState().setDiffView(split ? 'inline' : 'split')}
      >
        <Columns2 className="size-3.5" />
      </ToggleButton>
    </Hint>
  );
}
