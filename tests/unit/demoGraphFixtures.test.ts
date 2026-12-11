import { describe, expect, it } from 'bun:test';
import {
  firstParentChainFromHead,
  layoutGraph,
  planGraphReorder,
  planSquashTodo,
  undoLocalCommitTarget,
} from '@bayon/core';
import {
  demoBranches,
  demoHistory,
  demoRepoAt,
  demoUnpushedOids,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';

const BAYON = '/Users/demo/projects/bayon';
const TEMPLE = '/Users/demo/projects/temple-ui';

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

    expect(byName.main).toMatchObject({ ahead: 3, behind: 2, upstream: 'origin/main' });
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

  it('marks unpushed only for commits on the current HEAD (engine parity)', () => {
    resetDemoHistory();
    const unpushed = demoUnpushedOids(BAYON);
    const { commits } = demoHistory({ skip: 0, limit: 50, refs: [] });

    const mainTip = commits[0]!;
    const mainAhead = commits[1]!;
    const originMain = commits[2]!;
    expect(unpushed[0]).toBe(mainTip.oid);
    expect(new Set(unpushed)).toEqual(new Set([mainTip.oid, mainAhead.oid]));
    expect(unpushed.includes(originMain.oid)).toBe(false);

    // Side tips are not on main's upstream..HEAD walk.
    const lanesTip = commits.find((c) => c.refs.some((r) => r.shorthand === 'feature/lanes'))!;
    const betaTip = commits.find((c) => c.refs.some((r) => r.shorthand === 'beta'))!;
    const unpublished = commits.find((c) =>
      c.refs.some((r) => r.shorthand === 'feature/diff-viewer'),
    )!;
    expect(unpushed.includes(lanesTip.oid)).toBe(false);
    expect(unpushed.includes(betaTip.oid)).toBe(false);
    expect(unpushed.includes(unpublished.oid)).toBe(false);
  });

  it('keeps two reorderable commits above the merge for drag fixtures', () => {
    resetDemoHistory();
    const { commits } = demoHistory({ skip: 0, limit: 10, refs: [] });
    const headOid = commits.find((c) => c.isHead)?.oid ?? '';
    const chain = firstParentChainFromHead(commits, headOid);
    expect(chain).toHaveLength(2);
    expect(chain[0]).toBe(commits[0]?.oid);
    expect(chain[1]).toBe(commits[1]?.oid);

    // Dropping the tip on its neighbour's upper edge is a no-op; dropping on
    // its body folds the tip into the neighbour.
    expect(planGraphReorder(commits, headOid, [chain[0]!], chain[1]!, 'before')).toEqual({
      ok: false,
      reason: 'unchanged',
    });
    expect(planSquashTodo(commits.slice(0, 2), chain[1]!, [chain[0]!])).toEqual([
      { oid: chain[1]!, action: 'pick' },
      { oid: chain[0]!, action: 'squash' },
    ]);
  });

  it('seeds Working Copy Last commit (undo parent) when HEAD is ahead', () => {
    resetDemoHistory();
    for (const path of [BAYON, TEMPLE]) {
      const headOid = demoRepoAt(path).headOid;
      const { commits } = demoHistory({ skip: 0, limit: 50, refs: [] }, path);
      const head = commits.find((c) => c.isHead);
      expect(head?.oid).toBe(headOid);
      const unpushed = demoUnpushedOids(path);
      expect(unpushed[0]).toBe(headOid);
      expect(undoLocalCommitTarget(head.oid, head.parents[0], unpushed)).toBe(head.parents[0]);
    }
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
