import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { overlayTint } from '@bayon/design-system';

const src = (rel: string) => readFileSync(join(import.meta.dir, rel), 'utf8');

describe('overlayTint', () => {
  it('fills a positioned box with a token overlay, not a clipping inset wash', () => {
    expect(overlayTint(false)).toBe('');
    const on = overlayTint(true);
    expect(on).toContain('before:absolute');
    expect(on).toContain('before:inset-0');
    expect(on).toContain('before:bg-list-selected');
    expect(on).toContain('before:border-primary');
    expect(on).not.toContain('relative');
    expect(on).not.toContain('9999px');
  });

  it('tints changed-line gutters on hunk hover and leaves the hunk header alone', () => {
    const virtual = src('../../apps/desktop/src/features/diff/VirtualDiff.tsx');
    const viewer = src('../../apps/desktop/src/features/diff/DiffViewer.tsx');
    // Hunk hover or a staged hunk lifts the gutter plate to the hover tint via gutterBg,
    // not a border or a row wash.
    expect(virtual).toContain('hunkStage?.isStaged(hunkIndex)');
    expect(viewer).toContain('!!hovered || staged');
    expect(virtual).not.toContain('gutterHoverEdges');
    expect(viewer).not.toContain('gutterHoverEdges');
    expect(virtual).not.toContain('overlayTint(row.hunkIndex === props.hoverHunk)');
    expect(virtual).not.toContain('overlayTint(row.hunkIndex === hoverHunk)');
    expect(viewer).not.toContain('overlayTint(!!hovered)');
  });
});
