import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('ADR 0010 — identifier faces (#76)', () => {
  it('bakes JetBrains into shared path and ref primitives', () => {
    const pathLabel = read('apps/desktop/src/components/FilePathLabel.tsx');
    expect(pathLabel).toContain('font-mono');
    expect(pathLabel).toContain('basename(path)');

    const row = read('apps/desktop/src/components/FileListRow.tsx');
    expect(row).toContain('FilePathLabel');

    const graph = read('apps/desktop/src/features/graph/GraphRow.tsx');
    // chipLabel picks the shorthand for remote-only chips; the span renders its result.
    expect(graph).toContain("cn('font-mono', compact ? 'truncate' : '[overflow-wrap:anywhere]')");
    expect(graph).toContain('truncate font-mono">{top.shorthand}');

    const inspector = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    expect(inspector).toContain('truncate font-mono">{ref.shorthand}');
  });

  it('keeps RelativeTime on Inter with tabular-nums, not JetBrains', () => {
    const src = read('apps/desktop/src/components/RelativeTime.tsx');
    expect(src).toContain('tabular-nums');
    expect(src).not.toContain('JetBrains');
    expect(src).not.toContain('fontFamily');
  });

  it('keeps Inter ss02 on the document face', () => {
    const globals = read('apps/desktop/src/app/globals.css');
    expect(globals).toContain('"ss02" 1');
  });
});
