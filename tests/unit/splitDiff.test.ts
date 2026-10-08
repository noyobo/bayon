import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { demoFileDiffFor, demoFileText } from '../../apps/desktop/src/core/demo';
import { changeBarBlocks } from '../../apps/desktop/src/features/diff/changeBar';
import { DiffViewer } from '../../apps/desktop/src/features/diff/DiffViewer';
import { expandFromSide } from '../../apps/desktop/src/features/diff/diffPaint';
import { gutterClass } from '../../apps/desktop/src/features/diff/diffRow';
import {
  gutterBg,
  inlineGutterEdge,
  lineBg,
  markerBefore,
  splitGutterEdge,
} from '../../apps/desktop/src/features/diff/diffShared';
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

/** Expand paint DiffPanel would hand the viewer for one expandable side. */
const paintExpand = (diff: FileDiff, lineCount: number | null) =>
  expandFromSide(diff, lineCount, true, false, () => {});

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
    const bar = changeBarBlocks(inlineRows, 'inline');
    expect(bar).toHaveLength(1);
    expect(bar[0]?.hunkIndex).toBe(0);
    expect(bar[0]!.end - bar[0]!.start).toBe(40);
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
    const view = render(
      createElement(DiffViewer, { ...props, expand: paintExpand(unstaged, null) }),
      {
        container: scroll,
      },
    );
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();

    view.rerender(
      createElement(DiffViewer, { ...props, expand: paintExpand(unstaged, lineCount) }),
    );

    await waitFor(() => expect(view.getByRole('button', { name: 'Expand Down' })).toBeVisible());
    expect(view.getByText('32 unmodified lines')).toBeVisible();
    expect(view.getAllByText('8')).toHaveLength(2);
    expect(view.getAllByText('15')).toHaveLength(2);

    const expanded = expandTextDiffHunk(unstaged, 0, 'down', splitFileLines(text!));
    expect(expanded).not.toBeNull();
    view.rerender(
      createElement(DiffViewer, {
        ...props,
        diff: expanded!,
        expand: paintExpand(expanded!, lineCount),
      }),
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
      createElement(DiffViewer, {
        ...props,
        diff: complete!,
        expand: paintExpand(complete!, lineCount),
      }),
    );

    // The end of the file sits past the first window once every line is expanded, and
    // inline stacks more rows than split, so reach the tail instead of assuming it paints.
    const expectEofAtTail = async () => {
      scroll.scrollTop = 600;
      await act(async () => {
        scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
      });
      await waitFor(() => expect(innermost(view.getAllByText('EOF'))).toHaveLength(1));
    };

    await expectEofAtTail();
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();

    useUi.getState().setDiffView('inline');
    view.rerender(
      createElement(DiffViewer, {
        ...props,
        diff: complete!,
        expand: paintExpand(complete!, lineCount),
      }),
    );

    await expectEofAtTail();

    useUi.getState().setWrapLines(true);
    view.rerender(
      createElement(DiffViewer, {
        ...props,
        diff: complete!,
        expand: paintExpand(complete!, lineCount),
      }),
    );

    await expectEofAtTail();

    useUi.getState().setDiffView('split');
    view.rerender(
      createElement(DiffViewer, {
        ...props,
        diff: complete!,
        expand: paintExpand(complete!, lineCount),
      }),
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

  it('replaces add/del wash on line numbers with the changed-gutter plate', () => {
    expect(gutterBg('deletion')).toContain('bg-diff-gutter-changed');
    expect(gutterBg('deletion')).not.toContain('text-diff-gutter-text');
    expect(gutterBg('deletion')).toContain('hover:bg-diff-gutter-changed-hover');
    expect(gutterBg('addition')).toContain('bg-diff-gutter-changed');
    expect(gutterBg('context')).toBe('');
    // A hovered hunk lifts the plate to the hover tint instead of drawing an edge.
    expect(gutterBg('deletion', true)).toBe('bg-diff-gutter-changed-hover');
    expect(gutterBg('addition', true)).toBe('bg-diff-gutter-changed-hover');
    expect(gutterBg('context', true)).toBe('');
    expect(splitGutterEdge('old')).toBe(
      'border-l-[length:var(--diff-border-size)] border-diff-del-ink',
    );
    expect(splitGutterEdge('new')).toBe(
      'border-r-[length:var(--diff-border-size)] border-diff-add-ink',
    );
    // Context rows keep the same edge width so the gutter rule stays vertically aligned.
    expect(splitGutterEdge('old', false)).toBe(
      'border-l-[length:var(--diff-border-size)] border-diff-gutter-border',
    );
    expect(splitGutterEdge('new', false)).toBe(
      'border-r-[length:var(--diff-border-size)] border-diff-gutter-border',
    );
    // Inline gutter edge is the same width for every kind so the single-column rule aligns.
    expect(inlineGutterEdge('deletion')).toBe(
      'border-r-[length:var(--diff-border-size)] border-diff-del-ink',
    );
    expect(inlineGutterEdge('addition')).toBe(
      'border-r-[length:var(--diff-border-size)] border-diff-add-ink',
    );
    expect(inlineGutterEdge('context')).toBe(
      'border-r-[length:var(--diff-border-size)] border-diff-gutter-border',
    );
    // Change marker is a ::before glyph in the code's left padding — no extra column.
    expect(markerBefore('addition')).toContain("before:content-['+']");
    expect(markerBefore('addition')).toContain('before:text-diff-add-ink');
    expect(markerBefore('deletion')).toContain("before:content-['−']");
    expect(markerBefore('deletion')).toContain('before:text-diff-del-ink');
    expect(markerBefore('context')).toBe('');
    expect(gutterClass).toContain('text-diff-gutter-text');
    expect(lineBg('deletion')).toBe('bg-diff-line-del');
    expect(lineBg('addition')).toBe('bg-diff-line-add');
    expect(lineBg('context')).toBe('');
    expect(lineBg('moved')).toBe('bg-diff-line-move');
    expect(inlineGutterEdge('moved')).toContain('border-diff-move-ink');
    expect(markerBefore('deletion', 'moved')).toContain('before:text-diff-move-ink');
    expect(markerBefore('deletion', 'moved')).toContain("before:content-['−']");
    expect(gutterBg('moved')).toContain('bg-diff-gutter-changed');
    expect(splitGutterEdge('old', 'moved')).toContain('border-diff-move-ink');
  });

  it('paints the 20px split gap with the accent on the taller side', () => {
    const virtual = readFileSync(
      new URL('../../apps/desktop/src/features/diff/VirtualDiff.tsx', import.meta.url),
      'utf8',
    );
    const viewer = readFileSync(
      new URL('../../apps/desktop/src/features/diff/DiffViewer.tsx', import.meta.url),
      'utf8',
    );
    const chrome = readFileSync(
      new URL('../../apps/desktop/src/features/diff/diffChrome.tsx', import.meta.url),
      'utf8',
    );
    expect(virtual).toContain('ChangeBarBlocks');
    expect(virtual).toContain('relative w-5 shrink-0');
    expect(chrome).toContain('bg-diff-change-bar');
    expect(chrome).toContain('ChangeBarHunkButton');
    expect(chrome).toContain('text-diff-change-bar-check-on');
    expect(viewer).toContain('ChangeBarCell');
    expect(viewer).toContain('flex min-w-0 flex-1 flex-row-reverse');
    const tokens = readFileSync(
      new URL('../../packages/design-system/src/tokens/diff.css', import.meta.url),
      'utf8',
    );
    const preset = readFileSync(
      new URL('../../packages/design-system/src/theme.css', import.meta.url),
      'utf8',
    );
    expect(tokens).toContain('--diff-change-bar: var(--primary)');
    expect(tokens).toContain('--diff-change-bar-a:');
    expect(tokens).toContain('--diff-change-bar-checked-a:');
    expect(tokens).toContain('--diff-gutter-text: var(--foreground)');
    expect(tokens).toContain('--diff-border-size:');
    expect(tokens).toContain('--diff-change-bar-check:');
    expect(tokens).toContain('--diff-change-bar-check-on-a:');
    expect(chrome).toContain('bg-diff-change-bar-checked');
    expect(preset).toContain(
      '--color-diff-change-bar: hsl(var(--diff-change-bar) / var(--diff-change-bar-a))',
    );
    expect(preset).toContain(
      '--color-diff-change-bar-checked: hsl(var(--diff-change-bar) / var(--diff-change-bar-checked-a))',
    );
    expect(preset).toContain('--color-diff-gutter-text: hsl(var(--diff-gutter-text))');
    expect(preset).toContain('--color-diff-change-bar-check:');
    expect(preset).toContain('--color-diff-change-bar-check-on:');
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
