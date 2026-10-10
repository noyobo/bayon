import { afterEach, expect, it, spyOn } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, render } from '@testing-library/react';
import * as ipc from '../../apps/desktop/src/core/ipc';
import { DiffViewer } from '../../apps/desktop/src/features/diff/DiffViewer';
import { combineWorkingCopyDiffs } from '../../apps/desktop/src/features/diff/document/diffDocument';
import { expandTextDiffHunk } from '../../apps/desktop/src/features/diff/model/textDiffExpansion';
import { diffHighlightLines } from '../../apps/desktop/src/features/diff/render/diffShared';
import {
  htmlFromRuns,
  rememberLineRuns,
  runsFor,
  uncoveredSpan,
} from '../../apps/desktop/src/shared/highlight';

function sample(): FileDiff {
  return {
    path: 'highlight-refresh.ts',
    oldPath: null,
    status: 'modified',
    additions: 1,
    deletions: 0,
    isBinary: false,
    isImage: false,
    oldBytes: null,
    newBytes: null,
    hunks: [
      {
        header: '@@ -1,1 +1,2 @@',
        oldStart: 1,
        oldLines: 1,
        newStart: 1,
        newLines: 2,
        lines: [
          { kind: 'context', oldLineNo: 1, newLineNo: 1, content: '/* comment */' },
          { kind: 'addition', oldLineNo: null, newLineNo: 2, content: 'const value = 1;' },
        ],
      },
    ],
  };
}

afterEach(cleanup);

for (const direction of ['up', 'down'] as const) {
  it(`keeps existing colors during ${direction} expansion and only replaces invalid coverage`, async () => {
    const desktop = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
    Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
    const listen = spyOn(ipc, 'listen').mockResolvedValue(() => {});
    const finish: Array<() => void> = [];
    let calls = 0;
    const classify = spyOn(ipc, 'highlightLines').mockImplementation(
      async (_token, _gen, lines) => {
        const first = ++calls === 1;
        if (!first) await new Promise<void>((resolve) => finish.push(resolve));
        return {
          cancelled: false,
          lines: lines.map(() => [
            { start: 0, end: 5, className: first ? 'hljs-keyword' : 'hljs-string' },
          ]),
        };
      },
    );
    try {
      const original = sample();
      if (direction === 'up') {
        const hunk = original.hunks[0]!;
        hunk.oldStart = 2;
        hunk.newStart = 2;
        hunk.lines.forEach((line) => {
          if (line.oldLineNo != null) line.oldLineNo++;
          if (line.newLineNo != null) line.newLineNo++;
        });
      }
      const scrollRef = { current: document.createElement('div') };
      const view = render(<DiffViewer diff={original} scrollRef={scrollRef} />);
      await act(async () => {});
      const keyword = () =>
        Array.from(view.container.querySelectorAll('[data-hl]')).find(
          (node) => node.textContent === 'const value = 1;',
        )!;
      expect(keyword().innerHTML).toContain('hljs-keyword');
      const contents =
        direction === 'up'
          ? ['/*', '/* comment */', 'const value = 1;']
          : ['/* comment */', 'const value = 1;', 'const more = 2;'];
      const expanded = expandTextDiffHunk(original, 0, direction, contents)!;
      view.rerender(<DiffViewer diff={expanded} scrollRef={scrollRef} />);
      expect(keyword().innerHTML).toContain('hljs-keyword');
      const pending = uncoveredSpan(original.hunks[0]!.lines[1]!, 0, 'const value = 1;'.length);
      if (direction === 'down') expect(pending).toBeNull();
      else expect(pending).not.toBeNull();
      await act(async () => {});
      expect(calls).toBe(2);
      await act(async () => {
        finish.forEach((resolve) => resolve());
      });
      expect(keyword().innerHTML).toContain(direction === 'up' ? 'hljs-string' : 'hljs-keyword');
      if (direction === 'down') {
        const added = Array.from(view.container.querySelectorAll('[data-hl]')).find(
          (node) => node.textContent === 'const more = 2;',
        )!;
        expect(added.innerHTML).toContain('hljs-string');
      }
    } finally {
      finish.forEach((resolve) => resolve());
      cleanup();
      listen.mockRestore();
      classify.mockRestore();
      if (desktop) Object.defineProperty(window, '__TAURI_INTERNALS__', desktop);
      else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
    }
  });
}

it('retains colors on the first paint after staging replaces diff objects', async () => {
  const desktop = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
  Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
  const listen = spyOn(ipc, 'listen').mockResolvedValue(() => {});
  const classify = spyOn(ipc, 'highlightLines').mockImplementation(
    async (_token, _generation, lines) => ({
      cancelled: false,
      lines: lines.map(() => [{ start: 0, end: 5, className: 'hljs-keyword' }]),
    }),
  );
  const scrollRef = { current: document.createElement('div') };
  try {
    const original = sample();
    const second = structuredClone(original.hunks[0]!);
    second.header = '@@ -20,1 +20,2 @@';
    second.oldStart = 20;
    second.newStart = 20;
    second.lines[1]!.content = 'let other = 2;';
    original.hunks.push(second);
    const view = render(<DiffViewer diff={original} scrollRef={scrollRef} />);
    await act(async () => {});
    expect(classify).toHaveBeenCalledTimes(1);

    const refreshed = structuredClone(original);
    view.rerender(<DiffViewer diff={refreshed} scrollRef={scrollRef} />);
    const line = refreshed.hunks[0]!.lines[1]!;
    expect(htmlFromRuns(line.content, runsFor(line), 0, line.content.length)).toContain(
      'hljs-keyword',
    );
    expect(uncoveredSpan(line, 0, line.content.length)).toBeNull();
    await act(async () => {});
    expect(classify).toHaveBeenCalledTimes(1);

    const mixed = combineWorkingCopyDiffs(
      { ...refreshed, hunks: [refreshed.hunks[1]!] },
      { ...refreshed, hunks: [refreshed.hunks[0]!] },
    )!.diff;
    view.rerender(<DiffViewer diff={mixed} scrollRef={scrollRef} />);
    await act(async () => {});
    expect(classify).toHaveBeenCalledTimes(1);

    const edited = structuredClone(mixed);
    edited.hunks[0]!.lines[0]!.content = '/* unclosed comment';
    view.rerender(<DiffViewer diff={edited} scrollRef={scrollRef} />);
    expect(runsFor(edited.hunks[0]!.lines[1]!)).toBeUndefined();
    expect(runsFor(edited.hunks[1]!.lines[1]!)).toBeDefined();
    await act(async () => {});
    expect(classify).toHaveBeenCalledTimes(2);
  } finally {
    cleanup();
    listen.mockRestore();
    classify.mockRestore();
    if (desktop) Object.defineProperty(window, '__TAURI_INTERNALS__', desktop);
    else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
  }
});

it('reuses staged and unstaged hunks after reordering and line-number changes', async () => {
  const { reuseHighlightRuns } = await import('../../apps/desktop/src/shared/highlight');
  const first = sample();
  const second = sample();
  second.hunks[0]!.lines[1]!.content = 'let other = 2;';
  const before = [
    ...diffHighlightLines(first, 'typescript'),
    ...diffHighlightLines(second, 'typescript'),
  ];
  rememberLineRuns(
    before.map((line) => line.key),
    before.map(() => [{ start: 0, end: 3, className: 'hljs-keyword' }]),
    { froms: before.map(() => 0), widths: before.map((line) => line.text.length) },
  );
  const nextFirst = structuredClone(first);
  const nextSecond = structuredClone(second);
  nextFirst.hunks[0]!.lines[1]!.newLineNo = 25;
  const after = [
    ...diffHighlightLines(nextSecond, 'typescript'),
    ...diffHighlightLines(nextFirst, 'typescript'),
  ];
  reuseHighlightRuns(before, after);
  for (const line of after) {
    expect(runsFor(line.key)?.[0]?.className).toBe('hljs-keyword');
    expect(uncoveredSpan(line.key, 0, line.text.length)).toBeNull();
  }
});

it('invalidates a matching line when its preceding comment, language, kind, or hunk boundary changes', async () => {
  const { reuseHighlightRuns } = await import('../../apps/desktop/src/shared/highlight');
  for (const change of ['comment', 'language', 'kind', 'boundary']) {
    const diff = sample();
    const before = diffHighlightLines(diff, 'typescript');
    rememberLineRuns(
      before.map((line) => line.key),
      before.map(() => [{ start: 0, end: 5, className: 'hljs-keyword' }]),
      { froms: before.map(() => 0), widths: before.map((line) => line.text.length) },
    );
    // Keep the same line objects to verify stale WeakMap entries are removed too.
    const after = before.map((line) => ({ ...line }));
    if (change === 'comment') after[0]!.text = '/* unclosed comment';
    if (change === 'language') after[0]!.language = 'python';
    if (change === 'kind') after[0]!.kind = 'deletion';
    if (change === 'boundary') after[1]!.fresh = true;
    reuseHighlightRuns(before, after);
    expect(runsFor(after[1]!.key)).toBeUndefined();
    expect(uncoveredSpan(after[1]!.key, 0, after[1]!.text.length)).not.toBeNull();
  }
});

it('preserves horizontal slice coverage without sharing mutable coverage arrays', async () => {
  const { reuseHighlightRuns } = await import('../../apps/desktop/src/shared/highlight');
  const before = [
    { key: {}, text: 'a'.repeat(500), language: 'typescript', kind: 'context', fresh: true },
  ];
  const after = before.map((line) => ({ ...line, key: {} }));
  rememberLineRuns([before[0]!.key], [[{ start: 0, end: 5, className: 'hljs-keyword' }]], {
    froms: [0],
    widths: [240],
  });
  rememberLineRuns([before[0]!.key], [[{ start: 0, end: 4, className: 'hljs-string' }]], {
    froms: [300],
    widths: [4],
  });
  reuseHighlightRuns(before, after);
  expect(uncoveredSpan(after[0]!.key, 0, 240)).toBeNull();
  expect(uncoveredSpan(after[0]!.key, 300, 304)).toBeNull();
  expect(runsFor(after[0]!.key)).toEqual(runsFor(before[0]!.key));
  rememberLineRuns([after[0]!.key], [[]], { froms: [240], widths: [60] });
  expect(uncoveredSpan(after[0]!.key, 0, 304)).toBeNull();
  expect(uncoveredSpan(before[0]!.key, 0, 304)).toEqual({ start: 240, end: 304 });
});

it('keeps coverage for an unchanged prefix when Blame or Conflict replaces line objects', async () => {
  const { reuseHighlightRuns } = await import('../../apps/desktop/src/shared/highlight');
  const before = ['const a = 1;', 'const b = 2;', 'const c = 3;'].map((text, index) => ({
    key: {},
    text,
    language: 'typescript',
    kind: 'context',
    fresh: index === 0,
  }));
  rememberLineRuns(
    before.map((line) => line.key),
    before.map(() => [{ start: 0, end: 5, className: 'hljs-keyword' }]),
    { froms: before.map(() => 0), widths: before.map((line) => line.text.length) },
  );
  const after = before.map((line) => ({ ...line, key: {} }));
  after[1]!.text = '/* unclosed';
  reuseHighlightRuns(before, after);
  expect(uncoveredSpan(after[0]!.key, 0, after[0]!.text.length)).toBeNull();
  expect(runsFor(after[0]!.key)).toEqual(runsFor(before[0]!.key));
  expect(runsFor(after[1]!.key)).toBeUndefined();
  expect(runsFor(after[2]!.key)).toBeUndefined();
});
