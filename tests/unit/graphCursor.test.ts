import { describe, expect, it } from 'bun:test';
import { nextGraphCursor } from '../../apps/desktop/src/features/graph/graphCursor';

const oids = ['a', 'b', 'c'];

describe('nextGraphCursor', () => {
  it('moves from the first commit up onto WIP when it exists', () => {
    expect(nextGraphCursor('a', oids, -1, true)).toEqual({ oid: null, index: null });
  });

  it('stays on the first commit when there is no WIP', () => {
    expect(nextGraphCursor('a', oids, -1, false)).toBeNull();
  });

  it('leaves WIP downward onto the first commit', () => {
    expect(nextGraphCursor(null, oids, 1, true)).toEqual({ oid: 'a', index: 0 });
  });

  it('stays on WIP when pressing up', () => {
    expect(nextGraphCursor(null, oids, -1, true)).toBeNull();
  });

  it('homes onto WIP when it exists', () => {
    expect(nextGraphCursor('c', oids, 'home', true)).toEqual({ oid: null, index: null });
    expect(nextGraphCursor('c', oids, 'home', false)).toEqual({ oid: 'a', index: 0 });
  });

  it('skips non-selectable oids with arrow keys', () => {
    const selectable = new Set(['a', 'c']);
    expect(nextGraphCursor('a', oids, 1, true, selectable)).toEqual({ oid: 'c', index: 2 });
    expect(nextGraphCursor('c', oids, -1, true, selectable)).toEqual({ oid: 'a', index: 0 });
  });

  it('does not move onto WIP when a selectable filter is active', () => {
    const selectable = new Set(['a', 'c']);
    expect(nextGraphCursor('a', oids, -1, true, selectable)).toBeNull();
    expect(nextGraphCursor('c', oids, 'home', true, selectable)).toEqual({ oid: 'a', index: 0 });
  });

  it('homes and ends onto selectable commits only', () => {
    const selectable = new Set(['b']);
    expect(nextGraphCursor('a', oids, 'home', false, selectable)).toEqual({ oid: 'b', index: 1 });
    expect(nextGraphCursor('a', oids, 'end', false, selectable)).toEqual({ oid: 'b', index: 1 });
  });
});
