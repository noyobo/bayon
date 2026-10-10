import { describe, expect, it } from 'bun:test';
import { type CommitInfo, nearestBranchContexts, type RefInfo } from '@bayon/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoHistory, resetDemoHistory } from '../../apps/desktop/src/core/demo';
import { GhostBranchChips } from '../../apps/desktop/src/features/graph/GraphRow';

const branch = (name: string): RefInfo => ({
  kind: 'localBranch',
  name: `refs/heads/${name}`,
  shorthand: name,
});
const signature = { name: 'Test', email: 'test@example.com', time: 0 };
const commit = (oid: string, parents: string[], refs: RefInfo[] = []): CommitInfo => ({
  oid,
  shortOid: oid,
  summary: oid,
  body: '',
  author: signature,
  committer: signature,
  parents,
  refs,
  isHead: false,
});

describe('nearest containing branches', () => {
  it('follows parent edges, chooses the nearest tip and works with shuffled rows', () => {
    const contexts = nearestBranchContexts([
      commit('base', []),
      commit('main', ['mid'], [branch('main')]),
      commit('near', ['base'], [branch('feature')]),
      commit('mid', ['base']),
    ]);
    expect(contexts.get('mid')).toEqual({ distance: 1, refs: [branch('main')] });
    expect(contexts.get('base')).toEqual({ distance: 1, refs: [branch('feature')] });
  });

  it('retains equally near branches through shared ancestry without duplicating merge paths', () => {
    const contexts = nearestBranchContexts([
      commit('a', ['left', 'right'], [branch('main')]),
      commit('b', ['left'], [branch('feature')]),
      commit('left', ['base']),
      commit('right', ['base']),
      commit('base', []),
    ]);
    expect(contexts.get('base')?.distance).toBe(2);
    expect(contexts.get('base')?.refs).toEqual([branch('main'), branch('feature')]);
    const refs = contexts.get('base')!.refs;
    const row = renderToStaticMarkup(createElement(GhostBranchChips, { refs, color: 1 }));
    expect(row).toContain('Shared history');
    expect(row).toContain('border-dashed');
    expect(row).not.toContain(' title=');
    const card = renderToStaticMarkup(
      createElement(GhostBranchChips, { refs, color: 1, compact: false }),
    );
    expect(card).toContain('>main<');
    expect(card).toContain('>feature<');
    expect(card).not.toContain('Shared history');
  });

  it('ignores tags and stops at missing parents instead of inventing branch names', () => {
    const contexts = nearestBranchContexts([
      commit('tip', ['missing'], [branch('main')]),
      commit('other', [], [{ kind: 'tag', name: 'refs/tags/v1', shorthand: 'v1' }]),
    ]);
    expect(contexts.has('missing')).toBe(false);
    expect(contexts.has('other')).toBe(false);
  });

  it('gives the demo feature mid commit a real containing branch without a ref at that row', () => {
    resetDemoHistory();
    const { commits } = demoHistory({ skip: 0, limit: 25, refs: [] });
    expect(commits[13].refs).toEqual([]);
    const contexts = nearestBranchContexts(commits);
    expect(contexts.get(commits[12].oid)).toEqual({ distance: 1, refs: commits[9].refs });
    expect(contexts.get(commits[13].oid)).toEqual({
      distance: 1,
      refs: commits[7].refs.filter(
        (ref) => ref.kind === 'localBranch' || ref.kind === 'remoteBranch',
      ),
    });
    const initial = nearestBranchContexts(commits.slice(0, 14));
    expect(initial.get(commits[13].oid)).toEqual(contexts.get(commits[13].oid));
  });
});
