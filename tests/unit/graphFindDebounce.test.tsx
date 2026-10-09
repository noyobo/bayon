import { afterEach, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { GraphFindBar } from '../../apps/desktop/src/features/graph/GraphFindBar';
import { useGraph } from '../../apps/desktop/src/features/graph/store';

const initial = useGraph.getState();
afterEach(() => {
  cleanup();
  useGraph.setState(initial);
});

it('keeps the selection epoch from typing when a rerender replaces the search callback', async () => {
  const original = mock(() => {});
  const latest = mock(() => {});
  const props = {
    find: null,
    authors: [],
    inputRef: createRef<HTMLInputElement>(),
    onStep: () => {},
  };
  const view = render(<GraphFindBar {...props} onQueryChange={original} />);
  const since = useGraph.getState().selectionEpoch();
  fireEvent.change(view.getByPlaceholderText('Search commits…'), { target: { value: 'query' } });
  useGraph.getState().select(null);
  view.rerender(<GraphFindBar {...props} onQueryChange={latest} />);
  await waitFor(() => expect(latest).toHaveBeenCalledWith({ text: 'query', author: '' }, since));
  expect(original).not.toHaveBeenCalled();
  expect(useGraph.getState().selectionEpoch()).toBeGreaterThan(since);
});
