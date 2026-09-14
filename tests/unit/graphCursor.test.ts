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
});
