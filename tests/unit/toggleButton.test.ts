import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('ToggleButton', () => {
  it('lives in design-system and drives ghost icon toggles', () => {
    const button = readFileSync(
      join(root, 'packages/design-system/src/components/Button.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/InspectorFileListTools.tsx'),
      'utf8',
    );
    const diff = readFileSync(join(root, 'apps/desktop/src/features/diff/DiffPanel.tsx'), 'utf8');
    const diffOptions = readFileSync(
      join(root, 'apps/desktop/src/features/diff/DiffOptionsToolbar.tsx'),
      'utf8',
    );
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );

    expect(button).toContain('export const ToggleButton');
    expect(button).toContain(
      "iconToggleOnClass =\n  'bg-button-toggle-checked text-button-toggle hover:text-button-toggle'",
    );
    expect(button).toContain('compactActionClass');
    expect(button).toContain('compactDangerActionClass');
    expect(button).toContain('hover:bg-button-compact');
    expect(button).toContain('hover:bg-button-compact-danger');
    expect(button).toContain('aria-pressed={pressed}');
    expect(inspector).toContain('ToggleButton');
    expect(inspector).toContain('pressed={fileFilterOpen}');
    expect(diff).toContain('ToggleButton');
    // The whole-file toggle stays in DiffPanel; wrap/word moved to the shared strip.
    expect(diff).toContain('pressed={fullFileDiff}');
    expect(diffOptions).toContain('pressed={wrapLines}');
    expect(graph).toContain('ToggleButton');
    expect(graph).toContain('pressed={reorderMode}');
    expect(graph).toContain('aria-label="Graph actions"');
    expect(graph).toContain('All branches');
    expect(graph).toContain('Scroll to HEAD');
    expect(graph).not.toContain('Scroll to selection');
    expect(graph).toContain('onClick={refreshGraph}');
    expect(graph).toContain('>{modKey()}</Kbd>');
  });
});
