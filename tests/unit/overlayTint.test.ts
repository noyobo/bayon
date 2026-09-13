import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { overlayTint } from '@angkorgit/design-system';

const src = (rel: string) => readFileSync(join(import.meta.dir, rel), 'utf8');

describe('overlayTint', () => {
  it('fills a positioned box with a token overlay, not a clipping inset wash', () => {
    expect(overlayTint(false)).toBe('');
    const on = overlayTint(true);
    expect(on).toContain('before:absolute');
    expect(on).toContain('before:inset-0');
    expect(on).toContain('before:bg-primary/10');
    expect(on).toContain('before:border-primary');
    expect(on).not.toContain('relative');
    expect(on).not.toContain('9999px');
  });

  it('is what Stage-hunk hover uses on the diff', () => {
    expect(src('../../apps/desktop/src/features/diff/DiffViewer.tsx')).toContain('overlayTint');
    expect(src('../../apps/desktop/src/features/diff/VirtualDiff.tsx')).toContain('overlayTint');
    expect(src('../../apps/desktop/src/features/diff/diffShared.tsx')).not.toContain('hunkHoverBg');
  });
});
