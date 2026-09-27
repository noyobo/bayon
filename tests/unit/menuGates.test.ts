import { describe, expect, it } from 'bun:test';
import {
  checkoutDetachedBlocked,
  cherryPickBlocked,
  cherryPickOrder,
  operationBlocksRewrite,
  refFastForwardBlocked,
  refMergeBlocked,
  refPullBlocked,
  refPushBlocked,
  refRebaseBlocked,
  resetBlocked,
  revertBlocked,
  rewriteBaseOid,
  rewriteSelectionBlocked,
  trackedWorkingTreeDirty,
} from '@bayon/core';

const chain = [
  { oid: 'h', parents: ['a'] },
  { oid: 'a', parents: ['b'] },
  { oid: 'b', parents: ['c'] },
  { oid: 'side', parents: ['c'] },
  { oid: 'merge', parents: ['h', 'side'] },
];

const clean = { operationInProgress: false, trackedDirty: false };

describe('trackedWorkingTreeDirty', () => {
  it('ignores untracked files and counts staged or unstaged work', () => {
    expect(trackedWorkingTreeDirty([])).toBe(false);
    expect(trackedWorkingTreeDirty([{ staged: null, unstaged: 'untracked' }])).toBe(false);
    expect(trackedWorkingTreeDirty([{ staged: 'modified', unstaged: null }])).toBe(true);
    expect(trackedWorkingTreeDirty([{ staged: null, unstaged: 'conflicted' }])).toBe(true);
  });
});

describe('operationBlocksRewrite', () => {
  it('allows only a clean repository', () => {
    expect(operationBlocksRewrite('clean')).toBe(false);
    expect(operationBlocksRewrite('merge')).toBe(true);
    expect(operationBlocksRewrite('cherrypick')).toBe(true);
    expect(operationBlocksRewrite(undefined)).toBe(true);
  });
});

describe('cherryPickBlocked', () => {
  const contained = new Set(['h', 'a']);

  it('blocks while containment is unknown, and when any oid is already in HEAD', () => {
    expect(cherryPickBlocked({ oids: ['side'], commits: chain, contained: null, ...clean })).toBe(
      true,
    );
    expect(cherryPickBlocked({ oids: ['side'], commits: chain, contained, ...clean })).toBe(false);
    expect(cherryPickBlocked({ oids: ['a'], commits: chain, contained, ...clean })).toBe(true);
    expect(cherryPickBlocked({ oids: ['side', 'a'], commits: chain, contained, ...clean })).toBe(
      true,
    );
  });

  it('blocks merge commits, a dirty tree, and an in-progress operation', () => {
    expect(
      cherryPickBlocked({
        oids: ['merge'],
        commits: chain,
        contained: new Set(),
        ...clean,
      }),
    ).toBe(true);
    expect(
      cherryPickBlocked({
        oids: ['missing'],
        commits: chain,
        contained: new Set(),
        ...clean,
      }),
    ).toBe(true);
    expect(
      cherryPickBlocked({
        oids: ['side'],
        commits: chain,
        contained: new Set(),
        operationInProgress: false,
        trackedDirty: true,
      }),
    ).toBe(true);
    expect(
      cherryPickBlocked({
        oids: ['side'],
        commits: chain,
        contained: new Set(),
        operationInProgress: true,
        trackedDirty: false,
      }),
    ).toBe(true);
  });
});

describe('revertBlocked', () => {
  it('allows HEAD and merge commits that are in history, and blocks the rest', () => {
    const contained = new Set(['h', 'merge']);
    expect(revertBlocked({ oid: 'h', contained, ...clean })).toBe(false);
    expect(revertBlocked({ oid: 'merge', contained, ...clean })).toBe(false);
    expect(revertBlocked({ oid: 'side', contained, ...clean })).toBe(true);
    expect(revertBlocked({ oid: 'h', contained: null, ...clean })).toBe(true);
    expect(
      revertBlocked({ oid: 'h', contained, operationInProgress: false, trackedDirty: true }),
    ).toBe(true);
  });
});

describe('resetBlocked', () => {
  it('blocks a no-op on HEAD and keeps hard reset when the tree is dirty', () => {
    expect(resetBlocked('soft', false, false)).toBe(false);
    expect(resetBlocked('mixed', true, true)).toBe(true);
    expect(resetBlocked('soft', true, false)).toBe(true);
    expect(resetBlocked('hard', true, false)).toBe(true);
    expect(resetBlocked('hard', true, true)).toBe(false);
    expect(resetBlocked('hard', false, false)).toBe(false);
  });
});

describe('checkoutDetachedBlocked', () => {
  it('blocks only when HEAD is already detached at this commit', () => {
    expect(checkoutDetachedBlocked(true, true)).toBe(true);
    expect(checkoutDetachedBlocked(true, false)).toBe(false);
    expect(checkoutDetachedBlocked(false, true)).toBe(false);
  });
});

describe('rewriteSelectionBlocked', () => {
  const unpushed = new Set(['h', 'a']);

  it('allows a contiguous unpushed slice and blocks published or off-chain oids', () => {
    expect(
      rewriteSelectionBlocked({
        oids: ['h', 'a'],
        commits: chain,
        headOid: 'h',
        unpushed,
        contiguous: true,
      }),
    ).toBe(false);
    expect(
      rewriteSelectionBlocked({
        oids: ['h', 'b'],
        commits: chain,
        headOid: 'h',
        unpushed: new Set(['h', 'a', 'b']),
        contiguous: true,
      }),
    ).toBe(true);
    expect(
      rewriteSelectionBlocked({
        oids: ['h', 'b'],
        commits: chain,
        headOid: 'h',
        unpushed: new Set(['h', 'a', 'b']),
        contiguous: false,
      }),
    ).toBe(false);
    expect(
      rewriteSelectionBlocked({
        oids: ['h', 'side'],
        commits: chain,
        headOid: 'h',
        unpushed: new Set(['h', 'side']),
        contiguous: false,
      }),
    ).toBe(true);
    expect(
      rewriteSelectionBlocked({
        oids: ['h', 'a'],
        commits: chain,
        headOid: 'h',
        unpushed: new Set(['h']),
        contiguous: true,
      }),
    ).toBe(true);
  });
});

describe('rewriteBaseOid', () => {
  it('uses the parent of the oldest selected commit on the chain', () => {
    expect(rewriteBaseOid(['h', 'a'], chain, 'h')).toBe('b');
    expect(rewriteBaseOid(['side'], chain, 'h')).toBe(null);
  });
});

describe('cherryPickOrder', () => {
  it('orders oldest first and keeps unknown oids after loaded ones', () => {
    expect(cherryPickOrder(['h', 'b', 'a'], chain)).toEqual(['b', 'a', 'h']);
    expect(cherryPickOrder(['z', 'a'], chain)).toEqual(['a', 'z']);
  });
});

describe('ref menu gates', () => {
  it('merge, fast-forward, and rebase follow ahead/behind', () => {
    expect(refMergeBlocked(null, false)).toBe(true);
    expect(refMergeBlocked({ headUnique: 0, sourceUnique: 0 }, false)).toBe(true);
    expect(refMergeBlocked({ headUnique: 0, sourceUnique: 2 }, false)).toBe(false);
    expect(refMergeBlocked({ headUnique: 1, sourceUnique: 2 }, true)).toBe(true);

    expect(refFastForwardBlocked(null)).toBe(true);
    expect(refFastForwardBlocked({ headUnique: 0, sourceUnique: 2 })).toBe(false);
    expect(refFastForwardBlocked({ headUnique: 1, sourceUnique: 2 })).toBe(true);

    expect(refRebaseBlocked(null, false)).toBe(true);
    expect(refRebaseBlocked({ headUnique: 1, sourceUnique: 2 }, false)).toBe(false);
    expect(refRebaseBlocked({ headUnique: 3, sourceUnique: 0 }, false)).toBe(true);
    expect(refRebaseBlocked({ headUnique: 0, sourceUnique: 0 }, false)).toBe(true);
    expect(refRebaseBlocked({ headUnique: 1, sourceUnique: 2 }, true)).toBe(true);
  });

  it('pull needs an upstream that is behind, push stays open without an upstream', () => {
    expect(refPullBlocked(null, 2)).toBe(true);
    expect(refPullBlocked('origin/main', 0)).toBe(true);
    expect(refPullBlocked('origin/main', 2)).toBe(false);
    expect(refPushBlocked(null, 0)).toBe(false);
    expect(refPushBlocked('origin/main', 0)).toBe(true);
    expect(refPushBlocked('origin/main', 1)).toBe(false);
  });
});
