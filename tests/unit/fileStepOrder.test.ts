import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type FileChangeStatus, listFilesByPath } from '@bayon/core';
import { outlineRows } from '../../apps/desktop/src/components/FileTree';
import { demoRepo, demoWorld } from '../../apps/desktop/src/core/demo';
import {
  commitStepScope,
  type FileStepOrder,
  fileStepSiblings,
  WORKING_COPY_STEP,
} from '../../apps/desktop/src/features/diff/interaction/fileStepOrder';

const none: FileStepOrder = { scope: '', paths: [] };

/** Same buckets as WorkingCopyPanel `fileBucket`. */
const CHANGE_BUCKET: Record<string, FileChangeStatus> = {
  new: 'new',
  untracked: 'new',
  modified: 'modified',
  typechange: 'modified',
  conflicted: 'modified',
  deleted: 'deleted',
  renamed: 'renamed',
};

describe('file stepper order', () => {
  const files = demoWorld(demoRepo.path).files.filter((file) => file.staged || file.unstaged);
  const pathOf = (file: (typeof files)[number]) => file.path;
  const engine = files.map(pathOf);
  const listed = listFilesByPath(files, pathOf, () => 'modified', false).map(pathOf);
  const grouped = listFilesByPath(
    files,
    pathOf,
    (file) => CHANGE_BUCKET[file.unstaged ?? file.staged ?? 'modified'] ?? 'modified',
    true,
  ).map(pathOf);
  const tree = outlineRows(files, pathOf, new Set(), pathOf).flatMap((row) =>
    row.kind === 'file' ? [row.item.path] : [],
  );

  it('demo working copy lists files in a different order than git returned', () => {
    expect(engine).toHaveLength(33);
    expect(engine[0]).toBe('src/features/graph/CommitGraph.tsx');
    expect(listed[0]).toBe('assets/brand.ttf');
    // Far enough down git's list that a naive same-order step would be obvious.
    expect(engine.indexOf(listed[0])).toBeGreaterThan(10);
    expect(grouped.join('\n')).not.toBe(listed.join('\n'));
    expect(tree.join('\n')).not.toBe(listed.join('\n'));
  });

  it('walks the on-screen rows when they contain the open file', () => {
    const flat = { scope: WORKING_COPY_STEP, paths: listed };
    expect(fileStepSiblings(engine, flat, WORKING_COPY_STEP, listed[0])).toEqual(listed);
    expect(
      fileStepSiblings(
        engine,
        flat,
        WORKING_COPY_STEP,
        'src/features/graph/CommitGraph.tsx',
      ).indexOf('src/features/graph/CommitGraph.tsx'),
    ).toBe(listed.indexOf('src/features/graph/CommitGraph.tsx'));
    // Tree on: outline order, not the flat path sort.
    expect(
      fileStepSiblings(
        engine,
        { scope: WORKING_COPY_STEP, paths: tree },
        WORKING_COPY_STEP,
        tree[0],
      ),
    ).toEqual(tree);
    // Group on: modified / new / deleted / renamed, not path order.
    expect(
      fileStepSiblings(
        engine,
        { scope: WORKING_COPY_STEP, paths: grouped },
        WORKING_COPY_STEP,
        grouped[0],
      ),
    ).toEqual(grouped);
    // Filter: only the rows still on screen.
    const filtered = listed.filter((path) => path.startsWith('assets/'));
    expect(
      fileStepSiblings(
        engine,
        { scope: WORKING_COPY_STEP, paths: filtered },
        WORKING_COPY_STEP,
        filtered[0],
      ),
    ).toEqual(filtered);
  });

  it('keeps engine order for another list, a hidden file, or no list', () => {
    const published = { scope: WORKING_COPY_STEP, paths: listed };
    expect(fileStepSiblings(engine, published, commitStepScope('abc'), listed[0])).toEqual(engine);
    expect(fileStepSiblings(engine, published, WORKING_COPY_STEP, 'missing.ts')).toEqual(engine);
    expect(fileStepSiblings(engine, none, WORKING_COPY_STEP, listed[0])).toEqual(engine);
    expect(fileStepSiblings(engine, published, null, listed[0])).toEqual(engine);
  });

  it('Changes and commit files publish the rows the stepper reads', () => {
    const root = join(import.meta.dir, '../../apps/desktop/src');
    const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
    expect(read('features/diff/DiffPanel.tsx')).toContain('fileStepSiblings(');
    expect(read('features/commit/WorkingCopyPanel.tsx')).toContain(
      'publishFileStepOrder(WORKING_COPY_STEP, visiblePaths())',
    );
    const details = read('features/inspector/CommitDetails.tsx');
    expect(details).toContain('commitStepScope(commit.oid)');
    expect(details).toContain('visibleItems()');
    expect(details).toContain('filesInOpenGroups(listedDiffs, (d) => d.status, collapsed)');
  });
});
