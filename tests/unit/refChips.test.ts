import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RefInfo } from '@angkorgit/core';
import {
  chipLabel,
  fitGroups,
  groupRefs,
  REF_CHIPS_MAX,
  type RefGroup,
} from '../../apps/desktop/src/features/graph/GraphRow';

const local = (name: string): RefInfo => ({
  kind: 'localBranch',
  name: `refs/heads/${name}`,
  shorthand: name,
});

const remote = (shorthand: string): RefInfo => ({
  kind: 'remoteBranch',
  name: `refs/remotes/${shorthand}`,
  shorthand,
});

describe('ref chips', () => {
  it('merges local+remote onto one bare label, keeps origin/ for remote-only', () => {
    const merged = groupRefs([local('next'), remote('origin/next')]);
    expect(merged).toHaveLength(1);
    expect(chipLabel(merged[0]!)).toBe('next');
    expect(merged[0]!.local && merged[0]!.remote).toBe(true);

    const onlyRemote = groupRefs([remote('origin/beta')]);
    expect(onlyRemote).toHaveLength(1);
    expect(chipLabel(onlyRemote[0]!)).toBe('origin/beta');
  });

  it('caps a long ref list and leaves a +N overflow', () => {
    const groups: RefGroup[] = Array.from({ length: 8 }, (_, i) => ({
      label: `very-long-branch-name-${i}`,
      primary: local(`very-long-branch-name-${i}`),
      local: true,
      remote: false,
      tag: false,
      detachedHead: false,
    }));
    const shown = fitGroups(groups, REF_CHIPS_MAX, false);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(groups.length);
  });

  it('renders RefChips at the row end with Cursor-style lane colors and compare click', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(row).toContain('function RefChips(');
    expect(row).toContain('<RefChips');
    expect(row).toContain("background: 'hsl(var(--surface))'");
    expect(row).toContain('borderColor: laneColor(color)');
    expect(row).toContain('background: laneColor(color)');
    expect(row).toContain('onCompareRef');
    expect(row).toContain('CircleDot');
    expect(row).toContain('tone="primary"'); // tags follow the accent
    expect(row).not.toContain('branchChipColor');
    expect(row).not.toContain('onDoubleClick');
    expect(row).not.toContain('REF_COL_WIDTH');
    expect(row).not.toContain('hasRefs');
  });
});
