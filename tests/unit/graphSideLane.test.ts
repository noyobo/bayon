import { describe, expect, it } from 'bun:test';
import { isSideLaneOid } from '@angkorgit/core';

describe('isSideLaneOid', () => {
  const rows = [
    { node: { oid: 'head', lane: 0 } },
    { node: { oid: 'same', lane: 0 } },
    { node: { oid: 'side', lane: 1 } },
  ];

  it('is false for HEAD lane commits and unknown oids', () => {
    expect(isSideLaneOid('head', rows, 'head')).toBe(false);
    expect(isSideLaneOid('same', rows, 'head')).toBe(false);
    expect(isSideLaneOid('missing', rows, 'head')).toBe(false);
  });

  it('is true for commits on another lane', () => {
    expect(isSideLaneOid('side', rows, 'head')).toBe(true);
  });

  it('treats missing HEAD as lane 0', () => {
    expect(isSideLaneOid('same', rows, null)).toBe(false);
    expect(isSideLaneOid('side', rows, undefined)).toBe(true);
  });
});
