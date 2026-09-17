import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = (path: string) =>
  readFileSync(join(import.meta.dir, '../../apps/desktop/src', path), 'utf8');

describe('repository sequencer actions', () => {
  it('offers continue and abort for cherry-pick and revert in both command surfaces', () => {
    for (const path of ['components/Toolbar.tsx', 'components/CommandPalette.tsx']) {
      const content = source(path);
      expect(content).toMatch(
        /(?:repoState|state) === 'cherrypick' \|\| (?:repoState|state) === 'revert'/,
      );
      expect(content).toContain('operationContinue');
      expect(content).toContain('operationAbort');
    }
  });

  it('directs resolved conflicts to the operation-specific continue action', () => {
    const content = source('features/conflicts/ConflictResolver.tsx');
    expect(content).toContain('Continue the cherry-pick from the toolbar to finish.');
    expect(content).toContain('Continue the revert from the toolbar to finish.');
    expect(content).not.toContain('Commit to finish the cherry-pick.');
    expect(content).not.toContain('Commit to finish the revert.');
  });
});
