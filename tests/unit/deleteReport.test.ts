import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deleteReportText, deleteReportTitle } from '../../packages/core/src/git/deleteReport';

const root = join(import.meta.dir, '../..');

describe('deleteReportTitle', () => {
  it('leads with both counts when something was skipped', () => {
    expect(deleteReportTitle(18, 1)).toBe('Deleted 18 · Skipped 1');
  });

  it('says nothing was deleted when the whole batch was refused', () => {
    expect(deleteReportTitle(0, 3)).toBe('Nothing deleted — 3 branches skipped');
  });

  it('singularises a single branch', () => {
    expect(deleteReportTitle(1, 0)).toBe('Deleted 1 branch');
    expect(deleteReportTitle(0, 1)).toBe('Nothing deleted — 1 branch skipped');
  });
});

describe('deleteReportText', () => {
  it('lists deleted names, then skipped names with their reason', () => {
    const text = deleteReportText(
      ['develop', 'beta'],
      [{ name: 'old-feature', reason: 'Protected on the remote' }],
    );
    expect(text).toBe(
      [
        'Deleted 2',
        '  develop',
        '  beta',
        'Skipped 1',
        '  old-feature: Protected on the remote',
      ].join('\n'),
    );
  });

  it('keeps the raw server text under the reason, indented', () => {
    const text = deleteReportText(
      [],
      [
        {
          name: 'old-feature',
          reason: 'Protected on the remote',
          details: '! [remote rejected] refs/heads/old-feature\nremote: GitLab: protected branches',
        },
      ],
    );
    expect(text).toContain('  old-feature: Protected on the remote');
    expect(text).toContain('    ! [remote rejected] refs/heads/old-feature');
    expect(text).toContain('    remote: GitLab: protected branches');
  });

  it('does not repeat details that are the reason', () => {
    const text = deleteReportText([], [{ name: 'x', reason: 'Same line', details: 'Same line' }]);
    expect(text).toBe(['Deleted 0', 'Skipped 1', '  x: Same line'].join('\n'));
  });
});

describe('batch delete wiring', () => {
  const report = readFileSync(
    join(root, 'apps/desktop/src/features/repository/deleteReport.ts'),
    'utf8',
  );
  const merged = readFileSync(
    join(root, 'apps/desktop/src/features/repository/deleteMergedRemotes.ts'),
    'utf8',
  );

  it('drives the blocking progress dialog per branch', () => {
    expect(report).toContain("await import('@/components/deleteProgressDialog')");
    expect(report).toContain("progress.mark(name, 'done')");
    expect(report).toContain("progress.mark(name, 'failed')");
    expect(report).toContain('progress.stop()');
  });

  it('keeps going after a refused branch', () => {
    expect(report).toMatch(
      /catch \(error\) \{\s*failed\.push\(\{ name, error \}\);\s*progress\.mark\(name, 'failed'\);/,
    );
  });

  it('opens the report only when something was skipped', () => {
    expect(report).toContain('if (skipped.length === 0)');
    expect(report).toContain("await import('@/components/deleteResultDialog')");
  });

  it('deletes merged remotes one call at a time so one refusal cannot stop the batch', () => {
    expect(merged).toContain('ipc.deleteRemoteBranches(path, remote, [name])');
    expect(merged).toContain('runDeleteBatch');
  });
});
