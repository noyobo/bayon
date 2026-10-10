import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RefInfo } from '@bayon/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoHistory, resetDemoHistory } from '../../apps/desktop/src/core/demo';
import { chipLabel, groupRefs, RefChips } from '../../apps/desktop/src/features/graph/GraphRow';

const local = (name: string): RefInfo => ({
  kind: 'localBranch',
  name: `refs/heads/${name}`,
  shorthand: name,
});

const remote = (shorthand: string): RefInfo => ({
  kind: 'remoteBranch',
  name: `refs/remotes/${shorthand}`,
  shorthand,
});

describe('ref chips', () => {
  it('keeps the demo feature tip stacked with its remote ref in the card', () => {
    resetDemoHistory();
    const { commits } = demoHistory({ skip: 0, limit: 8, refs: [] });
    const groups = groupRefs(commits[7].refs);
    expect(groups.map((group) => group.primary.shorthand)).toEqual([
      'feature/diff-viewer',
      'origin/experiment',
    ]);
  });

  it('shows every ref as a wrapping chip in the card without another tooltip', () => {
    const refs = [
      local('feature/a-very-long-branch-name'),
      remote('upstream/feature/another-long-branch-name'),
    ];
    const props = {
      refs,
      isHead: false,
      color: 1,
      onCompareRef: () => {},
      onRefMenu: () => {},
    };
    const rowHtml = renderToStaticMarkup(createElement(RefChips, props));
    expect(rowHtml.match(/data-ref-stack/g)).toHaveLength(1);
    expect(rowHtml).not.toContain('+1');
    const html = renderToStaticMarkup(createElement(RefChips, { ...props, compact: false }));
    expect(html).toContain('feature/a-very-long-branch-name');
    expect(html).toContain('feature/another-long-branch-name');
    expect(html).toContain('flex-wrap');
    expect(html).toContain('color:hsl(var(--graph-13-foreground))');
    expect(html).toContain('color:hsl(var(--graph-13))');
    expect(html).not.toContain('+1');
    expect(html).not.toContain('data-ref-stack');
    expect(html).not.toContain(' title=');
    expect(html).not.toContain('truncate');
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(row).toContain('compact={false}');
    expect(row).not.toContain('RefOverflowLabel');
    expect(row).not.toContain("title={hidden.map((g) => chipLabel(g)).join(', ')}");
  });

  it('merges local+remote onto one bare label, and remote-only drops the remote prefix', () => {
    const merged = groupRefs([local('next'), remote('origin/next')]);
    expect(merged).toHaveLength(1);
    expect(chipLabel(merged[0]!)).toBe('next');
    expect(merged[0]!.local && merged[0]!.remote).toBe(true);

    const onlyRemote = groupRefs([remote('origin/beta')]);
    expect(onlyRemote).toHaveLength(1);
    expect(chipLabel(onlyRemote[0]!)).toBe('beta');
    expect(onlyRemote[0]!.remote).toBe(true);

    const nested = groupRefs([remote('origin/feature/lanes')]);
    expect(chipLabel(nested[0]!)).toBe('feature/lanes');
  });

  it('caps the stack at two rear plates and keeps a paired local/remote ref as one chip', () => {
    const render = (refs: RefInfo[]) =>
      renderToStaticMarkup(
        createElement(RefChips, {
          refs,
          isHead: false,
          color: 0,
          onCompareRef: () => {},
          onRefMenu: () => {},
        }),
      );
    const many = render(Array.from({ length: 8 }, (_, i) => local(`branch-${i}`)));
    expect(many.match(/data-ref-stack/g)).toHaveLength(2);
    expect(many).not.toContain('+7');
    const paired = render([local('main'), remote('origin/main')]);
    expect(paired).not.toContain('data-ref-stack');
  });

  it('renders RefChips at the row end with Cursor-style lane colors and compare click', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(row).toContain('function RefChips(');
    expect(row).toContain('<RefChips');
    expect(row).toContain("background: 'hsl(var(--surface))'");
    expect(row).toContain('borderColor: laneColor(color)');
    expect(row).toContain('background: laneColor(color)');
    expect(row).toContain('color: `hsl(var(--graph-${laneColorIndex(color)}-foreground))`');
    expect(row).toContain('color: laneColor(color)');
    expect(row).toContain("compact ? 'truncate' : '[overflow-wrap:anywhere]'");
    expect(row).toContain('onCompareRef');
    expect(row).toContain('CircleDot');
    expect(row).toContain('tone="primary"'); // tags follow the accent
    expect(row).toContain('emphasizeLane');
    expect(row).toContain('data-lane-color');
    expect(row).toContain('onMouseEnter');
    expect(row).not.toContain('branchChipColor');
    expect(row).not.toContain('onDoubleClick');
    expect(row).not.toContain('REF_COL_WIDTH');
    expect(row).not.toContain('hasRefs');
  });

  it('wires chip hover to thicken the matching lane via data-emphasize', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const graph = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const css = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/app/globals.css'),
      'utf8',
    );
    expect(graph).toContain('data-graph-lanes');
    expect(row).toContain("closest('[data-graph-lanes]')");
    expect(row).toContain("setAttribute('data-emphasize'");
    expect(css).toContain('[data-graph-lanes][data-emphasize="0"]');
    expect(css).toContain('stroke-width: 2.75');
  });
});
