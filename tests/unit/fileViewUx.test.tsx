import { afterEach, describe, expect, it } from 'bun:test';
import { commitBlockReason, commitButtonHint } from '@bayon/core';
import { Stepper } from '@bayon/design-system';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { CommitScopeToggle } from '../../apps/desktop/src/features/diff/CommitScopeToggle';
import { DiffOptionsToolbar } from '../../apps/desktop/src/features/diff/DiffOptionsToolbar';
import { FileViewIdentity } from '../../apps/desktop/src/features/file-view/FileViewIdentity';
import { useUi } from '../../apps/desktop/src/features/ui/store';

const preferences = {
  wordDiff: useUi.getState().wordDiff,
  ignoreWhitespace: useUi.getState().ignoreWhitespace,
  wrapLines: useUi.getState().wrapLines,
  fullFileDiff: useUi.getState().fullFileDiff,
  diffView: useUi.getState().diffView,
};
afterEach(() => {
  cleanup();
  useUi.setState(preferences);
});

describe('file view reading chrome', () => {
  it('selects the requested layout without toggling an already selected option', () => {
    useUi.setState({ diffView: 'inline' });
    const view = render(<DiffOptionsToolbar wrapUnavailable={false} />);
    const inline = view.getByRole('button', { name: 'Show inline diff' });
    const split = view.getByRole('button', { name: 'Show side-by-side diff' });
    expect(inline.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(split);
    expect(useUi.getState().diffView).toBe('split');
    expect(split.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(split);
    expect(useUi.getState().diffView).toBe('split');
    fireEvent.click(inline);
    expect(useUi.getState().diffView).toBe('inline');
  });
  it('only requests a scope change when choosing the other segment', () => {
    let calls = 0;
    const onToggle = () => {
      calls += 1;
    };
    const view = render(<CommitScopeToggle all onToggle={onToggle} />);
    fireEvent.click(view.getByRole('button', { name: 'Show all files' }));
    expect(calls).toBe(0);
    fireEvent.click(view.getByRole('button', { name: 'Show one file' }));
    expect(calls).toBe(1);
    view.rerender(<CommitScopeToggle all={false} onToggle={onToggle} />);
    expect(view.getByRole('button', { name: 'Show one file' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(view.getByRole('button', { name: 'Show all files' }));
    expect(calls).toBe(2);
  });
  it('keeps revision context without a redundant view label', () => {
    const view = render(
      <FileViewIdentity path="src/deep/file.ts" mode="History" revision="abc1234 → def5678" />,
    );
    expect(view.getByText('src/deep/file.ts', { selector: '.sr-only' })).toBeTruthy();
    expect(view.queryByText('History')).toBeNull();
    expect(view.getByText('abc1234 → def5678')).toBeTruthy();
    view.rerender(<FileViewIdentity path="src/deep/file.ts" />);
    expect(view.getByText('src/deep/file.ts', { selector: '.sr-only' })).toBeTruthy();
    expect(view.queryByText('History')).toBeNull();
    expect(view.queryByText('abc1234 → def5678')).toBeNull();
  });
  it('describes display options without adding visible toolbar labels', () => {
    useUi.setState({
      wordDiff: false,
      ignoreWhitespace: false,
      wrapLines: false,
      fullFileDiff: false,
    });
    const view = render(<DiffOptionsToolbar wrapUnavailable={false} />);
    expect(view.queryByText('Changes only', { exact: true })).toBeNull();
    act(() => useUi.setState({ fullFileDiff: true, ignoreWhitespace: true }));
    expect(view.queryByText('Whole file', { exact: true })).toBeNull();
    expect(view.queryByText('Whitespace hidden', { exact: true })).toBeNull();
    const id = view.getByRole('button', { name: 'View options' }).getAttribute('aria-describedby');
    expect(document.getElementById(id!)?.textContent).toContain('Whitespace hidden, Whole file');
  });
  it('disables only the relevant change boundary and distinguishes the unvisited state', () => {
    const props = {
      noun: 'Change',
      axis: 'y' as const,
      count: 2,
      prevHint: 'Previous',
      nextHint: 'Next',
      onStep: () => {},
    };
    const view = render(<Stepper {...props} index={-1} />);
    expect(view.getByRole('group', { name: 'Change — of 2' })).toBeTruthy();
    expect(
      (view.getByRole('button', { name: 'Previous change' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((view.getByRole('button', { name: 'Next change' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    view.rerender(<Stepper {...props} index={1} />);
    expect((view.getByRole('button', { name: 'Next change' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (view.getByRole('button', { name: 'Previous change' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});

describe('commit availability', () => {
  const ready = {
    committing: false,
    summary: 'Merge branch',
    amend: false,
    amendReady: false,
    stagedCount: 0,
    isMerge: true,
  };
  it('keeps a conflicted merge blocked while allowing the resolved merge without staged files', () => {
    const blocked = { ...ready, hasConflicts: true };
    expect(commitBlockReason(blocked)).toBe('Resolve conflicts before committing');
    expect(commitButtonHint(blocked)).toBe(commitBlockReason(blocked)!);
    expect(commitBlockReason(ready)).toBeNull();
  });
  it('allows intentional empty commits and message-only amendments but still requires a message', () => {
    expect(commitBlockReason({ ...ready, isMerge: false })).toBe('Select files to commit');
    expect(commitBlockReason({ ...ready, isMerge: false, allowEmpty: true })).toBeNull();
    expect(commitBlockReason({ ...ready, allowEmpty: true, summary: '  ' })).toBe(
      'Enter a commit message',
    );
    expect(
      commitBlockReason({ ...ready, isMerge: false, amend: true, amendReady: true, summary: '' }),
    ).toBeNull();
  });
});
