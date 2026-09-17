import { afterEach, describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { demoFileDiffFor, demoFileText } from '../../apps/desktop/src/core/demo';
import { DiffViewer } from '../../apps/desktop/src/features/diff/DiffViewer';
import {
  expandTextDiffHunk,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/textDiffExpansion';
import {
  diffRowKey,
  flatRowsHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  virtualDiffKey,
} from '../../apps/desktop/src/features/diff/VirtualDiff';
import { useUi } from '../../apps/desktop/src/features/ui/store';

afterEach(() => {
  cleanup();
  useUi.getState().setDiffView('inline');
  useUi.getState().setWrapLines(false);
});

function file(lines: DiffLine[]): FileDiff {
  const hunk: DiffHunk = {
    header: '@@ -1,3 +1,3 @@',
    oldStart: 1,
    oldLines: 3,
    newStart: 1,
    newLines: 3,
    lines,
  };
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    hunks: [hunk],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: 1,
    deletions: 1,
    oldBytes: null,
    newBytes: null,
  };
}

const context = (no: number, content: string): DiffLine => ({
  kind: 'context',
  oldLineNo: no,
  newLineNo: no,
  content,
});

describe('split diff rows', () => {
  it('owns paired rows independently from inline rows', () => {
    const diff = file([
      context(1, 'before'),
      { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: 'old' },
      { kind: 'addition', oldLineNo: null, newLineNo: 2, content: 'new' },
      context(3, 'after'),
    ]);

    const inlineRows = flattenInlineDiff(diff);
    const splitRows = flattenSplitDiff(diff);

    expect(inlineRows.filter((row) => row.kind === 'line')).toHaveLength(4);
    expect(splitRows.filter((row) => row.kind === 'pair')).toHaveLength(3);
    expect(splitRows.some((row) => row.kind === 'line')).toBe(false);
    expect(flatRowsHeight(splitRows)).toBeLessThan(flatRowsHeight(inlineRows));
  });

  it('uses split-only keys after an inline-to-split transition', () => {
    const diff = file([
      { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: 'old one' },
      { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: 'old two' },
      { kind: 'addition', oldLineNo: null, newLineNo: 1, content: 'new one' },
    ]);

    const inlineKeys = flattenInlineDiff(diff).map(diffRowKey);
    const splitRows = flattenSplitDiff(diff);
    const splitKeys = splitRows.map(diffRowKey);

    expect(splitRows.filter((row) => row.kind === 'pair')).toHaveLength(2);
    expect(splitKeys.filter((key) => key.startsWith('p:'))).toHaveLength(2);
    expect(splitKeys.some((key) => inlineKeys.includes(key) && key.startsWith('l:'))).toBe(false);
    expect(new Set(splitKeys).size).toBe(splitKeys.length);
  });

  it('remounts when split expansion data becomes available', () => {
    const diff = file([context(1, 'before'), context(2, 'change'), context(3, 'after')]);

    expect(virtualDiffKey('split', diff, null)).not.toBe(virtualDiffKey('split', diff, 48));
    expect(virtualDiffKey('inline', diff, 48)).not.toBe(virtualDiffKey('split', diff, 48));
  });

  it('renders the late Expand Down row for the complete unstaged fixture', async () => {
    const path = 'lynx-miniapp/pages/home/index.js';
    const unstaged = demoFileDiffFor(path, false);
    const staged = demoFileDiffFor(path, true);
    const text = demoFileText(path, false);
    const lineCount = text?.trimEnd().split('\n').length ?? 0;
    const scroll = document.createElement('div');
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 880 },
      clientHeight: { configurable: true, value: 500 },
    });
    document.body.append(scroll);
    const scrollRef = { current: scroll };
    const props = {
      diff: unstaged,
      scrollRef,
      onExpand: () => {},
    };

    expect(staged.hunks).toHaveLength(0);
    expect(lineCount).toBe(48);
    useUi.getState().setDiffView('split');
    const view = render(createElement(DiffViewer, { ...props, newLineCount: null }), {
      container: scroll,
    });
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();

    view.rerender(createElement(DiffViewer, { ...props, newLineCount: lineCount }));

    await waitFor(() => expect(view.getByRole('button', { name: 'Expand Down' })).toBeVisible());
    expect(view.getByText('32 unmodified lines')).toBeVisible();
    expect(view.getAllByText('8')).toHaveLength(2);
    expect(view.getAllByText('15')).toHaveLength(2);

    const expanded = expandTextDiffHunk(unstaged, 0, 'down', splitFileLines(text!));
    expect(expanded).not.toBeNull();
    view.rerender(
      createElement(DiffViewer, { ...props, diff: expanded!, newLineCount: lineCount }),
    );

    await waitFor(() => expect(view.getByText('12 unmodified lines')).toBeVisible());
    expect(
      view.getAllByText((_content, element) => element?.textContent === '  onShowPanelDialog() {'),
    ).toHaveLength(2);

    const complete = expandTextDiffHunk(expanded!, 0, 'down', splitFileLines(text!), 12);
    expect(complete).not.toBeNull();
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await waitFor(() => expect(view.getAllByText('EOF')).toHaveLength(2));
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();

    useUi.getState().setDiffView('inline');
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await waitFor(() => expect(view.getAllByText('EOF')).toHaveLength(2));

    useUi.getState().setWrapLines(true);
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await waitFor(() => expect(view.getAllByText('EOF')).toHaveLength(2));

    useUi.getState().setDiffView('split');
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await waitFor(() => expect(view.getAllByText('EOF')).toHaveLength(2));
  });
});
