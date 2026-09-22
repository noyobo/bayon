import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

/** Panel seams share the short centered grip (#84). */
describe('resize Separators (#84)', () => {
  it('paints a short centered pill on data-separator hover/active', () => {
    const globals = read('apps/desktop/src/app/globals.css');
    expect(globals).toContain('[data-separator="hover"]::before');
    expect(globals).toContain('[data-separator="focus"]::before');
    expect(globals).toContain('[data-separator="active"]::before');
    expect(globals).toContain('aria-orientation="horizontal"');
    expect(globals).toContain('aria-orientation="vertical"');
    expect(globals).toContain('transform: translate(-50%, -50%)');
    expect(globals).not.toContain('data-panel-resize-handle-id');
  });

  it('routes every panel Group through ResizeSeparator with the tip', () => {
    const shared = read('apps/desktop/src/components/ResizeSeparator.tsx');
    expect(shared).toContain('Drag to resize · double-click to reset');
    expect(shared).toContain('bg-transparent');
    expect(shared).toContain('outline-none');
    expect(shared).not.toContain('bg-border-subtle');

    const files = [
      'apps/desktop/src/features/ui/WorkspaceLayout.tsx',
      'apps/desktop/src/features/blame/BlamePanel.tsx',
      'apps/desktop/src/features/inspector/CommitDetails.tsx',
      'apps/desktop/src/features/conflicts/ConflictResolver.tsx',
    ];
    for (const file of files) {
      const src = read(file);
      expect(src).toContain('ResizeSeparator');
      // Only the panel-library Separator is banned here; the design-system
      // Separator (a visual divider) is fine, so match Separator inside the
      // react-resizable-panels import braces, not anywhere after them.
      expect(src).not.toMatch(
        /import\s*\{[^}]*\bSeparator\b[^}]*\}\s*from 'react-resizable-panels'/,
      );
      const tags = [...src.matchAll(/<ResizeSeparator\b[^>]*>/g)].map((m) => m[0]);
      expect(tags.length).toBeGreaterThan(0);
      for (const tag of tags) {
        // Workspace gutters use a wider invisible strip; nested panels keep w/h-px.
        expect(tag).toMatch(/\b[wh]-(?:px|1\.5)\b/);
      }
    }
  });

  it('gives the terminal seam a single spacing owner', () => {
    const workspace = read('apps/desktop/src/features/ui/WorkspaceLayout.tsx');
    expect(workspace).toContain("'relative isolate h-full min-h-0 w-full px-island pt-island'");
    expect(workspace).toContain("!terminalOpen && 'pb-island'");
    expect(workspace).toContain('<ResizeSeparator className="h-1.5" />');
    expect(workspace).not.toContain('w-full p-island');
  });
});
