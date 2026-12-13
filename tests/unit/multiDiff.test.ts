import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { graphScopeRefs, isSideLaneOid, layoutGraph } from '@bayon/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  demoBranches,
  demoCommitDiff,
  demoFileText,
  demoHistory,
  demoSideLaneMultiDiffOid,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';
import {
  stackedEndPad,
  stackedIndexAt,
  stackedOffset,
  stackedOffsetFromRoot,
} from '../../apps/desktop/src/features/diff/multiDiffScroll';
import {
  VirtualInlineDiffView,
  VirtualSplitDiffView,
} from '../../apps/desktop/src/features/diff/render/VirtualDiff';

const root = join(import.meta.dir, '../..');

describe('MultiDiff', () => {
  it('omits the change-bar column and its background in both multi-file modes', () => {
    const props = {
      rows: [],
      language: null,
      useWordDiff: false,
      scrollRef: { current: null! },
    };
    for (const View of [VirtualInlineDiffView, VirtualSplitDiffView]) {
      const single = renderToStaticMarkup(createElement(View, props));
      const multi = renderToStaticMarkup(createElement(View, { ...props, showChangeBar: false }));
      expect(single).toContain('bg-diff-change-bg');
      expect(multi).not.toContain('bg-diff-change-bg');
      expect(multi).not.toContain('bg-diff-change-bar');
      expect(multi).toContain('bg-diff-gutter-bg');
    }
    const panel = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffFile.tsx'),
      'utf8',
    );
    expect(panel).toContain("diffViewContext(repoPath, 'multi'");
  });

  it('places both split gutters on the left in multi view and keeps single-file gutters inside', () => {
    const props = {
      rows: [],
      language: null,
      useWordDiff: false,
      scrollRef: { current: null! },
    };
    const single = renderToStaticMarkup(createElement(VirtualSplitDiffView, props));
    const multi = renderToStaticMarkup(
      createElement(VirtualSplitDiffView, {
        ...props,
        showChangeBar: false,
        splitGutterPosition: 'left',
      }),
    );
    expect(single).toContain('flex-row-reverse');
    expect(multi).not.toContain('flex-row-reverse');
    const panel = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffFile.tsx'),
      'utf8',
    );
    expect(panel).toContain("diffViewContext(repoPath, 'multi'");
  });

  it('uses the all-files dock only when requested; single-file reading keeps Inspector → Diff', () => {
    const store = readFileSync(join(root, 'apps/desktop/src/features/graph/store.ts'), 'utf8');
    const follow = readFileSync(
      join(root, 'apps/desktop/src/features/graph/subjectFollow.ts'),
      'utf8',
    );
    const layout = readFileSync(
      join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    const panel = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffPanel.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/CommitPane.tsx'),
      'utf8',
    );

    expect(follow).toContain('syncMultiDiffForSelection');
    expect(follow).toContain("ui.commitDiffScope !== 'all'");
    expect(follow).toContain('openMultiDiff');
    expect(store).toContain('createSubjectFollowActions');
    expect(layout).toContain('MultiDiffPanel');
    // Both layouts drop Inspector while MultiDiff owns the File dock.
    expect(layout).toContain("previewSurface === 'history' && !multiDiff");
    expect(layout).toContain("if (multiDiff && (!fileView || fileView.kind === 'diff'))");
    const nav = readFileSync(
      join(root, 'apps/desktop/src/features/ui/workspaceNavigation.ts'),
      'utf8',
    );
    expect(nav).toContain("region === 'inspector' && multiDiffOpen");
    expect(inspector).not.toContain('Changes are in MultiDiff');
    expect(inspector).not.toContain('inMultiDiff');
    expect(panel).not.toContain('.diffCommit(path, oid,');
    expect(panel).toContain('useCommitReview(path, oid, ignoreWhitespace)');
    expect(panel).toContain('useMultiDiffWindow(');
    const file = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffFile.tsx'),
      'utf8',
    );
    const navigation = readFileSync(
      join(root, 'apps/desktop/src/features/diff/useMultiDiffNavigation.ts'),
      'utf8',
    );
    expect(panel).toContain('<MultiDiffFile');
    expect(panel).toContain('useMultiDiffNavigation(');
    expect(file).toContain('<DiffViewer');
    // Each file scopes selection locally and virtualizes against the shared vertical viewport.
    expect(file).toContain('scrollRef={scrollRef}');
    expect(file).toContain('viewportRef={viewportRef}');
    expect(panel).not.toContain('max-h-[min(70vh,28rem)]');
    // Ignore-whitespace reloads the commit stack (same rule as DiffPanel).
    expect(panel).toContain('String(ignoreWhitespace)');
    expect(panel).toContain('review.readFile(index)');
    // Expand rides the shared paint seam, and the file text waits for a click.
    expect(file).toContain('assembleCommitPaint');
    expect(file).toContain("text: 'lazy'");
    expect(file).toContain('expand={paint?.expand ?? null}');
    // File stepping is the shared Stepper now; it derives both button labels from the noun.
    expect(panel).toContain('<Stepper');
    expect(panel).toContain('noun="File"');
    expect(navigation).toContain("combo: '['");
    expect(navigation).toContain("combo: ']'");
    // The selected file header supplies quiet feedback without restarting a flash.
    expect(navigation).not.toContain('animate-locate');
    expect(navigation).not.toContain('void header.offsetWidth');
    // The view/word/wrap controls live in the shared DiffOptionsToolbar now, so
    // the single-file and multi-file toolbars cannot drift apart.
    expect(panel).toContain('<DiffOptionsToolbar');
    const optionsToolbar = readFileSync(
      join(root, 'apps/desktop/src/features/diff/DiffOptionsToolbar.tsx'),
      'utf8',
    );
    expect(optionsToolbar).toContain('DiffViewToggle');
    expect(optionsToolbar).toContain('aria-label="View options"');
    expect(optionsToolbar).toContain('Word diff');
    expect(optionsToolbar).toContain('Wrap long lines');
    expect(optionsToolbar).toContain('Hide unchanged regions');
    expect(panel).toContain('Collapse all');
    expect(panel).toContain('Expand all');
    expect(panel).toContain('gap-panel-gap overflow-y-auto bg-surface-raised p-panel');
    expect(navigation).toContain('stackedOffsetFromRoot');
    expect(navigation).toContain('stackedEndPad');
    expect(file).toContain('<FileViewHeader');
    expect(file).not.toContain('<FileTypeIcon');
    expect(file).not.toContain('<FilePathLabel');
  });

  it('RangeDiff reloads when ignore-whitespace flips (same rule as MultiDiff)', () => {
    const range = readFileSync(
      join(root, 'apps/desktop/src/features/diff/RangeDiffPanel.tsx'),
      'utf8',
    );
    expect(range).toContain('.rangeDiff(path, fromOid, toOid, undefined, ignoreWhitespace)');
    expect(range).toContain('JSON.stringify([path, fromOid, toOid, ignoreWhitespace, reloadKey])');
    expect(range).toContain('}, [path, fromOid, toOid, ignoreWhitespace, requestKey]);');
    // Single-file Diff on a range target also reloads with the toggle.
    const panel = readFileSync(join(root, 'apps/desktop/src/features/diff/DiffPanel.tsx'), 'utf8');
    expect(panel).toContain(
      '.rangeDiff(path, target.fromOid!, target.toOid!, undefined, ignoreWhitespace)',
    );
    expect(panel).toContain(
      '}, [path, target.oid, isRange, target.fromOid, target.toOid, ignoreWhitespace]);',
    );
  });

  it('does not dismiss MultiDiff; a side-lane commit owns that dock', () => {
    const page = readFileSync(
      join(root, 'apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    const panel = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffPanel.tsx'),
      'utf8',
    );
    const esc = page.indexOf("combo: 'escape'");
    const handler = page.slice(esc, page.indexOf(']);', esc));
    expect(handler).not.toContain('closeMultiDiff');
    expect(handler).toContain('else if (ui.multiDiff) return;');
    expect(handler.indexOf('closeFileHistory')).toBeGreaterThan(0);
    expect(handler.indexOf('closeBlame')).toBeGreaterThan(handler.indexOf('closeFileHistory'));
    expect(handler).not.toContain('closeCenterDiff');
    expect(panel).not.toContain('Close multi-diff');
    expect(panel).not.toContain('PaneCloseButton');
  });

  it('demo auto walk seeds a side-lane tip that opens MultiDiff', () => {
    resetDemoHistory();
    const refs = graphScopeRefs(
      { kind: 'auto' },
      { headBranch: 'main', isDetached: false },
      demoBranches,
    );
    const { commits } = demoHistory({ skip: 0, limit: 80, refs });
    const headOid = commits.find((c) => c.isHead)?.oid ?? null;
    const { rows } = layoutGraph(commits, headOid);

    const sideOid = demoSideLaneMultiDiffOid();
    expect(commits.some((c) => c.oid === sideOid)).toBe(true);
    expect(isSideLaneOid(sideOid, rows, headOid)).toBe(true);

    const headOnMain = commits[0]!;
    expect(headOnMain.isHead).toBe(true);
    expect(isSideLaneOid(headOnMain.oid, rows, headOid)).toBe(false);

    const stacked = demoCommitDiff(sideOid);
    const continuous = stacked.find((diff) => diff.path === 'src/shared/reviewRows.ts')!;
    expect(continuous.hunks[0].lines.length).toBeGreaterThan(100);
    expect(demoFileText(continuous.path)?.split('\n').length).toBeGreaterThan(100);
    expect(demoFileText(continuous.path)).toContain("reviewMode = 'continuous'");
    expect(demoFileText(continuous.path)).not.toContain("reviewMode = 'nested'");
    expect(continuous.hunks[0].lines.some((line) => line.content.includes('reviewMode'))).toBe(
      true,
    );
    expect(stacked.length).toBeGreaterThanOrEqual(5);
    expect(stacked.some((d) => d.path.includes('MultiDiffPanel') && d.status === 'new')).toBe(true);
    expect(stacked.some((d) => d.status === 'deleted' && d.additions === 0)).toBe(true);
    expect(stacked.some((d) => d.status === 'renamed' && d.oldPath)).toBe(true);
    expect(stacked.some((d) => d.status === 'modified' && d.additions > 0 && d.deletions > 0)).toBe(
      true,
    );
    expect(
      stacked.some((d) => d.status === 'modified' && d.additions > 0 && d.deletions === 0),
    ).toBe(true);
    expect(
      stacked.some((d) => d.status === 'modified' && d.deletions > 0 && d.additions === 0),
    ).toBe(true);
  });
});

describe('MultiDiff stack offset', () => {
  it('includes scrollport padding when locating file cards', () => {
    const root = document.createElement('div');
    root.style.paddingTop = '12px';
    root.style.rowGap = '6px';
    for (const [index, height] of [100, 40].entries()) {
      const card = document.createElement('section');
      card.dataset.multiIndex = String(index);
      Object.defineProperty(card, 'offsetHeight', { value: height });
      root.append(card);
    }
    document.body.append(root);
    try {
      expect(stackedOffsetFromRoot(root, 0)).toBe(12);
      expect(stackedOffsetFromRoot(root, 1)).toBe(118);
    } finally {
      root.remove();
    }
  });
  const gap = 6;

  it('adds each previous file height plus the stack gap', () => {
    const heights = [200, 32, 180];
    expect(stackedOffset(heights, 0, gap)).toBe(0);
    expect(stackedOffset(heights, 1, gap)).toBe(206);
    expect(stackedOffset(heights, 2, gap)).toBe(244);
  });

  it('picks the file at scrollTop after a collapsed row', () => {
    const heights = [200, 32, 180];
    expect(stackedIndexAt(heights, gap, 0)).toBe(0);
    expect(stackedIndexAt(heights, gap, 205)).toBe(0);
    expect(stackedIndexAt(heights, gap, 206)).toBe(1);
    expect(stackedIndexAt(heights, gap, 243)).toBe(1);
    expect(stackedIndexAt(heights, gap, 244)).toBe(2);
  });

  it('pads the last file so it can reach the top of the viewport', () => {
    expect(stackedEndPad(500, 32, 6)).toBe(462);
    expect(stackedEndPad(500, 520, 6)).toBe(0);
  });

  it('pins the last file when scrollTop is clamped at the end', () => {
    const heights = [200, 32, 40];
    expect(stackedIndexAt(heights, gap, 100, 100)).toBe(2);
    expect(stackedIndexAt(heights, gap, 50, 100)).toBe(0);
  });
});
