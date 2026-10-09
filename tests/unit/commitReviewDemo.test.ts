import { describe, expect, it } from 'bun:test';
import { layoutGraph } from '@bayon/core';
import { demoHistory, demoSideLaneMultiDiffOid } from '../../apps/desktop/src/core/demo';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { syncMultiDiffForSelection } from '../../apps/desktop/src/features/graph/subjectFollow';
import { useUi } from '../../apps/desktop/src/features/ui/store';

describe('commit review demo consistency', () => {
  it('keeps the global scope across commit selections and includes it in saved preferences', () => {
    const previous = {
      commitDiffScope: useUi.getState().commitDiffScope,
      multiDiff: useUi.getState().multiDiff,
    };
    try {
      const { commits } = demoHistory({ skip: 0, limit: 80, refs: [] });
      const head = commits.find((commit) => commit.isHead)!;
      const { rows } = layoutGraph(commits, head.oid);
      const get = () => ({ commits, rows });
      useUi.getState().setCommitDiffScope('all');
      syncMultiDiffForSelection(get, head.oid);
      expect(useUi.getState().multiDiff?.oid).toBe(head.oid);
      syncMultiDiffForSelection(get, commits[1]!.oid);
      expect(useUi.getState().multiDiff?.oid).toBe(commits[1]!.oid);
      expect(useUi.getState().commitDiffScope).toBe('all');
      syncMultiDiffForSelection(get, null);
      expect(useUi.getState().multiDiff).toBeNull();
      expect(useUi.getState().commitDiffScope).toBe('all');
      expect(useUi.persist.getOptions().partialize!(useUi.getState())).toMatchObject({
        commitDiffScope: 'all',
      });
      useUi.getState().setCommitDiffScope('file');
      syncMultiDiffForSelection(get, head.oid);
      expect(useUi.getState().multiDiff).toBeNull();
      const sideOid = demoSideLaneMultiDiffOid();
      expect(commits.some((commit) => commit.oid === sideOid)).toBe(true);
      syncMultiDiffForSelection(get, sideOid);
      expect(useUi.getState().multiDiff).toBeNull();
    } finally {
      useUi.setState(previous);
    }
  });
  it('uses the same file set for one-file navigation and all-files review', async () => {
    const oid = demoSideLaneMultiDiffOid();
    const files = await ipc.commitFiles('/Users/demo/projects/bayon', oid);
    const diffs = await ipc.diffCommit('/Users/demo/projects/bayon', oid);
    expect(diffs.map((diff) => diff.path)).toEqual(files.map((file) => file.path));
  });
  it('keeps the selected file content identical across review scopes', async () => {
    const oid = demoSideLaneMultiDiffOid();
    const diffs = await ipc.diffCommit('/Users/demo/projects/bayon', oid);
    for (const diff of [diffs[0]!, diffs[diffs.length - 1]!]) {
      const single = await ipc.commitFileDiff(
        '/Users/demo/projects/bayon',
        oid,
        diff.path,
        diff.oldPath,
      );
      expect(single).toEqual(diff);
    }
  });
});
