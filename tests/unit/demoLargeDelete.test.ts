import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DEMO_LARGE_DELETE_PATH,
  DEMO_LARGE_DELETE_SUMMARY,
  demoCommitFiles,
  demoLargeDeleteCommit,
  wholeFileDeletion,
} from '../../apps/desktop/src/core/demo';

describe('demo large JS deletion commit', () => {
  it('names the commit after the File view stress case', () => {
    const commit = demoLargeDeleteCommit();
    expect(commit.summary).toBe(DEMO_LARGE_DELETE_SUMMARY);
    expect(commit.summary).toContain('yarn-4.12.0.js');
    expect(commit.body).toContain('File view follow');
  });

  it('lists yarn-4.12.0.js as a full-file delete only on that commit', () => {
    const commit = demoLargeDeleteCommit();
    const files = demoCommitFiles(commit.oid);
    expect(files[0]).toMatchObject({
      path: DEMO_LARGE_DELETE_PATH,
      status: 'deleted',
      additions: 0,
    });
    expect(files[0].deletions).toBeGreaterThan(900);
    expect(files.filter((f) => f.path === DEMO_LARGE_DELETE_PATH)).toHaveLength(1);
    expect(demoCommitFiles().some((f) => f.path === DEMO_LARGE_DELETE_PATH)).toBe(false);
  });

  it('turns the downloaded CLI bundle into one deletion hunk', async () => {
    const text = await readFile(
      join(import.meta.dir, '../../apps/desktop/public/demo/yarn-4.12.0.js'),
      'utf8',
    );
    const diff = wholeFileDeletion(DEMO_LARGE_DELETE_PATH, text);
    expect(diff.status).toBe('deleted');
    expect(diff.additions).toBe(0);
    expect(diff.deletions).toBeGreaterThan(900);
    expect(diff.hunks).toHaveLength(1);
    expect(diff.hunks[0]?.lines.every((line) => line.kind === 'deletion')).toBe(true);
    expect(diff.hunks[0]?.lines[0]?.content).toContain('#!/usr/bin/env node');
  });
});
