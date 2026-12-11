import { describe, expect, it } from 'bun:test';
import {
  filterSelectionToChain,
  firstParentChainFromHead,
  paintChainOrder,
  planGraphReorder,
  planGraphReorderOrder,
  planSquashTodo,
  rangeSelectOnChain,
} from '@bayon/core';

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
  const longChain = [
    commit('h', 'a'),
    commit('a', 'b'),
    commit('b', 'c'),
    commit('c', 'd'),
    commit('d', 'e'),
    commit('e', 'f'),
    commit('f', 'base'),
  ];

  it('moves an older commit up and keeps base below the range', () => {
    const plan = planGraphReorder(commits, 'h', ['c'], 'a', 'before');
    expect(plan).toEqual({
      ok: true,
      baseOid: 'base',
      orderOids: ['b', 'a', 'c', 'h'],
    });
  });

  it('moves an older commit up behind the drop target', () => {
    expect(planGraphReorder(commits, 'h', ['c'], 'a', 'after')).toEqual({
      ok: true,
      baseOid: 'base',
      orderOids: ['b', 'c', 'a', 'h'],
    });
  });

  it('moves a newer commit down in front of the drop target', () => {
    expect(planGraphReorder(longChain, 'h', ['a'], 'd', 'before')).toEqual({
      ok: true,
      baseOid: 'd',
      orderOids: ['a', 'c', 'b', 'h'],
    });
  });

  it('moves a newer commit down behind the drop target', () => {
    expect(planGraphReorder(longChain, 'h', ['a'], 'd', 'after')).toEqual({
      ok: true,
      baseOid: 'e',
      orderOids: ['a', 'd', 'c', 'b', 'h'],
    });
  });

  it('moves a newer commit below the oldest chain commit', () => {
    expect(planGraphReorder(longChain, 'h', ['a'], 'f', 'after')).toEqual({
      ok: true,
      baseOid: 'base',
      orderOids: ['a', 'f', 'e', 'd', 'c', 'b', 'h'],
    });
  });

  it('moves a selected block as one unit', () => {
    expect(planGraphReorder(longChain, 'h', ['a', 'b'], 'd', 'after')).toEqual({
      ok: true,
      baseOid: 'e',
      orderOids: ['b', 'a', 'd', 'c', 'h'],
    });
  });

  it('rejects commits off the first-parent chain', () => {
    const plan = planGraphReorder(commits, 'h', ['other'], 'a', 'before');
    expect(plan.ok).toBe(false);
  });

  it('rejects a no-op drop', () => {
    expect(planGraphReorder(commits, 'h', ['a'], 'a', 'before')).toEqual({
      ok: false,
      reason: 'unchanged',
    });
  });

  it('rejects reordering when the oldest has no parent', () => {
    const linearRoot = [commit('h', 'a'), commit('a')];
    expect(planGraphReorder(linearRoot, 'h', ['a'], 'h', 'before')).toEqual({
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

describe('planSquashTodo', () => {
  const range = [commit('h', 'a'), commit('a', 'b'), commit('b', 'c'), commit('c', 'base')];

  it('folds a non-adjacent older drop into its target', () => {
    expect(planSquashTodo(range, 'c', ['a'])).toEqual([
      { oid: 'c', action: 'pick' },
      { oid: 'a', action: 'squash' },
      { oid: 'b', action: 'pick' },
      { oid: 'h', action: 'pick' },
    ]);
  });

  it('folds a non-adjacent newer drop into its target', () => {
    expect(planSquashTodo(range, 'a', ['c'])).toEqual([
      { oid: 'b', action: 'pick' },
      { oid: 'a', action: 'pick' },
      { oid: 'c', action: 'squash' },
      { oid: 'h', action: 'pick' },
    ]);
  });

  it('replays multiple dragged commits oldest-first', () => {
    expect(planSquashTodo(range, 'c', ['a', 'b'])).toEqual([
      { oid: 'c', action: 'pick' },
      { oid: 'b', action: 'squash' },
      { oid: 'a', action: 'squash' },
      { oid: 'h', action: 'pick' },
    ]);
  });

  it('rejects a target outside the range', () => {
    expect(planSquashTodo(range, 'missing', ['a'])).toBeNull();
  });

  it('rejects an empty drag and a drop on itself', () => {
    expect(planSquashTodo(range, 'b', [])).toBeNull();
    expect(planSquashTodo(range, 'a', ['a'])).toBeNull();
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
