import { describe, expect, it } from 'bun:test';
import {
  commitsUpstreamNotHead,
  undoLocalCommitTarget,
  unpushedAheadOids,
  upstreamTipOid,
} from '@bayon/core';

function commit(oid: string, parents: string[] = []) {
  return { oid, parents };
}

describe('unpushedAheadOids', () => {
  const c0 = commit('c0', ['c1']);
  const c1 = commit('c1', ['c2']);
  const c2 = commit('c2', ['c3']);
  const c3 = commit('c3', []);
  const linear = [c0, c1, c2, c3];

  it('returns empty when ahead is 0 or tips match', () => {
    expect(unpushedAheadOids(linear, 'c0', 'c2', 0).size).toBe(0);
    expect(unpushedAheadOids(linear, 'c0', 'c0', 2).size).toBe(0);
    expect(unpushedAheadOids(linear, null, 'c2', 2).size).toBe(0);
    expect(unpushedAheadOids(linear, 'c0', null, 2).size).toBe(0);
  });

  it('marks commits reachable from HEAD but not from upstream tip', () => {
    expect([...unpushedAheadOids(linear, 'c0', 'c2', 2)].sort()).toEqual(['c0', 'c1']);
  });

  it('includes merge side parents that are not on upstream', () => {
    const merge = commit('m', ['c1', 's']);
    const side = commit('s', ['c2']);
    const commits = [merge, c1, side, c2, c3];
    expect([...unpushedAheadOids(commits, 'm', 'c2', 3)].sort()).toEqual(['c1', 'm', 's']);
  });

  it('falls back to first-parent × ahead when upstream tip is not loaded', () => {
    expect([...unpushedAheadOids(linear, 'c0', 'missing', 2)].sort()).toEqual(['c0', 'c1']);
  });
});

describe('commitsUpstreamNotHead', () => {
  const row = (oid: string, parents: string[], summary = oid) => ({ oid, parents, summary });

  it('returns empty when tips match or either tip is not loaded', () => {
    const commits = [row('c0', ['c1']), row('c1', [])];
    expect(commitsUpstreamNotHead(commits, 'c0', 'c0')).toEqual([]);
    expect(commitsUpstreamNotHead(commits, 'c0', 'missing')).toEqual([]);
    expect(commitsUpstreamNotHead(commits, 'missing', 'c1')).toEqual([]);
    expect(commitsUpstreamNotHead(commits, null, 'c1')).toEqual([]);
  });

  it('lists upstream commits that are not on HEAD, in input order', () => {
    const commits = [
      row('c0', ['base'], 'local'),
      row('r0', ['r1'], 'remote tip'),
      row('r1', ['base'], 'remote parent'),
      row('base', [], 'shared'),
    ];
    expect(commitsUpstreamNotHead(commits, 'c0', 'r0')).toEqual([
      { oid: 'r0', summary: 'remote tip' },
      { oid: 'r1', summary: 'remote parent' },
    ]);
  });

  it('returns empty when upstream is an ancestor of HEAD', () => {
    const commits = [row('c0', ['c1']), row('c1', ['c2']), row('c2', [])];
    expect(commitsUpstreamNotHead(commits, 'c0', 'c2')).toEqual([]);
  });
});

describe('upstreamTipOid', () => {
  const branches = [
    { name: 'main', isRemote: false, targetOid: 'local' },
    { name: 'origin/main', isRemote: true, targetOid: 'remote-tip' },
  ];

  it('resolves the remote branch matching upstream', () => {
    expect(upstreamTipOid(branches, 'origin/main')).toBe('remote-tip');
    expect(upstreamTipOid(branches, null)).toBe(null);
    expect(upstreamTipOid(branches, 'origin/other')).toBe(null);
  });
});

describe('Unpushed mark on CommitRow', () => {
  it('puts the ↑ glyph inside the graph node', () => {
    const src = require('fs').readFileSync(
      require('path').join(__dirname, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(src).toContain(
      "const UNPUSHED_LABEL = 'This commit has not been pushed to the remote repository'",
    );
    expect(src).toContain('aria-label={UNPUSHED_LABEL}');
    expect(src).toContain('data-graph-unpushed-node');
    expect(src).toContain("data-graph-node={unpushedNode ? 'unpushed' : 'merge'}");
    expect(src).toContain('<Hint');
    expect(src).toContain('ArrowUp');
    expect(src).not.toContain('bg-primary/15 text-primary');
  });
});

describe('undoLocalCommitTarget', () => {
  it('returns the parent only when HEAD is the newest unpushed commit', () => {
    expect(undoLocalCommitTarget('head', 'parent', ['head', 'older'])).toBe('parent');
    expect(undoLocalCommitTarget('older', 'parent', ['head', 'older'])).toBeNull();
    expect(undoLocalCommitTarget('head', 'parent', [])).toBeNull();
    expect(undoLocalCommitTarget('head', null, ['head'])).toBeNull();
    expect(undoLocalCommitTarget(null, 'parent', ['head'])).toBeNull();
  });
});
