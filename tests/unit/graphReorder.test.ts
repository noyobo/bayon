import { describe, expect, it } from 'bun:test';
import {
  filterSelectionToChain,
  firstParentChainFromHead,
  paintChainOrder,
  planGraphReorder,
  planGraphReorderOrder,
  rangeSelectOnChain,
} from '@angkorgit/core';

function commit(oid: string, parent?: string, merge?: string) {
  return {
    oid,
    parents: merge ? [parent!, merge] : parent ? [parent] : [],
  };
}

describe('firstParentChainFromHead', () => {
  it('walks newest-first until missing or merge', () => {
    const commits = [commit('h', 'a'), commit('a', 'b'), commit('b', 'm'), commit('m', 'x', 'y')];
    expect(firstParentChainFromHead(commits, 'h')).toEqual(['h', 'a', 'b']);
  });

  it('stops before HEAD when HEAD is a merge', () => {
    expect(firstParentChainFromHead([commit('h', 'a', 'b')], 'h')).toEqual([]);
  });
});

describe('paintChainOrder', () => {
  it('fills chain slots in the new order and leaves others', () => {
    const commits = [commit('h', 'a'), commit('side', 'x'), commit('a', 'b'), commit('b', 'base')];
    const painted = paintChainOrder(commits, ['a', 'h', 'b']);
    expect(painted.map((c) => c.oid)).toEqual(['a', 'side', 'h', 'b']);
  });
});

describe('planGraphReorder', () => {
  const commits = [
    commit('h', 'a'),
    commit('a', 'b'),
    commit('b', 'c'),
    commit('c', 'base'),
    commit('other', 'x'),
  ];

  it('moves an older commit up and keeps base below the range', () => {
    const plan = planGraphReorder(commits, 'h', 'c', 'a');
    expect(plan).toEqual({
      ok: true,
      baseOid: 'base',
      orderOids: ['b', 'a', 'c', 'h'],
    });
  });

  it('rejects commits off the first-parent chain', () => {
    const plan = planGraphReorder(commits, 'h', 'other', 'a');
    expect(plan.ok).toBe(false);
  });

  it('rejects a no-op drop', () => {
    expect(planGraphReorder(commits, 'h', 'a', 'a')).toEqual({
      ok: false,
      reason: 'unchanged',
    });
  });

  it('rejects reordering when the oldest has no parent', () => {
    const linearRoot = [commit('h', 'a'), commit('a')];
    expect(planGraphReorder(linearRoot, 'h', 'a', 'h')).toEqual({
      ok: false,
      reason: 'Cannot reorder from the root commit',
    });
  });
});

describe('planGraphReorderOrder', () => {
  const commits = [commit('h', 'a'), commit('a', 'b'), commit('b', 'c'), commit('c', 'base')];

  it('plans from a live vertical permutation', () => {
    expect(planGraphReorderOrder(commits, 'h', ['c', 'a', 'b', 'h'])).toEqual({
      ok: true,
      baseOid: 'base',
      orderOids: ['h', 'b', 'a', 'c'],
    });
  });
});

describe('filterSelectionToChain', () => {
  const chain = ['h', 'a', 'b'];

  it('keeps primary when it remains on the chain', () => {
    expect(filterSelectionToChain('a', ['side', 'a', 'h'], chain)).toEqual({
      selectedOid: 'a',
      selectedOids: ['h', 'a'],
    });
  });

  it('falls back to the newest kept chain oid when primary is off-chain', () => {
    expect(filterSelectionToChain('side', ['side', 'b', 'a'], chain)).toEqual({
      selectedOid: 'a',
      selectedOids: ['a', 'b'],
    });
  });

  it('clears when nothing on the chain remains', () => {
    expect(filterSelectionToChain('side', ['side'], chain)).toEqual({
      selectedOid: null,
      selectedOids: [],
    });
  });
});

describe('rangeSelectOnChain', () => {
  const chain = ['h', 'a', 'b', 'c'];

  it('selects the chain slice between anchor and click', () => {
    expect(rangeSelectOnChain('h', 'b', chain)).toEqual(['h', 'a', 'b']);
    expect(rangeSelectOnChain('b', 'h', chain)).toEqual(['h', 'a', 'b']);
  });

  it('returns null when the click is off-chain', () => {
    expect(rangeSelectOnChain('h', 'side', chain)).toBeNull();
  });
});
