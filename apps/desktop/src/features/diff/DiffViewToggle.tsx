import { Columns2, Rows3 } from 'lucide-react';
import { useUi } from '@/features/ui/store';
import { DiffModeGroup } from './DiffModeGroup';

const options = [
  { value: 'inline', label: 'Show inline diff', icon: Rows3 },
  { value: 'split', label: 'Show side-by-side diff', icon: Columns2 },
] as const;

export function DiffViewToggle() {
  const view = useUi((state) => state.diffView);
  return (
    <DiffModeGroup
      label="Diff layout"
      value={view}
      options={options}
      onChange={(next) => useUi.getState().setDiffView(next)}
    />
  );
}
