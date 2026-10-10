import { expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { demoFileDiff } from '@/core/demo';
import { diffGutterDigits } from '@/features/diff/render/diffRow';

it('reserves both old and new line numbers before rendering a digit boundary', () => {
  const boundary = demoFileDiff.hunks.find((hunk) => hunk.oldStart === 9998)!;
  expect(boundary.lines.some((line) => line.oldLineNo === 9999)).toBe(true);
  expect(boundary.lines.some((line) => line.newLineNo === 10000)).toBe(true);
  expect(diffGutterDigits(demoFileDiff)).toBe(5);
  const deletedSide = {
    ...demoFileDiff,
    hunks: [{ ...boundary, newStart: 1, newLines: 1, lines: [] }],
  };
  expect(diffGutterDigits(deletedSide)).toBe(5);
});

it('includes loaded full-file length when a filtered diff has smaller coordinates', () => {
  const filtered = { ...demoFileDiff, hunks: [demoFileDiff.hunks[0]!] };
  expect(diffGutterDigits(filtered, 10042)).toBe(5);
  expect(diffGutterDigits(null)).toBe(2);
  expect(diffGutterDigits(null, 9999)).toBe(4);
  expect(diffGutterDigits(null, 10000)).toBe(5);
});

it('sizes both layouts from one gutter token and retains width within a reading session', () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  const virtual = read('apps/desktop/src/features/diff/render/VirtualDiff.tsx');
  expect(virtual).not.toContain('w-[82px]');
  expect(virtual).not.toContain('w-10');
  expect(virtual).toContain('w-[var(--diff-inline-gutter-width)]');
  expect(virtual).toContain('w-[var(--diff-gutter-width)]');
  expect(read('apps/desktop/src/features/diff/DiffViewer.tsx')).toContain(
    'Math.max(reservedGutter.current.digits, digitCount)',
  );
});
