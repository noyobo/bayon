import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  findDirectionalCandidate,
  findIslandCandidate,
  findIslandEntryCandidate,
  findWrappedCandidate,
  islandDirectionSequence,
  type RectLike,
} from '../../apps/desktop/src/features/ui/islandNavigation';

const rect = (left: number, top: number, width = 10, height = 10): RectLike => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

describe('island spatial navigation', () => {
  it('chooses the nearest candidate in the requested direction', () => {
    const origin = rect(50, 50);
    const candidates = [
      { value: 'far-right', rect: rect(150, 50) },
      { value: 'near-right', rect: rect(80, 55) },
      { value: 'below', rect: rect(50, 80) },
    ];
    expect(findDirectionalCandidate(origin, candidates, 'right')).toBe('near-right');
    expect(findDirectionalCandidate(origin, candidates, 'down')).toBe('below');
    expect(findDirectionalCandidate(origin, candidates, 'left')).toBeNull();
  });

  it('prefers alignment when primary distances are close', () => {
    const origin = rect(50, 50);
    const candidates = [
      { value: 'diagonal', rect: rect(72, 130) },
      { value: 'aligned', rect: rect(82, 52) },
    ];
    expect(findDirectionalCandidate(origin, candidates, 'right')).toBe('aligned');
  });

  it('chooses Preview File view over the diagonally placed Toolbar when moving right', () => {
    const inspector = rect(20, 100, 380, 420);
    const candidates = [
      { value: 'toolbar', rect: rect(20, 20, 960, 48) },
      { value: 'file-view', rect: rect(406, 100, 574, 720) },
      { value: 'graph', rect: rect(20, 526, 380, 294) },
    ];
    expect(findDirectionalCandidate(inspector, candidates, 'right')).toBe('file-view');
  });

  it('enters File view through its declared first control', () => {
    const inspectorFileRow = rect(20, 180, 380, 28);
    const fileViewItems = [
      { value: 'nearby-control', rect: rect(410, 180, 28, 28) },
      { value: 'first-control', rect: rect(410, 100, 28, 28), entry: true },
    ];
    expect(findIslandEntryCandidate(inspectorFileRow, fileViewItems, 'right', false)).toBe(
      'first-control',
    );
  });

  it('wraps to the opposite edge and keeps the closest cross-axis position', () => {
    const origin = rect(100, 50);
    const candidates = [
      { value: 'left-aligned', rect: rect(0, 52) },
      { value: 'left-far', rect: rect(0, 150) },
      { value: 'middle', rect: rect(40, 50) },
    ];
    expect(findWrappedCandidate(origin, candidates, 'right')).toBe('left-aligned');
  });

  it('uses the requested direction, then its forward side direction', () => {
    expect(islandDirectionSequence('down')).toEqual(['down', 'right']);
    expect(islandDirectionSequence('right')).toEqual(['right', 'down']);
    expect(islandDirectionSequence('up')).toEqual(['up', 'left']);
    expect(islandDirectionSequence('left')).toEqual(['left', 'up']);
  });

  it('falls sideways and then wraps from the opposite edge', () => {
    const origin = rect(50, 50);
    expect(findIslandCandidate(origin, [{ value: 'right', rect: rect(100, 50) }], 'down')).toEqual({
      value: 'right',
      direction: 'right',
      wrapped: false,
    });
    expect(findIslandCandidate(origin, [{ value: 'top-left', rect: rect(0, 0) }], 'down')).toEqual({
      value: 'top-left',
      direction: 'down',
      wrapped: true,
    });
  });

  it('keeps interaction state in the DOM coordinator without restoring stale entry items', () => {
    const source = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/ui/islandNavigation.tsx'),
      'utf8',
    );
    expect(source).toContain("useRef<'navigation' | 'interaction'>('navigation')");
    expect(source).not.toContain('rememberedRef');
    expect(source).toContain('const result = findIslandCandidate(');
    expect(source).toContain('island.getBoundingClientRect()');
    expect(source).toContain('visitedIslandsRef');
    expect(source).toContain("window.addEventListener('keyup', onKeyUp)");
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain("event.key === 'Enter'");
    expect(source).toContain("setMode(isInteractionTarget(target) ? 'interaction' : 'navigation')");
    expect(source).toContain('overlayOwnsKeyboard()');
    expect(source).toContain('ISLAND_NAVIGATION_REQUEST');
    expect(source).toContain('request.detail.exitIsland');
    expect(source).toContain("element.getAttribute('aria-disabled')");
    expect(source).toContain("style.display === 'none'");
  });

  it('vertical lists emit handoff only at their cursor boundary', () => {
    const graph = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const details = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    const working = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    for (const source of [graph, details, working]) {
      expect(source).toContain('data-island-composite="vertical"');
      expect(source).toContain('requestIslandNavigation');
    }
    expect(graph).toContain('if (!moveSelection(');
    expect(details).toContain('next < 0 || next >= listedDiffs.length');
    expect(working).toContain('if (!moveFileSelection(1))');
    expect(working).toContain('if (!moveFileSelection(-1))');
  });

  it('wires Inspector Files right handoff to the declared Diff entry control', () => {
    const details = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    const diff = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    expect(details).toContain("e.key === 'ArrowRight' ? 'right' : 'left'");
    expect(details).toContain('exitIsland: true');
    expect(diff).toContain('data-island-entry');
    expect(diff.indexOf('data-island-entry')).toBeLessThan(diff.indexOf('aria-label="Inline diff"'));
  });

  it('enters Working Copy files from a header control and initializes the first visible file', () => {
    const headerControl = rect(290, 20, 28, 28);
    const changedFiles = rect(8, 60, 310, 220);
    expect(
      findDirectionalCandidate(
        headerControl,
        [{ value: 'changed-files', rect: changedFiles }],
        'down',
      ),
    ).toBe('changed-files');

    const coordinator = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/ui/islandNavigation.tsx'),
      'utf8',
    );
    const working = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    expect(coordinator).toContain("hasAttribute('data-island-auto-enter')");
    expect(working).toContain('data-island-auto-enter');
    expect(working).toContain('if (!currentIsVisible) moveFileSelection(1)');
  });
});

describe('island layout scenarios', () => {
  const toolbar = { value: 'toolbar', rect: rect(20, 20, 960, 48) };

  it('routes Standard Graph → Inspector → File view and down to Terminal', () => {
    const graph = { value: 'graph', rect: rect(20, 100, 280, 600) };
    const inspector = { value: 'inspector', rect: rect(306, 100, 240, 600) };
    const fileView = { value: 'file-view', rect: rect(552, 100, 428, 600) };
    const terminal = { value: 'terminal', rect: rect(20, 706, 960, 200) };
    const islands = [toolbar, graph, inspector, fileView, terminal];

    expect(findIslandCandidate(graph.rect, islands.filter((x) => x !== graph), 'right')?.value).toBe(
      'inspector',
    );
    expect(
      findIslandCandidate(inspector.rect, islands.filter((x) => x !== inspector), 'right')?.value,
    ).toBe('file-view');
    expect(
      findIslandCandidate(inspector.rect, islands.filter((x) => x !== inspector), 'down')?.value,
    ).toBe('terminal');
  });

  it('routes Preview Toolbar ↓ Inspector, Inspector ↓ Graph, and both left islands → File view', () => {
    const inspector = { value: 'inspector', rect: rect(20, 100, 380, 420) };
    const graph = { value: 'graph', rect: rect(20, 526, 380, 294) };
    const fileView = { value: 'file-view', rect: rect(406, 100, 574, 720) };
    const islands = [toolbar, inspector, graph, fileView];

    expect(
      findIslandCandidate(toolbar.rect, islands.filter((x) => x !== toolbar), 'down')?.value,
    ).toBe('inspector');
    expect(
      findIslandCandidate(inspector.rect, islands.filter((x) => x !== inspector), 'down')?.value,
    ).toBe('graph');
    expect(
      findIslandCandidate(inspector.rect, islands.filter((x) => x !== inspector), 'right')?.value,
    ).toBe('file-view');
    expect(findIslandCandidate(graph.rect, islands.filter((x) => x !== graph), 'right')?.value).toBe(
      'file-view',
    );
  });

  it('wraps Preview File view ↓ back to Toolbar when Terminal is absent', () => {
    const inspector = { value: 'inspector', rect: rect(20, 100, 380, 420) };
    const graph = { value: 'graph', rect: rect(20, 526, 380, 294) };
    const fileView = { value: 'file-view', rect: rect(406, 100, 574, 720) };
    const islands = [toolbar, inspector, graph, fileView];

    expect(
      findIslandCandidate(fileView.rect, islands.filter((x) => x !== fileView), 'down')?.value,
    ).toBe('toolbar');
  });
});
