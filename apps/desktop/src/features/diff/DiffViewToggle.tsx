import { Hint, ToggleButton } from '@bayon/design-system';
import { Columns2, Space } from 'lucide-react';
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

export function DiffIgnoreWhitespaceToggle() {
  const ignoreWhitespace = useUi((state) => state.ignoreWhitespace);
  // When on, stage indexes no longer match the painted hunks — say so (mode axes).
  const label = ignoreWhitespace
    ? 'Ignoring whitespace — hunk and line stage off (indexes diverge)'
    : 'Ignore whitespace';

  return (
    <Hint label={label}>
      <ToggleButton
        pressed={ignoreWhitespace}
        aria-label="Ignore whitespace"
        onClick={() => useUi.getState().setIgnoreWhitespace(!ignoreWhitespace)}
      >
        <Space className="size-3.5" />
      </ToggleButton>
    </Hint>
  );
}
