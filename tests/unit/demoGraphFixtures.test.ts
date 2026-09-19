import { describe, expect, it } from 'bun:test';
import { layoutGraph } from '@angkorgit/core';
import {
  demoBranches,
  demoHistory,
  demoUnpushedOids,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';

const ANGKOR = '/Users/demo/projects/angkorgit';

describe('demo graph fixture topology', () => {
  it('keeps a multi-lane tip with side-branch dots and a hollow merge', () => {
    resetDemoHistory();
    const { commits } = demoHistory({ skip: 0, limit: 40, refs: [] });
    const headOid = commits.find((c) => c.isHead)?.oid ?? null;
    const { rows, maxLane } = layoutGraph(commits, headOid);

    expect(maxLane).toBeGreaterThanOrEqual(1);
    expect(commits[2]?.parents).toHaveLength(2);
    expect(rows[2]?.node.isMerge).toBe(true);

    // Side-branch tip (feature/lanes) sits off lane 0 — a real node on the curve.
    const lanesTip = commits.find((c) => c.refs.some((r) => r.shorthand === 'feature/lanes'));
    expect(lanesTip).toBeTruthy();
    const lanesRow = rows.find((r) => r.node.oid === lanesTip!.oid);
    expect(lanesRow?.node.lane).toBeGreaterThan(0);

    const lanesMid = commits.find((c) => c.summary.includes('mid commit on the curve'));
    expect(lanesMid).toBeTruthy();
    expect(rows.find((r) => r.node.oid === lanesMid!.oid)?.node.lane).toBeGreaterThan(0);
  });

  it('enumerates ahead / behind / unpublished / synced / remote-only refs', () => {
    resetDemoHistory();
    const byName = Object.fromEntries(demoBranches.map((b) => [b.name, b]));

    expect(byName.main).toMatchObject({ ahead: 2, behind: 0, upstream: 'origin/main' });
    expect(byName.beta).toMatchObject({ ahead: 4, behind: 0, upstream: 'origin/beta' });
    expect(byName.develop).toMatchObject({ ahead: 0, behind: 4, upstream: 'origin/develop' });
    expect(byName['feature/diff-viewer']?.upstream).toBeNull();
    expect(byName['feature/lanes']?.upstream).toBeNull();
    expect(byName['wip-old']).toMatchObject({ ahead: 2, upstream: 'origin/wip-old' });
    expect(byName['old-feature']).toMatchObject({ ahead: 0, upstream: 'origin/old-feature' });

    // Tips disagree for ahead/behind pairs (not just fixture numbers).
    expect(byName.main.targetOid).not.toBe(byName['origin/main'].targetOid);
    expect(byName.beta.targetOid).not.toBe(byName['origin/beta'].targetOid);
    expect(byName.develop.targetOid).not.toBe(byName['origin/develop'].targetOid);
    expect(byName['wip-old'].targetOid).not.toBe(byName['origin/wip-old'].targetOid);
    expect(byName['old-feature'].targetOid).toBe(byName['origin/old-feature'].targetOid);
  });

  it('marks unpushed on HEAD ahead and on other local-only branch commits', () => {
    resetDemoHistory();
    const unpushed = new Set(demoUnpushedOids(ANGKOR));
    const { commits } = demoHistory({ skip: 0, limit: 50, refs: [] });

    const mainTip = commits[0]!;
    const mainAhead = commits[1]!;
    const originMain = commits[2]!;
    expect(unpushed.has(mainTip.oid)).toBe(true);
    expect(unpushed.has(mainAhead.oid)).toBe(true);
    expect(unpushed.has(originMain.oid)).toBe(false);

    // Merged feature/lanes is reachable from origin/main via the merge parent — not unpushed.
    const lanesTip = commits.find((c) => c.refs.some((r) => r.shorthand === 'feature/lanes'))!;
    expect(unpushed.has(lanesTip.oid)).toBe(false);

    // beta ahead + unpublished feature still carry ↑ on the all-refs graph.
    const betaTip = commits.find((c) => c.refs.some((r) => r.shorthand === 'beta'))!;
    const unpublished = commits.find((c) =>
      c.refs.some((r) => r.shorthand === 'feature/diff-viewer'),
    )!;
    expect(unpushed.has(betaTip.oid)).toBe(true);
    expect(unpushed.has(unpublished.oid)).toBe(true);

    const stash = commits.find((c) => c.refs.some((r) => r.kind === 'stash'));
    expect(stash).toBeTruthy();
  });

  it('decorates tip commits with the ref kinds the Graph chips need', () => {
    resetDemoHistory();
    const { commits } = demoHistory({ skip: 0, limit: 45, refs: [] });
    const kinds = new Set(commits.flatMap((c) => c.refs.map((r) => r.kind)));
    expect(kinds.has('localBranch')).toBe(true);
    expect(kinds.has('remoteBranch')).toBe(true);
    expect(kinds.has('tag')).toBe(true);
    expect(kinds.has('stash')).toBe(true);
  });
});
