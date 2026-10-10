import { afterEach, expect, it, spyOn } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, render } from '@testing-library/react';
import * as ipcModule from '../../apps/desktop/src/core/ipc';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { DiffViewer } from '../../apps/desktop/src/features/diff/DiffViewer';
import { useDiffDocument } from '../../apps/desktop/src/features/diff/document/diffDocument';
import { assembleWorkingCopyPaint } from '../../apps/desktop/src/features/diff/document/diffPaint';

const workText = Array.from(
  { length: 30 },
  (_, index) => `const line${index + 1} = ${index + 1};`,
).join('\n');
const headText = workText
  .replace('const line8 = 8;', 'const line8 = 0;')
  .replace('const line24 = 24;', 'const line24 = 0;');
const partialText = headText.replace('const line8 = 0;', 'const line8 = 8;');

function diffAt(...numbers: number[]): FileDiff {
  return {
    path: 'whole-refresh.ts',
    oldPath: null,
    status: 'modified',
    additions: numbers.length,
    deletions: numbers.length,
    isBinary: false,
    isImage: false,
    oldBytes: null,
    newBytes: null,
    hunks: numbers.map((n) => ({
      header: `@@ -${n},1 +${n},1 @@`,
      oldStart: n,
      oldLines: 1,
      newStart: n,
      newLines: 1,
      lines: [
        { kind: 'deletion', oldLineNo: n, newLineNo: null, content: `const line${n} = 0;` },
        { kind: 'addition', oldLineNo: null, newLineNo: n, content: `const line${n} = ${n};` },
      ],
    })),
  };
}

afterEach(cleanup);

it('keeps Whole file geometry and colors through unstaged, mixed and staged refreshes', async () => {
  const desktop = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
  Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
  const listen = spyOn(ipcModule, 'listen').mockResolvedValue(() => {});
  const classify = spyOn(ipcModule, 'highlightLines').mockImplementation(
    async (_token, _generation, lines) => ({
      cancelled: false,
      lines: lines.map(() => [{ start: 0, end: 5, className: 'hljs-keyword' }]),
    }),
  );
  let unstaged: FileDiff | null = diffAt(8, 24);
  let staged: FileDiff | null = null;
  let indexText = headText;
  let deferText = false;
  let finishText!: () => void;
  const load = spyOn(ipc, 'diffFile').mockImplementation(async (_repo, _file, isStaged) =>
    structuredClone(isStaged ? staged : unstaged),
  );
  const text = spyOn(ipc, 'diffFileText').mockImplementation((_repo, _file, _rev, isStaged) => {
    const value = isStaged ? indexText : workText;
    if (deferText && isStaged)
      return new Promise((resolve) => {
        finishText = () => resolve(value);
      });
    return Promise.resolve(value);
  });
  const frames: string[] = [];
  const scrollRef = { current: document.createElement('div') };
  function WholeDiff({ refreshKey }: { refreshKey: string }) {
    const doc = useDiffDocument({
      repoPath: '/repo',
      target: { path: 'whole-refresh.ts' },
      wholeFile: true,
      refreshKey,
    });
    const paint = assembleWorkingCopyPaint({ ...doc, wholeFile: true });
    if (!paint) return null;
    frames.push(
      JSON.stringify(
        paint.diff.hunks.map((hunk) => hunk.lines.map((line) => [line.kind, line.content])),
      ),
    );
    return <DiffViewer diff={paint.diff} scrollRef={scrollRef} />;
  }
  try {
    const view = render(<WholeDiff refreshKey="0" />);
    await act(async () => {});
    const wholeFrame = frames.at(-1)!;
    const calls = classify.mock.calls.length;
    expect(wholeFrame).toContain('const line30 = 30;');
    frames.length = 0;
    for (const [position, mode] of ['mixed', 'staged', 'mixed', 'unstaged'].entries()) {
      unstaged = mode === 'staged' ? null : mode === 'mixed' ? diffAt(24) : diffAt(8, 24);
      staged = mode === 'unstaged' ? null : mode === 'mixed' ? diffAt(8) : diffAt(8, 24);
      indexText = mode === 'unstaged' ? headText : mode === 'mixed' ? partialText : workText;
      deferText = true;
      view.rerender(<WholeDiff refreshKey={String(position + 1)} />);
      await act(async () => {});
      expect(frames.every((frame) => frame === wholeFrame)).toBe(true);
      await act(async () => {
        finishText();
      });
      expect(frames.every((frame) => frame === wholeFrame)).toBe(true);
      expect(classify.mock.calls.length).toBe(calls);
      frames.length = 0;
    }
  } finally {
    cleanup();
    load.mockRestore();
    text.mockRestore();
    listen.mockRestore();
    classify.mockRestore();
    if (desktop) Object.defineProperty(window, '__TAURI_INTERNALS__', desktop);
    else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
  }
});

it('does not paint a refreshed Whole file with the previous index text while staging an insertion', async () => {
  const head = Array.from({ length: 30 }, (_, i) => `line${i + 1}`);
  const work = [...head.slice(0, 7), 'inserted', ...head.slice(7)];
  const insertion = diffAt(8);
  insertion.additions = 1;
  insertion.deletions = 0;
  insertion.hunks = [
    {
      header: '@@ -7,2 +7,3 @@',
      oldStart: 7,
      oldLines: 2,
      newStart: 7,
      newLines: 3,
      lines: [
        { kind: 'context', oldLineNo: 7, newLineNo: 7, content: 'line7' },
        { kind: 'addition', oldLineNo: null, newLineNo: 8, content: 'inserted' },
        { kind: 'context', oldLineNo: 8, newLineNo: 9, content: 'line8' },
      ],
    },
  ];
  let included = false;
  let finishText!: () => void;
  const load = spyOn(ipc, 'diffFile').mockImplementation(async (_repo, _file, staged) =>
    staged === included ? structuredClone(insertion) : null,
  );
  const text = spyOn(ipc, 'diffFileText').mockImplementation((_repo, _file, _rev, staged) => {
    if (included && staged)
      return new Promise((resolve) => {
        finishText = () => resolve(work.join('\n'));
      });
    return Promise.resolve((staged ? head : work).join('\n'));
  });
  const frames: string[] = [];
  function WholeDiff({ refreshKey }: { refreshKey: string }) {
    const doc = useDiffDocument({
      repoPath: '/repo',
      target: { path: insertion.path },
      wholeFile: true,
      refreshKey,
    });
    const paint = assembleWorkingCopyPaint({ ...doc, wholeFile: true });
    if (paint)
      frames.push(
        JSON.stringify(
          paint.diff.hunks.map((hunk) => hunk.lines.map((line) => [line.kind, line.content])),
        ),
      );
    return null;
  }
  try {
    const view = render(<WholeDiff refreshKey="before" />);
    await act(async () => {});
    const wholeFrame = frames.at(-1)!;
    expect(wholeFrame).toContain('line30');
    frames.length = 0;
    included = true;
    view.rerender(<WholeDiff refreshKey="after" />);
    await act(async () => {});
    expect(frames.every((frame) => frame === wholeFrame)).toBe(true);
    await act(async () => {
      finishText();
    });
    expect(frames.every((frame) => frame === wholeFrame)).toBe(true);
  } finally {
    cleanup();
    load.mockRestore();
    text.mockRestore();
  }
});
