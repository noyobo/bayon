import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sliceBetween } from '../sourceOrder';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('focus indicators inside clipped controls', () => {
  it('gives raw controls an inset fallback instead of browser outlines', () => {
    const globals = read('apps/desktop/src/app/globals.css');

    expect(globals).toContain('button:not(:disabled)');
    expect(globals).toContain('[role="button"]:not(:disabled)');
    expect(globals).toContain('cursor: pointer');
    const base = globals.slice(
      globals.indexOf('@layer base'),
      globals.indexOf('@layer base') + 500,
    );
    expect(base).toContain(':where(button, [role="button"][tabindex="0"]):focus-visible');
    expect(base).toContain('box-shadow: inset 0 0 0 2px hsl(var(--primary) / 0.6)');
    expect(globals).not.toContain('button[data-group-header]:focus-visible');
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
    const diffSearch = read('apps/desktop/src/features/diff/interaction/diffSearch.tsx');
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

  it('does not paint an island-sized focus overlay', () => {
    const app = read('apps/desktop/src/app/App.tsx');
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    const tabs = read('apps/desktop/src/features/ui/PreviewSurfaceTabs.tsx');

    expect(app).not.toContain('FocusRingOverlay');
    for (const source of [graph, working, details]) {
      expect(source).not.toContain('data-focus-ring');
      expect(source).not.toContain('peer-focus-visible');
    }
    expect(details).toContain('focus-visible:ring-inset');
    expect(details).toContain('useFocusOutline(filesRef');
    const groups = read('apps/desktop/src/components/FileStatusGroups.tsx');
    const tree = read('apps/desktop/src/components/FileTree.tsx');
    const globals = read('apps/desktop/src/app/globals.css');
    expect(working).toContain('useFocusOutline(listTabRef');
    expect(working).toContain('data-list-frame');
    expect(working).toContain('data-list-shell');
    expect(globals).toContain('[data-list-frame]:has([data-list-shell]:focus-visible)');
    expect(globals).toContain('border-radius: var(--list-radius)');
    expect(globals).toContain('[data-list-shell]:focus-visible > [data-list-frame]');
    expect(graph).toContain('data-list-frame');
    expect(graph).toContain('data-list-shell');
    expect(graph).toContain('px-2');
    expect(graph).not.toContain('p-[length:var(--focus-ring-width)]');
    expect(read('apps/desktop/src/features/graph/GraphRow.tsx')).toContain('rounded-list');
    expect(groups).toContain('data-group-status={group.status}');
    expect(groups).toContain('!active && selectedPath &&');
    expect(groups).toContain('focus-visible:ring-inset');
    expect(tree).toContain('data-folder-path={child.path}');
    expect(tree).not.toContain('focus-visible:ring-0');
    expect(tree).toContain('focus-visible:ring-inset');
    expect(tabs).toContain('rounded-t-island opacity-0 ring-2 ring-inset ring-focus-ring');
    expect(tabs).toContain("first && 'rounded-tl-none'");
  });

  it('paints a neutral ring outside accent and danger fills', () => {
    const line = read('packages/design-system/src/tokens/line.css');
    const button = read('packages/design-system/src/components/Button.tsx');
    const checkbox = read('packages/design-system/src/tokens/checkbox.css');
    const misc = read('packages/design-system/src/components/misc.tsx');

    expect(line).toContain('--ring: hsl(0 0% 78%)');
    expect(line).toContain('--ring: hsl(0 0% 28%)');
    expect(line).not.toContain('focus-ring-on-accent');
    expect(button).toContain('[--control-focus-ring:var(--ring)]');
    expect(button).toContain('focus-visible:ring-inset');
    expect(checkbox).toContain('box-shadow: 0 0 0 var(--focus-ring-width) var(--ring)');
    expect(checkbox).not.toContain('box-shadow: inset');
    expect(misc).toContain('data-[state=checked]:[--control-focus-ring:var(--ring)]');
  });

  it('rejects a tab stop that paints nothing', () => {
    const repo = join(import.meta.dir, '../..');
    expect(read('apps/desktop/src/components/ResizeSeparator.tsx')).toContain(
      'focus-visible:ring-focus-ring',
    );
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules') continue;
          walk(full);
          continue;
        }
        if (!entry.name.endsWith('.tsx')) continue;
        const src = readFileSync(full, 'utf8');
        let at = 0;
        while ((at = src.indexOf('tabIndex={0}', at)) !== -1) {
          const slice = src.slice(Math.max(0, at - 400), at + 700);
          // Terminal draws a caret. That is the indicator.
          if (slice.includes('aria-label="Terminal session"')) {
            at += 1;
            continue;
          }
          // Graph and Changes paint the inset frame on the list shell, not the tab stop.
          if (slice.includes('data-list-shell')) {
            at += 1;
            continue;
          }
          const hides = slice.includes('outline-none') || slice.includes('focus-visible:ring-0');
          const paints = /focus-visible:(?:ring-(?!0\b)|ring-\[|bg-|border-)/.test(slice);
          if (hides && !paints) {
            const line = src.slice(0, at).split('\n').length;
            hits.push(`${full.slice(repo.length + 1)}:${line}`);
          }
          at += 1;
        }
      }
    };
    for (const root of ['apps/desktop/src', 'packages/design-system/src']) walk(join(repo, root));
    expect(hits).toEqual([]);
  });
});
