import { describe, expect, it } from 'bun:test';
import {
  DEMO_LARGE_DELETE_PATH,
  demoCommitFiles,
  demoFileBlame,
} from '../../apps/desktop/src/core/demo';
import { isLargeTextLines } from '../../apps/desktop/src/features/diff/model/largeTextDiff';

describe('demoFileBlame', () => {
  it('gives each working-copy path a different first line and hunk shape', () => {
    const ipc = demoFileBlame('src/core/ipc.ts');
    const sql = demoFileBlame('src/data/palette-seed.sql');
    const gone = demoFileBlame('src/old-layout.tsx');
    const moved = demoFileBlame('src/features/graph/GraphCanvas.tsx');
    expect(new Set([ipc.lines[0], sql.lines[0], gone.lines[0], moved.lines[0]]).size).toBe(4);
    expect(sql.lines.length).toBeGreaterThan(ipc.lines.length);
    expect(gone.hunks.every((h) => h.committed)).toBe(true);
    expect(ipc.hunks.some((h) => !h.committed)).toBe(true);
    expect(moved.lines[0]).toContain('GraphView.tsx');
  });

  it('uses one author hunk for a file added in a commit', () => {
    const added = demoCommitFiles().find((f) => f.status === 'new');
    expect(added).toBeTruthy();
    const blame = demoFileBlame(added?.path ?? '', 'abc');
    expect(blame.hunks).toHaveLength(1);
    expect(blame.hunks[0]?.committed).toBe(true);
    expect(blame.lines[0]).toContain(added?.path.split('/').pop() ?? '');
  });

  it('keeps the yarn deletion as a long-line fixture', () => {
    const blame = demoFileBlame(DEMO_LARGE_DELETE_PATH, 'abc');
    expect(isLargeTextLines(blame.lines)).toBe(true);
  });
});
