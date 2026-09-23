import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, cleanup, render } from '@testing-library/react';
import type { InspectorSubject } from '../../apps/desktop/src/features/ui/inspectorSubject';

// The panes stand in as markers: this file is about which one the router mounts,
// and the real ones drag in the working-copy file list and commit IPC.
mock.module('../../apps/desktop/src/features/inspector/WorkingCopyPane', () => ({
  WorkingCopyPane: () => <div data-testid="working-copy-pane" />,
}));
mock.module('../../apps/desktop/src/features/inspector/CommitPane', () => ({
  CommitPane: ({ subject }: { subject: { kind: string; oid: string } }) => (
    <div data-testid="commit-pane">{`${subject.kind}:${subject.oid}`}</div>
  ),
}));

const { Inspector } = await import('../../apps/desktop/src/features/inspector/Inspector');
const { useGraph } = await import('../../apps/desktop/src/features/graph/store');
const { useUi } = await import('../../apps/desktop/src/features/ui/store');

const oid = 'a'.repeat(40);
const otherOid = 'b'.repeat(40);

function show(subject: InspectorSubject) {
  useGraph.setState({ inspectorSubject: subject });
  return render(<Inspector />);
}

afterEach(cleanup);

beforeEach(() => {
  useUi.setState({ fileView: null, selectedFile: null });
});

describe('Inspector routes on the named subject', () => {
  it('shows an empty pane when nothing is the subject', () => {
    const view = show({ kind: 'none' });

    expect(view.getByText('No commit selected')).toBeVisible();
    expect(view.getByText('Commit')).toBeVisible();
    expect(view.getByRole('button', { name: 'Back to working copy' })).toBeVisible();
    expect(view.queryByTestId('working-copy-pane')).toBeNull();
    expect(view.queryByTestId('commit-pane')).toBeNull();
  });

  it('mounts the working copy pane, not commit details', () => {
    const view = show({ kind: 'workingCopy' });

    expect(view.getByTestId('working-copy-pane')).toBeVisible();
    expect(view.queryByTestId('commit-pane')).toBeNull();
  });

  it('hands a commit to the commit pane', () => {
    const view = show({ kind: 'commit', oid });

    expect(view.getByTestId('commit-pane')).toHaveTextContent(`commit:${oid}`);
    expect(view.queryByTestId('working-copy-pane')).toBeNull();
  });

  it('routes a stash through the commit pane, still named a stash', () => {
    const view = show({ kind: 'stash', oid });

    expect(view.getByTestId('commit-pane')).toHaveTextContent(`stash:${oid}`);
    expect(view.queryByTestId('working-copy-pane')).toBeNull();
  });

  it('swaps panes when the subject changes kind', () => {
    const view = show({ kind: 'commit', oid });

    act(() => {
      useGraph.setState({ inspectorSubject: { kind: 'workingCopy' } });
    });

    expect(view.getByTestId('working-copy-pane')).toBeVisible();
    expect(view.queryByTestId('commit-pane')).toBeNull();
  });

  it('follows the selection to another commit', () => {
    const view = show({ kind: 'commit', oid });

    act(() => {
      useGraph.setState({ inspectorSubject: { kind: 'commit', oid: otherOid } });
    });

    expect(view.getByTestId('commit-pane')).toHaveTextContent(`commit:${otherOid}`);
  });
});

describe('Inspector keeps the file dock in step with the subject', () => {
  it('leaves the dock alone while a commit is the subject', () => {
    useUi.setState({ fileView: { kind: 'diff', target: { path: 'src/a.ts', oid } } });

    show({ kind: 'commit', oid });

    expect(useUi.getState().fileView?.target.oid).toBe(oid);
  });

  it("closes a commit's diff once the working copy is the subject", () => {
    useUi.setState({ fileView: { kind: 'diff', target: { path: 'src/a.ts', oid } } });

    show({ kind: 'workingCopy' });

    expect(useUi.getState().fileView).toBeNull();
  });

  it('keeps blame on the same path instead of closing it (ADR-0008)', () => {
    useUi.setState({ fileView: { kind: 'blame', target: { path: 'src/a.ts', oid } } });

    show({ kind: 'workingCopy' });

    const fileView = useUi.getState().fileView;
    expect(fileView?.kind).toBe('blame');
    expect(fileView?.target.path).toBe('src/a.ts');
    // Dropping the oid is what moves blame from the commit to the working tree.
    expect(fileView?.target.oid).toBeUndefined();
  });
});
