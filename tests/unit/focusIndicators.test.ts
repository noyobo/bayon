import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sliceBetween } from '../sourceOrder';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('focus indicators inside clipped controls', () => {
  it('gives raw controls an inset fallback instead of browser outlines', () => {
    const globals = read('apps/desktop/src/app/globals.css');

    expect(globals).toContain('button:not(:disabled)');
    expect(globals).toContain('[role="button"]:not(:disabled)');
    expect(globals).toContain('cursor: pointer');
    expect(globals).toContain(':where(button, [role="button"][tabindex="0"]):focus-visible');
    expect(globals).toContain('box-shadow: inset 0 0 0 2px hsl(var(--primary) / 0.6)');
    expect(globals).toContain('button[data-group-header]:focus-visible');
    expect(globals).toContain('box-shadow: none');
    // Links are their own rule: an inset frame would cover inline link glyphs.
    expect(globals).toContain(':where(a[href]):focus-visible');
  });

  it('keeps shared non-editable controls inside their own bounds', () => {
    const sources = [
      read('packages/design-system/src/components/Button.tsx'),
      read('packages/design-system/src/components/Dialog.tsx'),
      read('packages/design-system/src/components/Tabs.tsx'),
      read('packages/design-system/src/components/misc.tsx'),
    ];

    for (const source of sources) expect(source).toContain('ring-inset');
  });

  it('highlights Graph Find segments without a clipped native outline', () => {
    const source = read('apps/desktop/src/features/graph/GraphFindBar.tsx');

    expect(source).toContain('aria-label="Find mode"');
    expect(source).toContain('focus-visible:bg-plate');
    expect(source).toContain('focus-visible:outline-none');
    expect(source).toContain('focus-visible:ring-inset');
  });

  it('covers custom text and compound focus owners', () => {
    const palette = read('apps/desktop/src/components/PaletteShell.tsx');
    const diffSearch = read('apps/desktop/src/features/diff/diffSearch.tsx');
    const editor = read('apps/desktop/src/features/editor/EditorPanel.tsx');
    const conflict = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');
    const remotes = read('apps/desktop/src/features/repository/RepoDialogs.tsx');
    const terminal = read('apps/desktop/src/features/terminal/TerminalPanel.tsx');
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    const globals = read('apps/desktop/src/app/globals.css');

    for (const source of [palette, editor, conflict, details]) {
      expect(source).toContain('focus-visible:ring-inset');
    }
    expect(diffSearch).toContain('focus-within:ring-field-focus');
    expect(remotes).toContain('focus-within:ring-field-focus');
    expect(terminal).not.toContain('focus-within:ring-inset');
    // The inset lives on the host element, not in .terminal-host, whatever else it sizes with.
    const host = sliceBetween(terminal, 'className="terminal-host', '"');
    expect(host).toContain('p-1.5');
    expect(host).toContain('outline-none');
    expect(globals.match(/\.terminal-host \{([^}]*)\}/)?.[1]).not.toContain('padding');
  });

  it('draws focus rings from one fixed overlay', () => {
    const ring = read('apps/desktop/src/components/FocusRingOverlay.tsx');
    const app = read('apps/desktop/src/app/App.tsx');
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');

    expect(ring).toContain('fixed z-[9999]');
    expect(ring).toContain('data-focus-ring');
    expect(ring).toContain('getBoundingClientRect');
    expect(ring).toContain('ResizeObserver');
    expect(ring).toContain('[data-separator="active"]');
    expect(app).toContain('<FocusRingOverlay />');
    for (const source of [graph, working, details]) {
      expect(source).toContain('data-focus-ring');
      expect(source).not.toContain('peer-focus-visible');
    }
  });
});
