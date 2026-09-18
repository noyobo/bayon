import { describe, expect, it } from 'bun:test';
import { demoBranches, demoDeleteBranch } from '../../apps/desktop/src/core/demo';

describe('demoDeleteBranch', () => {
  it('refuses soft delete of unmerged fixtures', () => {
    expect(() => demoDeleteBranch('ai-dev', false, false)).toThrow(/not fully merged/);
    expect(() => demoDeleteBranch('wip-old', false, false)).toThrow(/not fully merged/);
    expect(demoBranches.some((branch) => branch.name === 'ai-dev')).toBe(true);
  });

  it('force-deletes unmerged fixtures and soft-deletes merged ones', () => {
    const aiDev = demoBranches.find((branch) => branch.name === 'ai-dev');
    expect(aiDev).toBeDefined();
    demoDeleteBranch('ai-dev', false, true);
    expect(demoBranches.some((branch) => branch.name === 'ai-dev')).toBe(false);
    if (aiDev) demoBranches.push(aiDev);

    const feature = demoBranches.find((branch) => branch.name === 'feature/diff-viewer');
    expect(feature).toBeDefined();
    demoDeleteBranch('feature/diff-viewer', false, false);
    expect(demoBranches.some((branch) => branch.name === 'feature/diff-viewer')).toBe(false);
    if (feature) demoBranches.push(feature);
  });
});
