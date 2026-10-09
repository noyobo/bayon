import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import type { CommitInfo, HistoryPage, HistorySearch } from '@bayon/core';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { useGraph } from '../../apps/desktop/src/features/graph/store';

const initial = useGraph.getState();
const path = '/search-race';
const identity = { name: 'Test', email: 'test@bayon.dev', time: 0 };
const commits: CommitInfo[] = ['first', 'second', 'other'].map((oid) => ({
  oid,
  shortOid: oid,
  summary: oid,
  body: '',
  author: identity,
  committer: identity,
  parents: [],
  refs: [],
  isHead: oid === 'first',
}));
const result: HistorySearch = {
  matches: [
    { oid: 'first', index: 0 },
    { oid: 'second', index: 1 },
  ],
  truncated: false,
};
let spies: Array<{ mockRestore(): void }> = [];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  useGraph.setState({
    ...initial,
    lastPath: path,
    commits,
    selectedOid: 'first',
    selectedOids: ['first'],
  });
});

afterEach(() => {
  for (const spy of spies) spy.mockRestore();
  spies = [];
  useGraph.setState(initial);
});

describe('history search selection races', () => {
  it('preserves a selection made before the debounced query starts', async () => {
    spies.push(spyOn(ipc, 'historySearch').mockResolvedValue(result));
    const since = useGraph.getState().selectionEpoch();
    useGraph.getState().select('second');
    await useGraph.getState().setFind(path, { text: 'query', author: '' }, since);
    expect(useGraph.getState().selectedOid).toBe('second');
    expect(useGraph.getState().find?.active).toBe(1);
    expect(useGraph.getState().pendingScrollIndex).toBeNull();
  });

  it('keeps a clicked match and steps from its position after a late result', async () => {
    const search = deferred<HistorySearch>();
    spies.push(spyOn(ipc, 'historySearch').mockReturnValue(search.promise));
    const pending = useGraph.getState().setFind(path, { text: 'query', author: '' });
    useGraph.getState().select('second');
    search.resolve(result);
    await pending;
    expect(useGraph.getState().selectedOid).toBe('second');
    expect(useGraph.getState().find?.active).toBe(1);
    expect(await useGraph.getState().stepFind(path, 1)).toBe('first');
  });

  it('preserves a nonmatching selection even after selecting away and back', async () => {
    const search = deferred<HistorySearch>();
    spies.push(spyOn(ipc, 'historySearch').mockReturnValue(search.promise));
    useGraph.getState().select('other');
    const pending = useGraph.getState().setFind(path, { text: '', author: 'Someone' });
    useGraph.getState().select('second');
    useGraph.getState().select('other');
    search.resolve(result);
    await pending;
    expect(useGraph.getState().selectedOid).toBe('other');
    expect(useGraph.getState().find?.matches).toEqual(result.matches);
    expect(useGraph.getState().find?.loading).toBe(false);
  });

  it('does not replace a multiple selection with the first match', async () => {
    const search = deferred<HistorySearch>();
    spies.push(spyOn(ipc, 'historySearch').mockReturnValue(search.promise));
    const pending = useGraph.getState().setFind(path, { text: 'query', author: '' });
    useGraph.getState().toggleSelect('second');
    search.resolve(result);
    await pending;
    expect(useGraph.getState().selectedOids).toEqual(['first', 'second']);
  });

  it('still jumps to the first result when the selection is unchanged', async () => {
    spies.push(spyOn(ipc, 'historySearch').mockResolvedValue(result));
    useGraph.getState().select('other');
    expect(await useGraph.getState().setFind(path, { text: 'query', author: '' })).toBe('first');
    expect(useGraph.getState().selectedOid).toBe('first');
    expect(useGraph.getState().pendingScrollIndex).toBe(0);
  });

  it('does not jump after a selection changes while the match page loads', async () => {
    const page = deferred<HistoryPage>();
    spies.push(
      spyOn(ipc, 'historySearch').mockResolvedValue({
        matches: [{ oid: 'second', index: 1 }],
        truncated: false,
      }),
    );
    spies.push(spyOn(ipc, 'history').mockReturnValue(page.promise));
    useGraph.setState({ commits: commits.slice(0, 1), hasMore: true });
    const pending = useGraph.getState().setFind(path, { text: 'query', author: '' });
    await Promise.resolve();
    useGraph.getState().select('first');
    page.resolve({ commits: commits.slice(1), hasMore: false, total: commits.length });
    await pending;
    expect(useGraph.getState().selectedOid).toBe('first');
    expect(useGraph.getState().pendingScrollIndex).toBeNull();
  });

  it('discards a pending query when the search is cleared', async () => {
    const search = deferred<HistorySearch>();
    spies.push(spyOn(ipc, 'historySearch').mockReturnValue(search.promise));
    const pending = useGraph.getState().setFind(path, { text: 'query', author: '' });
    await useGraph.getState().setFind(path, { text: '', author: '' });
    search.resolve(result);
    await pending;
    expect(useGraph.getState().find).toBeNull();
    expect(useGraph.getState().selectedOid).toBe('first');
  });
});
