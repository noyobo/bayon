import { describe, expect, it } from 'bun:test';
import { nextGraphCursor } from '../../apps/desktop/src/features/graph/graphCursor';

const oids = ['a', 'b', 'c'];

describe('nextGraphCursor', () => {
  it('stays on the first commit when pressing up', () => {
    expect(nextGraphCursor('a', oids, -1)).toBeNull();
  });

  it('moves an empty selection down onto the first commit', () => {
    expect(nextGraphCursor(null, oids, 1)).toEqual({ oid: 'a', index: 0 });
  });

  it('stays put when pressing up from an empty selection', () => {
    expect(nextGraphCursor(null, oids, -1)).toBeNull();
  });

  it('homes onto the first commit', () => {
    expect(nextGraphCursor('c', oids, 'home')).toEqual({ oid: 'a', index: 0 });
  });

  it('skips non-selectable oids with arrow keys', () => {
    const selectable = new Set(['a', 'c']);
    expect(nextGraphCursor('a', oids, 1, selectable)).toEqual({ oid: 'c', index: 2 });
    expect(nextGraphCursor('c', oids, -1, selectable)).toEqual({ oid: 'a', index: 0 });
  });

  it('homes onto the first selectable commit when a filter is active', () => {
    const selectable = new Set(['a', 'c']);
    expect(nextGraphCursor('a', oids, -1, selectable)).toBeNull();
    expect(nextGraphCursor('c', oids, 'home', selectable)).toEqual({ oid: 'a', index: 0 });
  });

  it('homes and ends onto selectable commits only', () => {
    const selectable = new Set(['b']);
    expect(nextGraphCursor('a', oids, 'home', selectable)).toEqual({ oid: 'b', index: 1 });
    expect(nextGraphCursor('a', oids, 'end', selectable)).toEqual({ oid: 'b', index: 1 });
  });
});
