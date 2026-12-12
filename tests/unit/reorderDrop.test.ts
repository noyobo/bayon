import { describe, expect, it } from 'bun:test';
import { planReorderDrop } from '@bayon/core';

function commit(oid: string, parent?: string) {
  return { oid, parents: parent ? [parent] : [] };
}

const commits = [commit('h', 'a'), commit('a', 'b'), commit('b', 'c'), commit('c', 'base')];

function reorder(input: Partial<Parameters<typeof planReorderDrop>[0]> = {}) {
  return planReorderDrop({
    commits,
    headOid: 'h',
    draggedOids: ['h'],
    targetOid: 'c',
    placement: 'after',
    published: false,
    unpushedOids: [],
    ...input,
  });
}

describe('planReorderDrop', () => {
  it('refuses a published commit that is not unpushed', () => {
    const plan = reorder({
      published: true,
      unpushedOids: ['h'],
    });
    expect(plan).toEqual({
      kind: 'refuse',
      reason: 'Only unpushed commits can be reordered or squashed',
    });
    expect(reorder({ published: true, unpushedOids: ['h', 'c'] }).kind).toBe('reorder');
  });

  it('allows every commit when no remote-tracking ref exists', () => {
    expect(reorder({ published: false, unpushedOids: [] }).kind).toBe('reorder');
  });

  it('plans a reorder from the commits handed at drop time', () => {
    expect(reorder()).toEqual({
      kind: 'reorder',
      baseOid: 'base',
      todo: [
        { oid: 'h', action: 'pick' },
        { oid: 'c', action: 'pick' },
        { oid: 'b', action: 'pick' },
        { oid: 'a', action: 'pick' },
      ],
    });
  });

  it('reports an unchanged drop without touching the history', () => {
    expect(reorder({ targetOid: 'h' })).toEqual({ kind: 'unchanged' });
  });

  it('squashes into the target and bases the rewrite on the oldest commit', () => {
    expect(reorder({ draggedOids: ['h'], targetOid: 'b', placement: 'squash' })).toEqual({
      kind: 'squash',
      baseOid: 'c',
      targetOid: 'b',
      draggedOids: ['h'],
    });
  });

  it('refuses a squash whose dragged commit left the loaded history', () => {
    expect(
      reorder({
        commits: commits.filter((item) => item.oid !== 'h'),
        draggedOids: ['h'],
        targetOid: 'b',
        placement: 'squash',
      }),
    ).toEqual({ kind: 'refuse', reason: 'A selected commit is no longer in the loaded history' });
  });

  it('refuses a squash that reaches the root commit', () => {
    expect(
      reorder({
        commits: [commit('h', 'r'), commit('r')],
        headOid: 'h',
        draggedOids: ['h'],
        targetOid: 'r',
        placement: 'squash',
      }),
    ).toEqual({ kind: 'refuse', reason: 'Cannot squash from the root commit' });
  });
});
