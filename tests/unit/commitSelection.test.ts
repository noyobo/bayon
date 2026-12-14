import { describe, expect, it } from 'bun:test';
import {
  clearPartialCommitSelections,
  commitBlockReason,
  commitDiffLines,
  commitDiscardKeys,
  commitNeedsSelection,
  commitSelectionFiles,
  commitSelectionState,
  fileCommitSelection,
  filterFiles,
  missingCommitSelection,
  nextCommitMode,
  partitionCommitDiff,
  toggleCommitLines,
} from '@bayon/core';
import {
  DEMO_LIGHT_DIRTY_PATH,
  DEMO_TAB_CHANGE_FILE,
  demoCommitSelected,
  demoCommitSelectionDiff,
  demoCommitSelectionPatch,
  demoDiscardCommitLine,
  demoFileDiff,
  demoRepo,
  demoToggleRepoTabChange,
  demoWorld,
} from '@/core/demo';
import { useCommitSelection } from '@/features/commit/selection-store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

describe('Commit selection', () => {
  it('keeps selected demo changes committable when the file query hides all of them', () => {
    const files = demoWorld(DEMO_LIGHT_DIRTY_PATH).files;
    expect(files.length).toBeGreaterThan(1);
    expect(files.every((file) => file.unstaged !== 'conflicted')).toBe(true);
    const selected = files[0]!;
    const choices = Object.fromEntries(files.map((file) => [file.path, { kind: 'none' as const }]));
    const selectedChoices = { ...choices, [selected.path]: { kind: 'all' as const } };
    const visible = filterFiles(files, (file) => file.path, 'no-matching-commit-path');
    expect(visible).toEqual([]);
    const selection = commitSelectionFiles(selectedChoices, files);
    expect(selection).toHaveLength(1);
    expect(selection[0]?.file).toBe(selected.path);
    const options = {
      committing: false,
      summary: 'docs: update handbook',
      amend: false,
      amendReady: false,
      isMerge: false,
      stagedCount: selection.length,
    };
    expect(commitBlockReason(options)).toBeNull();
    expect(commitNeedsSelection(options)).toBe(false);
    expect(
      commitNeedsSelection({
        ...options,
        stagedCount: commitSelectionFiles(choices, files).length,
      }),
    ).toBe(true);
  });

  it('discards a replacement pair without treating it as a committed change', () => {
    const repo = '/Users/demo/projects/discard-selection-line';
    const diff = {
      ...demoFileDiff,
      additions: 1,
      deletions: 1,
      hunks: [
        {
          header: '@@ -1,1 +1,1 @@',
          oldStart: 1,
          oldLines: 1,
          newStart: 1,
          newLines: 1,
          lines: [
            { kind: 'deletion' as const, oldLineNo: 1, newLineNo: null, content: 'old' },
            { kind: 'addition' as const, oldLineNo: null, newLineNo: 1, content: 'new' },
          ],
        },
      ],
    };
    const world = demoWorld(repo);
    world.selectionDiffs.set(diff.path, diff);
    expect(commitDiscardKeys(diff, 'addition:1:new')).toEqual(['addition:1:new', 'deletion:1:old']);
    expect(() =>
      demoDiscardCommitLine(repo, diff.path, 'addition', 1, 'addition:1:stale'),
    ).toThrow();
    demoDiscardCommitLine(repo, diff.path, 'addition', 1, 'addition:1:new');
    expect(demoCommitSelectionDiff(repo, diff.path).hunks).toHaveLength(0);
  });
  it('defaults to whole files and toggles hunks through partial, none and all', () => {
    const diff = demoFileDiff;
    const all = fileCommitSelection({}, diff.path);
    const first = commitDiffLines({ ...diff, hunks: [diff.hunks[0]!] });
    const partial = toggleCommitLines(all, diff, first, false);
    expect(commitSelectionState(partial)).toBe('indeterminate');
    expect(toggleCommitLines(partial, diff, first, true)).toEqual(all);
    expect(toggleCommitLines(all, diff, commitDiffLines(diff), false)).toEqual({ kind: 'none' });
    const onlyFirst = toggleCommitLines({ kind: 'none' }, diff, first, true);
    const choice = commitSelectionFiles({ [diff.path]: onlyFirst }, [
      { path: diff.path, origPath: null, staged: 'modified', unstaged: 'modified' },
    ])[0]!;
    const { selected, remaining } = partitionCommitDiff(diff, choice);
    expect(selected.hunks).toHaveLength(1);
    expect(remaining.hunks).toHaveLength(diff.hunks.length - 1);
  });

  it('clears partial choices on whitespace changes, preserving all and none', () => {
    const diff = demoFileDiff;
    const partial = toggleCommitLines({ kind: 'none' }, diff, [commitDiffLines(diff)[0]!], true);
    expect(
      clearPartialCommitSelections({ a: partial, b: { kind: 'all' }, c: { kind: 'none' } }),
    ).toEqual({
      a: { kind: 'none' },
      b: { kind: 'all' },
      c: { kind: 'none' },
    });
    const previousUi = useUi.getState().ignoreWhitespaceWorking;
    const previousReview = useUi.getState().ignoreWhitespace;
    const previousRepo = useRepo.getState().repo;
    const previousSelection = useCommitSelection.getState();
    try {
      useRepo.setState({ repo: { ...demoRepo, path: '/repo' } });
      useCommitSelection.setState({ repos: {}, busyRepo: null });
      useUi.getState().setIgnoreWhitespaceWorking(false);
      useCommitSelection.getState().toggleLines('/repo', diff, [commitDiffLines(diff)[0]!], false);
      expect(useCommitSelection.getState().repos['/repo']?.[diff.path]?.kind).toBe('partial');
      useCommitSelection.getState().toggleLines('/other', diff, [commitDiffLines(diff)[0]!], false);
      useUi.getState().setIgnoreWhitespace(!previousReview);
      expect(useCommitSelection.getState().repos['/repo']?.[diff.path]?.kind).toBe('partial');
      useUi.getState().setIgnoreWhitespaceWorking(true);
      expect(useCommitSelection.getState().repos['/repo']?.[diff.path]?.kind).toBe('none');
      expect(useCommitSelection.getState().repos['/other']?.[diff.path]?.kind).toBe('partial');
      useCommitSelection.getState().setFiles('/repo', ['whole.ts'], true);
      useCommitSelection.getState().toggleLines('/repo', diff, [commitDiffLines(diff)[0]!], false);
      useUi.getState().setIgnoreWhitespaceWorking(false);
      expect(useCommitSelection.getState().repos['/repo']?.[diff.path]?.kind).toBe('none');
      expect(useCommitSelection.getState().repos['/repo']?.['whole.ts']?.kind).toBe('all');
      useUi.getState().setIgnoreWhitespaceWorking(false);
      expect(useCommitSelection.getState().repos['/repo']?.[diff.path]?.kind).toBe('none');
    } finally {
      useUi.getState().setIgnoreWhitespaceWorking(previousUi);
      useUi.getState().setIgnoreWhitespace(previousReview);
      useRepo.setState({ repo: previousRepo });
      useCommitSelection.setState(previousSelection);
    }
  });

  it('keeps Git status unchanged while choosing, previews only choices and leaves unselected hunks after commit', () => {
    const repo = '/Users/demo/projects/commit-selection-model';
    const world = demoWorld(repo);
    const statusBefore = structuredClone(world.files);
    const diff = demoCommitSelectionDiff(repo, demoFileDiff.path);
    const previousSelection = useCommitSelection.getState();
    try {
      useCommitSelection.setState({ repos: {}, busyRepo: null });
      const store = useCommitSelection.getState();
      store.setFiles(
        repo,
        world.files.map((file) => file.path),
        false,
      );
      const first = commitDiffLines({ ...diff, hunks: [diff.hunks[0]!] });
      store.toggleLines(repo, diff, first, true);
      expect(world.files).toEqual(statusBefore);
      const files = commitSelectionFiles(useCommitSelection.getState().repos[repo]!, world.files);
      const preview = demoCommitSelectionPatch(repo, files);
      expect(preview).toContain(
        diff.hunks[0]!.lines.find((line) => line.kind === 'addition')!.content,
      );
      expect(preview).not.toContain(
        diff.hunks[1]!.lines.find((line) => line.kind === 'addition')!.content,
      );
      demoCommitSelected(repo, files);
      expect(demoCommitSelectionDiff(repo, diff.path).hunks).toHaveLength(diff.hunks.length - 1);
      expect(world.files.find((file) => file.path === diff.path)?.staged).toBeNull();
    } finally {
      useCommitSelection.setState(previousSelection);
    }
  });

  it('blocks changes during commit and clears stale partial selections', () => {
    const repo = '/selection-lock';
    const diff = demoFileDiff;
    const previous = useCommitSelection.getState();
    try {
      useCommitSelection.setState({ repos: {}, busyRepo: null });
      const store = useCommitSelection.getState();
      store.toggleLines(repo, diff, [commitDiffLines(diff)[0]!], false);
      const held = useCommitSelection.getState().repos[repo];
      expect(store.begin(repo)).toBe(true);
      store.setFiles(repo, [diff.path], true);
      expect(useCommitSelection.getState().repos[repo]).toBe(held);
      store.finish(repo);
      store.reconcile(repo, { ...diff, hunks: [] });
      expect(useCommitSelection.getState().repos[repo]?.[diff.path]?.kind).toBe('none');
    } finally {
      useCommitSelection.setState(previous);
    }
  });

  it('includes an unrecorded path until the user narrows the set', () => {
    expect(missingCommitSelection('all')).toEqual({ kind: 'all' });
    expect(missingCommitSelection('picking')).toEqual({ kind: 'none' });
    // Widening back to `all` carries no intent; anything narrower is a pick.
    expect(nextCommitMode('all', { kind: 'all' })).toBe('all');
    expect(nextCommitMode('all', { kind: 'none' })).toBe('picking');
    expect(nextCommitMode('all', { kind: 'partial', expectedLines: [], selectedLines: [] })).toBe(
      'picking',
    );
    expect(nextCommitMode('picking', { kind: 'all' })).toBe('picking');
    const choices = { 'a.ts': { kind: 'none' as const } };
    expect(fileCommitSelection(choices, 'a.ts', missingCommitSelection('picking'))).toEqual({
      kind: 'none',
    });
    expect(fileCommitSelection(choices, 'b.ts', missingCommitSelection('all'))).toEqual({
      kind: 'all',
    });
    expect(fileCommitSelection(choices, 'b.ts', missingCommitSelection('picking'))).toEqual({
      kind: 'none',
    });
  });

  it('leaves a file that appears while picking out of the commit', () => {
    const repo = '/Users/demo/projects/picking-mode';
    const made = (path: string, unstaged: 'modified' | 'untracked') => ({
      path,
      origPath: null,
      staged: null,
      unstaged,
    });
    const files = [made('a.ts', 'modified'), made('b.ts', 'modified')];
    const previous = useCommitSelection.getState();
    try {
      useCommitSelection.setState({
        repos: {},
        modes: {},
        known: { [repo]: ['a.ts', 'b.ts'] },
        busyRepo: null,
      });
      const store = useCommitSelection.getState();
      // Nobody has narrowed anything yet, so both are still included.
      expect(commitSelectionFiles({}, files, missingCommitSelection('all'))).toHaveLength(2);
      store.setFiles(repo, ['a.ts'], false);
      // Narrowing one file must not uncheck the other: what was on screen gets frozen.
      expect(useCommitSelection.getState().repos[repo]?.['b.ts']).toEqual({ kind: 'all' });
      expect(useCommitSelection.getState().modes[repo]).toBe('picking');
      // c.ts arrived from another process after the user narrowed the set.
      const after = [...files, made('c.ts', 'untracked')];
      const state = useCommitSelection.getState();
      const picked = commitSelectionFiles(
        state.repos[repo]!,
        after,
        missingCommitSelection(state.modes[repo]!),
      );
      expect(picked.map((file) => file.file)).toEqual(['b.ts']);
      // Both ways back to `all`: the escape hatch and a finished commit.
      store.includeAll(
        repo,
        after.map((file) => file.path),
      );
      expect(useCommitSelection.getState().modes[repo]).toBe('all');
      store.setFiles(repo, ['a.ts'], false);
      expect(useCommitSelection.getState().modes[repo]).toBe('picking');
      store.finish(repo, []);
      expect(useCommitSelection.getState().modes[repo]).toBe('all');
    } finally {
      useCommitSelection.setState(previous);
    }
  });

  it('keeps the external-change fixture out of a narrowed commit', () => {
    const repo = '/Users/demo/projects/external-tab-change';
    const previous = useCommitSelection.getState();
    try {
      useCommitSelection.setState({ repos: {}, modes: {}, busyRepo: null });
      const world = demoWorld(repo);
      if (world.files.some((file) => file.path === DEMO_TAB_CHANGE_FILE))
        demoToggleRepoTabChange(repo);
      expect(world.files.map((file) => file.path)).not.toContain(DEMO_TAB_CHANGE_FILE);
      useCommitSelection.getState().setFiles(repo, [world.files[0]!.path], false);
      demoToggleRepoTabChange(repo);
      const files = demoWorld(repo).files;
      expect(files.map((file) => file.path)).toContain(DEMO_TAB_CHANGE_FILE);
      const state = useCommitSelection.getState();
      const picked = commitSelectionFiles(
        state.repos[repo]!,
        files,
        missingCommitSelection(state.modes[repo]!),
      );
      expect(picked.map((file) => file.file)).not.toContain(DEMO_TAB_CHANGE_FILE);
    } finally {
      demoToggleRepoTabChange(repo);
      useCommitSelection.setState(previous);
    }
  });
});
