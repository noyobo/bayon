import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { useDiffDocument } from '../../apps/desktop/src/features/diff/document/diffDocument';
import { assembleCommitPaint } from '../../apps/desktop/src/features/diff/document/diffPaint';
import { MAX_EXPAND_BYTES } from '../../apps/desktop/src/features/diff/model/textDiffExpansion';

let textCalls = 0;
let diffCalls = 0;
let releaseText: (value: string | null) => void = () => {};
let textResult: Promise<string | null> = Promise.resolve(null);
let restoreSpies: Array<{ mockRestore: () => void }> = [];

beforeEach(() => {
  textCalls = 0;
  diffCalls = 0;
  textResult = Promise.resolve(null);
  restoreSpies = [
    spyOn(ipc, 'diffFileText').mockImplementation(() => {
      textCalls += 1;
      return textResult;
    }),
    spyOn(ipc, 'commitFileDiff').mockImplementation(() => {
      diffCalls += 1;
      return Promise.resolve(null);
    }),
    spyOn(ipc, 'diffFile').mockImplementation(() => {
      diffCalls += 1;
      return Promise.resolve(null);
    }),
    spyOn(ipc, 'rangeDiff').mockImplementation(() => {
      diffCalls += 1;
      return Promise.resolve([]);
    }),
  ];
});

afterEach(() => {
  cleanup();
  for (const spy of restoreSpies) spy.mockRestore();
  restoreSpies = [];
});

function line(n: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo: n, newLineNo: n, content };
}

function sample(): FileDiff {
  const hunk: DiffHunk = {
    header: '@@ -8,1 +8,1 @@',
    oldStart: 8,
    oldLines: 1,
    newStart: 8,
    newLines: 1,
    lines: [line(8, 'keep')],
  };
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    additions: 0,
    deletions: 0,
    isBinary: false,
    isImage: false,
    oldBytes: null,
    newBytes: null,
    hunks: [hunk],
  };
}

const fileText = ['1', '2', '3', '4', '5', '6', '7', 'keep', '9', '10', '11', '12'].join('\n');

function mount(source: FileDiff, oid = 'abc', wholeFile = false) {
  return renderHook(
    (props: { source: FileDiff; oid: string; wholeFile: boolean }) =>
      useDiffDocument({
        repoPath: '/repo',
        target: { path: props.source.path, oid: props.oid, oldPath: props.source.oldPath },
        wholeFile: props.wholeFile,
        text: 'lazy',
        source: props.source,
      }),
    { initialProps: { source, oid, wholeFile } },
  );
}

describe('Diff document lazy text', () => {
  it('reuses prepared whole-file text and expansion on unrelated renders', async () => {
    textResult = Promise.resolve(fileText);
    const diff = sample();
    const { result, rerender } = mount(diff, 'abc', true);
    await act(async () => {});
    const lines = result.current.lines;
    const shown = result.current.shown;
    expect(lines).not.toBeNull();
    rerender({ source: diff, oid: 'abc', wholeFile: true });
    expect(result.current.lines).toBe(lines);
    expect(result.current.shown).toBe(shown);
  });

  it('reuses gap geometry without reusing an obsolete expansion callback', () => {
    const diff = sample();
    const firstExpand = () => {};
    const nextExpand = () => {};
    const first = assembleCommitPaint(diff, 12, true, false, firstExpand);
    const next = assembleCommitPaint(diff, 12, true, false, nextExpand);
    expect(next?.expand?.gaps).toBe(first?.expand?.gaps);
    expect(next?.expand?.onExpand).toBe(nextExpand);
    const changedText = assembleCommitPaint(diff, 20, true, false, nextExpand);
    expect(changedText?.expand?.gaps).not.toBe(next?.expand?.gaps);
  });

  it('does not read file text before Expand, and shows gaps without an end bar', async () => {
    textResult = Promise.resolve(fileText);
    const diff = sample();
    const { result } = mount(diff);
    await act(async () => {});
    expect(textCalls).toBe(0);
    expect(diffCalls).toBe(0);
    expect(result.current.lineCount).toBeNull();
    expect(result.current.expandable).toBe(true);
    const paint = assembleCommitPaint(
      result.current.shown,
      result.current.lineCount,
      result.current.expandable,
      false,
      result.current.expand,
    );
    const gaps = paint?.expand?.gaps ?? [];
    expect(gaps.some((gap) => gap.buttons.includes('up'))).toBe(true);
    expect(gaps.some((gap) => gap.at === diff.hunks.length)).toBe(false);
  });

  it('expands on first Expand and keeps hunks while the same diff stays mounted', async () => {
    textResult = Promise.resolve(fileText);
    const diff = sample();
    const { result, rerender } = mount(diff);
    await act(async () => {
      result.current.expand(0, 'down');
    });
    expect(textCalls).toBe(1);
    expect(diffCalls).toBe(0);
    const grown = result.current.shown?.hunks[0]?.newLines ?? 0;
    expect(grown).toBeGreaterThan(1);
    rerender({ source: diff, oid: 'abc', wholeFile: false });
    expect(result.current.shown?.hunks[0]?.newLines).toBe(grown);
  });

  it('drops text that arrives for a different painted diff', async () => {
    const diff = sample();
    textResult = new Promise((resolve) => {
      releaseText = resolve;
    });
    const { result, rerender } = mount(diff);
    await act(async () => {
      result.current.expand(0, 'down');
    });
    rerender({ source: diff, oid: 'def', wholeFile: false });
    await act(async () => {
      releaseText(fileText);
    });
    expect(result.current.lineCount).toBeNull();
    expect(result.current.shown?.hunks[0]?.newLines).toBe(1);
  });

  it('stops offering Expand once the file text is over the size cap', async () => {
    textResult = Promise.resolve('x'.repeat(MAX_EXPAND_BYTES + 1));
    const diff = sample();
    const { result } = mount(diff);
    await act(async () => {
      result.current.expand(0, 'down');
    });
    expect(result.current.expandable).toBe(false);
    expect(result.current.shown?.hunks[0]?.newLines).toBe(1);
  });

  it('reads file text when whole file is on, without fetching the diff again', async () => {
    textResult = Promise.resolve(fileText);
    const diff = sample();
    const { result } = mount(diff, 'abc', true);
    await act(async () => {});
    expect(textCalls).toBe(1);
    expect(diffCalls).toBe(0);
    expect(result.current.lineCount).toBe(12);
    expect(result.current.shown?.hunks[0]?.newLines ?? 0).toBeGreaterThan(1);
    const paint = assembleCommitPaint(
      result.current.shown,
      result.current.lineCount,
      result.current.expandable,
      true,
      result.current.expand,
    );
    expect(paint?.expand?.gaps).toEqual([]);
    expect(paint?.diff.hunks.length).toBeGreaterThan(0);
  });

  it('keeps the lazy document mounted while a stacked section is collapsed', () => {
    const panel = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/diff/MultiDiffFile.tsx'),
      'utf8',
    );
    const hookAt = panel.indexOf('useDiffDocument');
    const closedAt = panel.indexOf('!closed &&');
    expect(hookAt).toBeGreaterThan(-1);
    expect(hookAt).toBeLessThan(closedAt);
    expect(panel).toContain("text: 'lazy'");
    const stack = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/diff/MultiDiffPanel.tsx'),
      'utf8',
    );
    expect(stack).toContain('wholeFile={fullFileDiff && !collapsed.has(key)}');
    expect(panel).not.toContain('useLazyExpand');
    expect(panel).not.toContain('commitFileDiff');
  });
});
