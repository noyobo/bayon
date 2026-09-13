import { describe, expect, it } from 'bun:test';
import { demoFileDiffFor, demoFileHistory } from '../../apps/desktop/src/core/demo';

describe('demoFileHistory', () => {
  it('gives each path a different first commit and length', () => {
    const ipc = demoFileHistory('src/core/ipc.ts');
    const sql = demoFileHistory('src/data/palette-seed.sql');
    const gone = demoFileHistory('src/old-layout.tsx');
    const graph = demoFileHistory('src/features/graph/CommitGraph.tsx');
    expect(ipc.commits[0]?.summary).toContain('ipc');
    expect(sql.commits[0]?.summary).toContain('palette');
    expect(gone.total).toBe(1);
    expect(sql.total).toBe(3);
    expect(graph.total).toBeGreaterThan(ipc.total ?? 0);
    expect(new Set([ipc.commits[0]?.oid, sql.commits[0]?.oid, gone.commits[0]?.oid]).size).toBe(3);
  });

  it('leaves untracked files with no history', () => {
    const page = demoFileHistory('docs/Architecture.md');
    expect(page.commits).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.hasMore).toBe(false);
  });

  it('pages a long history', () => {
    const first = demoFileHistory('src/features/graph/CommitGraph.tsx', 5, 0);
    const rest = demoFileHistory('src/features/graph/CommitGraph.tsx', 5, 5);
    expect(first.hasMore).toBe(true);
    expect(first.commits).toHaveLength(5);
    expect(rest.commits[0]?.oid).not.toBe(first.commits[0]?.oid);
  });
});

describe('demo history diffs', () => {
  it('stamps the path and commit onto the hunk', () => {
    const a = demoFileDiffFor('src/core/ipc.ts', false, '000190aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    const b = demoFileDiffFor(
      'src/data/palette-seed.sql',
      false,
      '00018faaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    );
    expect(a.path).toBe('src/core/ipc.ts');
    expect(b.path).toBe('src/data/palette-seed.sql');
    expect(a.hunks[0]?.lines.some((l) => l.content.includes('ipc.ts'))).toBe(true);
    expect(b.hunks[0]?.lines.some((l) => l.content.includes('palette'))).toBe(true);
    expect(a.hunks[0]?.lines.map((l) => l.content).join('\n')).not.toBe(
      b.hunks[0]?.lines.map((l) => l.content).join('\n'),
    );
  });
});
