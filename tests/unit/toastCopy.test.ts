import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toastCopyText } from '../../apps/desktop/src/shared/toastCopy';

describe('toastCopyText', () => {
  it('joins string title and description', () => {
    expect(toastCopyText('Update check failed', 'no release JSON')).toBe(
      'Update check failed\nno release JSON',
    );
  });

  it('skips empty and non-text nodes', () => {
    expect(toastCopyText('only title')).toBe('only title');
    expect(toastCopyText('keep', { not: 'text' })).toBe('keep');
    expect(toastCopyText({ jsx: true }, 'desc')).toBe('desc');
  });
});

describe('toast copy action', () => {
  it('labels the copy control for assistive tech', () => {
    const src = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/shared/toastCopy.tsx'),
      'utf8',
    );
    expect(src).toContain('sr-only');
    expect(src).toContain('Copy');
    expect(src).toContain("size: 'icon-sm'");
    expect(src).toContain('justify-center');
  });
});
