import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  filesInOpenGroups,
  groupFilesByStatus,
  listFilesByPath,
  sortFilesByPath,
} from '@bayon/core';

const desktop = join(import.meta.dir, '../../apps/desktop/src');

const files = [
  { path: 'src/z.ts', status: 'modified' as const },
  { path: 'src/a.ts', status: 'deleted' as const },
  { path: 'docs/readme.md', status: 'new' as const },
  { path: 'src/b.ts', status: 'renamed' as const },
  { path: 'src/m.ts', status: 'modified' as const },
];

const pathOf = (f: (typeof files)[number]) => f.path;
const statusOf = (f: (typeof files)[number]) => f.status;

describe('file list', () => {
  it('sorts by path without mutating the input', () => {
    const original = files.map((f) => f.path);
    expect(sortFilesByPath(files, pathOf).map(pathOf)).toEqual([
      'docs/readme.md',
      'src/a.ts',
      'src/b.ts',
      'src/m.ts',
      'src/z.ts',
    ]);
    expect(files.map((f) => f.path)).toEqual(original);
  });

  it('groups in M / A / D / R order and skips empty statuses', () => {
    expect(groupFilesByStatus(sortFilesByPath(files, pathOf), statusOf)).toEqual([
      {
        status: 'modified',
        files: [
          { path: 'src/m.ts', status: 'modified' },
          { path: 'src/z.ts', status: 'modified' },
        ],
      },
      { status: 'new', files: [{ path: 'docs/readme.md', status: 'new' }] },
      { status: 'deleted', files: [{ path: 'src/a.ts', status: 'deleted' }] },
      { status: 'renamed', files: [{ path: 'src/b.ts', status: 'renamed' }] },
    ]);
  });

  it('drops a collapsed change group and leaves the others in order', () => {
    // Arrow keys walk this list, so a folded section cannot select a hidden row.
    expect(filesInOpenGroups(files, statusOf, new Set(['modified'])).map(pathOf)).toEqual([
      'src/a.ts',
      'docs/readme.md',
      'src/b.ts',
    ]);
    expect(filesInOpenGroups(files, statusOf, new Set())).toBe(files);
  });

  it('lists path order, or status then path when grouped', () => {
    expect(listFilesByPath(files, pathOf, statusOf, false).map(pathOf)).toEqual([
      'docs/readme.md',
      'src/a.ts',
      'src/b.ts',
      'src/m.ts',
      'src/z.ts',
    ]);
    expect(listFilesByPath(files, pathOf, statusOf, true).map(pathOf)).toEqual([
      'src/m.ts',
      'src/z.ts',
      'docs/readme.md',
      'src/a.ts',
      'src/b.ts',
    ]);
  });

  it('Working copy, Commit details, and Range Diff sort by path', () => {
    expect(readFileSync(join(desktop, 'features/commit/WorkingCopyPanel.tsx'), 'utf8')).toContain(
      'sortFilesByPath',
    );
    expect(readFileSync(join(desktop, 'features/inspector/CommitDetails.tsx'), 'utf8')).toContain(
      'listFilesByPath',
    );
    expect(readFileSync(join(desktop, 'features/diff/RangeDiffPanel.tsx'), 'utf8')).toContain(
      'sortFilesByPath',
    );
  });
});
