import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { commitBlockReason, commitButtonHint } from '@bayon/core';
import { Stepper } from '@bayon/design-system';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { CommitScopeToggle } from '../../apps/desktop/src/features/diff/CommitScopeToggle';
import { DiffOptionsToolbar } from '../../apps/desktop/src/features/diff/DiffOptionsToolbar';
import { FileViewHeader } from '../../apps/desktop/src/features/file-view/FileViewHeader';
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
  it('cycles one layout button through automatic, inline, and side-by-side', () => {
    useUi.setState({ diffView: 'auto' });
    const view = render(<DiffOptionsToolbar wrapUnavailable={false} />);
    const button = () => view.getByRole('button', { name: /^Diff layout:/ });
    expect(view.getAllByRole('button', { name: /^Diff layout:/ })).toHaveLength(1);
    expect(button().getAttribute('aria-label')).toBe('Diff layout: Automatic. Switch to Inline');
    fireEvent.click(button());
    expect(useUi.getState().diffView).toBe('inline');
    expect(button().getAttribute('aria-label')).toBe('Diff layout: Inline. Switch to Side-by-side');
    fireEvent.click(button());
    expect(useUi.getState().diffView).toBe('split');
    expect(button().getAttribute('aria-label')).toBe(
      'Diff layout: Side-by-side. Switch to Automatic',
    );
    fireEvent.click(button());
    expect(useUi.getState().diffView).toBe('auto');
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
    expect(document.getElementById(id!)?.textContent).toContain('Whitespace ignored, Whole file');
  });
  it('reports word diff as unavailable for a file with one side', () => {
    const summary = (view: ReturnType<typeof render>) => {
      const id = view
        .getByRole('button', { name: 'View options' })
        .getAttribute('aria-describedby');
      return document.getElementById(id!)?.textContent ?? '';
    };
    useUi.setState({ wordDiff: true, ignoreWhitespace: false, wrapLines: false });
    const normal = render(<DiffOptionsToolbar wrapUnavailable={false} />);
    expect(summary(normal)).toContain('Word diff');
    cleanup();
    const oneSided = render(<DiffOptionsToolbar wrapUnavailable={false} wordDiffUnavailable />);
    expect(summary(oneSided)).toContain('Word diff unavailable');
    expect(summary(oneSided)).not.toContain('Word diff,');
    const source = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/diff/DiffOptionsToolbar.tsx'),
      'utf8',
    );
    expect(source).toContain('disabled={wordDiffUnavailable}');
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

describe('shared diff file header', () => {
  it('keeps file actions independent of card folding', () => {
    let folds = 0;
    const opened: string[] = [];
    const view = render(
      <FileViewHeader
        path="src/main.ts"
        oid="commit-a"
        collapse={{
          closed: false,
          selected: true,
          onToggle: () => {
            folds++;
          },
        }}
        onOpenFollow={(kind) => opened.push(kind)}
      />,
    );
    fireEvent.click(view.getByRole('button', { name: 'File history' }));
    fireEvent.click(view.getByRole('button', { name: 'Blame' }));
    expect(opened).toEqual(['history', 'blame']);
    expect(folds).toBe(0);
    fireEvent.click(view.getByRole('button', { name: 'Collapse src/main.ts' }));
    expect(folds).toBe(1);
  });
  it('blames the displayed commit and leaves unavailable blame disabled', () => {
    const original = {
      fileView: useUi.getState().fileView,
      selectedFile: useUi.getState().selectedFile,
    };
    const view = render(<FileViewHeader path="src/main.ts" oid="commit-a" />);
    fireEvent.click(view.getByRole('button', { name: 'Blame' }));
    expect(useUi.getState().fileView).toEqual({
      kind: 'blame',
      target: { path: 'src/main.ts', oid: 'commit-a', staged: undefined },
    });
    view.rerender(<FileViewHeader path="new.ts" canBlame={false} />);
    expect((view.getByRole('button', { name: 'Blame' }) as HTMLButtonElement).disabled).toBe(true);
    useUi.setState(original);
  });
});

describe('file header context menu', () => {
  it('copies the exact relative path without folding the card', async () => {
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    let folds = 0;
    try {
      const view = render(
        <FileViewHeader
          path="src/a file.ts"
          collapse={{
            closed: false,
            selected: false,
            onToggle: () => {
              folds++;
            },
          }}
        />,
      );
      fireEvent.contextMenu(view.getByRole('button', { name: 'Collapse src/a file.ts' }), {
        clientX: 20,
        clientY: 30,
      });
      fireEvent.click(view.getByRole('menuitem', { name: 'Copy Relative File Path', exact: true }));
      expect(clipboard).toHaveBeenCalledWith('src/a file.ts');
      expect(folds).toBe(0);
    } finally {
      clipboard.mockRestore();
    }
  });
  it('routes menu follow actions through the same multi-file navigation as the icons', () => {
    const opened: Array<[string, string | null | undefined]> = [];
    const view = render(
      <FileViewHeader
        path="src/main.ts"
        oid="commit-a"
        collapse={{ closed: true, selected: false, onToggle: () => {} }}
        onOpenFollow={(kind, rev) => opened.push([kind, rev])}
      />,
    );
    const expand = view.getByRole('button', { name: 'Expand src/main.ts' });
    fireEvent.keyDown(expand, { key: 'F10', shiftKey: true });
    fireEvent.click(view.getByRole('menuitem', { name: 'Blame at this commit', exact: true }));
    expect(opened).toEqual([['blame', 'commit-a']]);
  });
  it('keeps every reading mode on the header and marks the current one', () => {
    const view = render(<FileViewHeader path="main.ts" kind="history" />);
    expect(view.getByRole('button', { name: 'Diff' }).getAttribute('aria-pressed')).toBe('false');
    expect(view.getByRole('button', { name: 'File history' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(view.getByRole('button', { name: 'Blame' }).getAttribute('aria-pressed')).toBe('false');
    view.rerender(<FileViewHeader path="main.ts" kind="blame" />);
    expect(view.getByRole('button', { name: 'Blame' }).getAttribute('aria-pressed')).toBe('true');
    expect(view.getByRole('button', { name: 'File history' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });
});
