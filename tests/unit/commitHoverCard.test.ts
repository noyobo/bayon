import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Graph commit hover card', () => {
  it('wires CommitHoverTip on CommitRow and loads commitFiles for stats', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const tip = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitHoverCard.tsx'),
      'utf8',
    );
    expect(row).toContain('CommitHoverTip');
    expect(row).toContain('hintDisabled');
    expect(tip).toContain('commitFiles');
    expect(tip).toContain("kind: 'commit'");
    expect(tip).toContain('Open on GitHub');
    expect(tip).toContain('disableHoverableContent={false}');
    expect(tip).not.toContain('@radix-ui/react-tooltip');
    expect(tip).toContain('@angkorgit/design-system');
    expect(tip).toContain('IssueText');
    expect(tip).toContain('issueNumbers(commit.summary, commit.body)');
  });
});
