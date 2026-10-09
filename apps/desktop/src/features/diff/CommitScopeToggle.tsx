import { Files, FileText } from 'lucide-react';
import { DiffModeGroup } from './DiffModeGroup';

const options = [
  { value: 'file', label: 'Show one file', icon: FileText },
  { value: 'all', label: 'Show all files', icon: Files },
] as const;

/** Review scope is independent of inline/split and whole-file content. */
export function CommitScopeToggle({ all, onToggle }: { all: boolean; onToggle: () => void }) {
  return (
    <DiffModeGroup
      label="Commit files"
      value={all ? 'all' : 'file'}
      options={options}
      onChange={onToggle}
    />
  );
}
