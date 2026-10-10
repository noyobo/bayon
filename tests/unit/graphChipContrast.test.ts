import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GRAPH_LANE_COUNT, laneColorIndex, layoutGraph } from '@bayon/core';
import { demoBranches, demoHistory, resetDemoHistory } from '../../apps/desktop/src/core/demo';
import {
  GRAPH_PALETTE_LEVELS,
  GRAPH_PALETTE_SIZE,
  generateGraphCss,
} from '../../packages/design-system/src/graphPalette';
import { foregroundOnColor } from '../../packages/design-system/src/themeRegistry';

function luminance(hue: number, saturation: number, lightness: number): number {
  const s = saturation / 100;
  const l = lightness / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

describe('graph chip contrast', () => {
  it('keeps generated lane and foreground tokens synchronized with the palette', () => {
    const css = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/tokens/graph.css'),
      'utf8',
    );
    expect(css).toBe(generateGraphCss());
    expect(GRAPH_PALETTE_SIZE).toBe(GRAPH_LANE_COUNT);
  });

  it('gives every filled lane chip at least 4.5 contrast in light and dark themes', () => {
    for (const { saturation, lightness } of Object.values(GRAPH_PALETTE_LEVELS)) {
      for (let slot = 0; slot < GRAPH_PALETTE_SIZE; slot++) {
        const hue = slot * 10;
        const ink = foregroundOnColor(`${hue} ${saturation}% ${lightness}%`);
        expect(ink).not.toBeNull();
        const background = luminance(hue, saturation, lightness);
        const foreground = ink === '0 0% 100%' ? 1 : 0;
        const contrast =
          (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
        expect(contrast).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(foregroundOnColor('60 72% 52%')).toBe('0 0% 0%');
    expect(foregroundOnColor('240 72% 52%')).toBe('0 0% 100%');
    expect(foregroundOnColor('invalid')).toBeNull();
  });

  it('exposes outlined and filled bright green refs on the same demo lane', () => {
    resetDemoHistory();
    const commits = demoHistory({ skip: 0, limit: 25, refs: [] }).commits;
    const { rows } = layoutGraph(commits, commits[0].oid);
    expect(commits[8].refs.some((ref) => ref.kind === 'localBranch')).toBe(true);
    expect(commits[10].refs).toEqual([
      { kind: 'remoteBranch', name: 'refs/remotes/origin/ui', shorthand: 'origin/ui' },
    ]);
    expect(rows[10].node.color).toBe(rows[8].node.color);
    const slot = laneColorIndex(rows[10].node.color);
    expect(slot * 10).toBe(130);
    expect(foregroundOnColor(`${slot * 10} 72% 52%`)).toBe('0 0% 0%');
    expect(demoBranches.find((branch) => branch.name === 'origin/ui')?.targetOid).toBe(
      commits[10].oid,
    );
  });
});
