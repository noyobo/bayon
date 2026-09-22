import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILE_STATUS_META } from '../../apps/desktop/src/components/fileStatus';

const root = join(import.meta.dir, '../../apps/desktop/src');

describe('file status single source', () => {
  it('fixes the status colors that used to disagree per view', () => {
    // The bug this collapses: modified/renamed carried different colors in each
    // list. One source, and status color is a fixed token (never the accent).
    expect(FILE_STATUS_META.modified.tone).toBe('text-warning');
    expect(FILE_STATUS_META.renamed.tone).toBe('text-info');
    for (const meta of Object.values(FILE_STATUS_META)) {
      expect(meta.tone).not.toBe('text-primary');
    }
  });

  it('is consumed everywhere instead of a per-file statusMeta copy', () => {
    for (const file of [
      'components/StatusBadge.tsx',
      'features/diff/RangeDiffPanel.tsx',
      'features/inspector/CommitDetails.tsx',
    ]) {
      const src = readFileSync(join(root, file), 'utf8');
      expect(src).toContain('/fileStatus');
      // No private status→color map left behind to drift out of sync.
      expect(src).not.toContain("mark: 'M', className:");
    }
  });
});
