import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  findDirectionalCandidate,
  findIslandCandidate,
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
    expect(source).toContain('findIslandCandidate(island.getBoundingClientRect()');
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
});
