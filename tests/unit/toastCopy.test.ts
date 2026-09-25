import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toastCopyText } from '../../apps/desktop/src/shared/toastCopy';
import { graphActionAnnounces } from '../../apps/desktop/src/shared/toastOutcome';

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

describe('graphActionAnnounces', () => {
  it('stays quiet for cancel and a skipped network op', () => {
    expect(graphActionAnnounces(false)).toBe(false);
    expect(graphActionAnnounces(undefined)).toBe(false);
  });

  it('announces a finished outcome, including conflicts', () => {
    expect(graphActionAnnounces({ status: 'ok' })).toBe(true);
    expect(graphActionAnnounces({ status: 'conflicts', message: 'Resolve conflicts' })).toBe(true);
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
