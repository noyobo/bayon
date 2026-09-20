import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { act, cleanup, render, waitFor } from '@testing-library/react';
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
  VirtualSplitDiff,
  virtualDiffKey,
} from '../../apps/desktop/src/features/diff/VirtualDiff';
import { useUi } from '../../apps/desktop/src/features/ui/store';

afterEach(() => {
  cleanup();
  useUi.getState().setDiffView('inline');
  useUi.getState().setWrapLines(false);
});

/**
 * A row's text sits on several nested nodes, so a text query matches each wrapper too.
 * Keeping the innermost hits leaves one element per rendered occurrence, which is what
 * "shows on both sides of the split" means.
 */
const innermost = (matches: HTMLElement[]) =>
  matches.filter((el) => !matches.some((other) => other !== el && el.contains(other)));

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

  it('keeps the same virtual key when Expand text arrives late', () => {
    const diff = file([context(1, 'before'), context(2, 'change'), context(3, 'after')]);

    expect(virtualDiffKey('split', diff)).toBe(virtualDiffKey('split', diff));
    expect(virtualDiffKey('inline', diff)).not.toBe(virtualDiffKey('split', diff));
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
      innermost(
        view.getAllByText(
          (_content, element) => element?.textContent === '  onShowPanelDialog() {',
        ),
      ),
    ).toHaveLength(2);

    const complete = expandTextDiffHunk(expanded!, 0, 'down', splitFileLines(text!), 12);
    expect(complete).not.toBeNull();
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    // The end of the file sits past the first window once every line is expanded, and
    // inline stacks more rows than split, so reach the tail instead of assuming it paints.
    const expectEofAtTail = async () => {
      scroll.scrollTop = 600;
      await act(async () => {
        scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
      });
      await waitFor(() => expect(innermost(view.getAllByText('EOF'))).toHaveLength(2));
    };

    await expectEofAtTail();
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();

    useUi.getState().setDiffView('inline');
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await expectEofAtTail();

    useUi.getState().setWrapLines(true);
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await expectEofAtTail();

    useUi.getState().setDiffView('split');
    view.rerender(
      createElement(DiffViewer, { ...props, diff: complete!, newLineCount: lineCount }),
    );

    await expectEofAtTail();
  });

  it('paints lines below the first window after the scrollport moves', async () => {
    const count = 400;
    const lines: DiffLine[] = Array.from({ length: count }, (_, i) => ({
      kind: 'deletion',
      oldLineNo: i + 1,
      newLineNo: null,
      content: `marker-line-${i}`,
    }));
    const diff = file(lines);
    diff.status = 'deleted';
    diff.hunks[0].header = `@@ -1,${count} +0,0 @@`;
    diff.hunks[0].oldLines = count;
    diff.hunks[0].newStart = 0;
    diff.hunks[0].newLines = 0;
    diff.deletions = count;

    const scroll = document.createElement('div');
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 400 },
    });
    document.body.append(scroll);
    const scrollRef = { current: scroll };

    const view = render(
      createElement(VirtualSplitDiff, {
        diff,
        scrollRef,
        language: null,
        useWordDiff: false,
      }),
      { container: scroll },
    );

    expect(view.getAllByText('marker-line-0').length).toBeGreaterThan(0);
    expect(view.queryByText('marker-line-200')).toBeNull();

    scroll.scrollTop = 200 * 20;
    await act(async () => {
      scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
    });

    await waitFor(() => expect(view.queryByText('marker-line-200')).not.toBeNull());
  });

  it('opts virtual diff painters out of the React Compiler', () => {
    const src = readFileSync(
      new URL('../../apps/desktop/src/features/diff/VirtualDiff.tsx', import.meta.url),
      'utf8',
    );
    for (const name of ['VirtualInlineDiffView', 'VirtualSplitDiffView']) {
      const start = src.indexOf(`function ${name}`);
      const window = src.slice(start, start + 1500);
      const directive = window.indexOf("'use no memo'");
      const virtualizer = window.indexOf('const virtualizer');
      expect(directive).toBeGreaterThan(-1);
      expect(directive).toBeLessThan(virtualizer);
    }
  });
});
