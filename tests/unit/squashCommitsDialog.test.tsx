import { afterEach, expect, it } from 'bun:test';
import type { CommitInfo } from '@bayon/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { SquashCommitsDialog } from '../../apps/desktop/src/features/graph/SquashCommitsDialog';
import { useGraph } from '../../apps/desktop/src/features/graph/store';
import { useUi } from '../../apps/desktop/src/features/ui/store';

const initialGraph = useGraph.getState();
const initialUi = useUi.getState();

function commit(oid: string, summary: string, body: string): CommitInfo {
  const signature = { name: 'Bayon', email: 'bayon@example.com', time: 1 };
  return {
    oid,
    shortOid: oid.slice(0, 7),
    summary,
    body,
    author: signature,
    committer: signature,
    parents: [],
    refs: [],
    isHead: false,
  };
}

afterEach(() => {
  cleanup();
  useGraph.setState(initialGraph);
  useUi.setState(initialUi);
});

it('keeps squash summary and description edits across rerenders', async () => {
  useGraph.setState({
    commits: [commit('onto', 'Original summary', 'Original body'), commit('other', 'Other', '')],
  });
  useUi.setState({
    dialog: 'squashCommits',
    dialogContext: {
      baseOid: 'base',
      squashOntoOid: 'onto',
      toSquashOids: ['other'],
    },
  });

  const view = render(<SquashCommitsDialog />);
  const summary = await view.findByRole('textbox', { name: 'Squash commit summary' });
  const description = view.getByRole('textbox', { name: 'Squash commit description' });

  fireEvent.change(summary, { target: { value: 'Rewritten summary' } });
  fireEvent.change(description, { target: { value: 'Rewritten description' } });
  view.rerender(<SquashCommitsDialog />);

  expect(summary).toHaveValue('Rewritten summary');
  expect(description).toHaveValue('Rewritten description');
});
