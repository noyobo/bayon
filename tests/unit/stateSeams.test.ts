import { describe, expect, it } from 'bun:test';
import {
  attachRepoTab,
  rehomeAfterProvisional,
  rescopeGraphIfCurrent,
} from '../../apps/desktop/src/features/repository/repoSession';
import {
  closeFileDock,
  openDiffInDock,
  openFollowViewInDock,
} from '../../apps/desktop/src/features/ui/fileDock';
import {
  consumeFocusRequest,
  focusRequests,
} from '../../apps/desktop/src/features/ui/focusRequest';

describe('repoSession', () => {
  it('attachRepoTab adds or replaces then marks worktree', () => {
    const calls: string[] = [];
    attachRepoTab('/b', true, undefined, {
      addRepoTab: (p) => calls.push(`add:${p}`),
      replaceRepoTab: (a, b) => calls.push(`replace:${a}->${b}`),
      markWorktreeTab: (p, w) => calls.push(`wt:${p}:${w}`),
    });
    expect(calls).toEqual(['add:/b', 'wt:/b:true']);

    calls.length = 0;
    attachRepoTab(
      '/b',
      false,
      { replacePath: '/a' },
      {
        addRepoTab: (p) => calls.push(`add:${p}`),
        replaceRepoTab: (a, b) => calls.push(`replace:${a}->${b}`),
        markWorktreeTab: (p, w) => calls.push(`wt:${p}:${w}`),
      },
    );
    expect(calls).toEqual(['replace:/a->/b', 'wt:/b:false']);
  });

  it('rehomeAfterProvisional keeps a user-picked commit', () => {
    let homes = 0;
    rehomeAfterProvisional({ headOid: 'HEAD' } as never, {
      selectedOid: 'other',
      selectHome: () => {
        homes += 1;
      },
    });
    expect(homes).toBe(0);
    rehomeAfterProvisional({ headOid: 'HEAD' } as never, {
      selectedOid: 'HEAD',
      selectHome: () => {
        homes += 1;
      },
    });
    expect(homes).toBe(1);
  });

  it('rescopeGraphIfCurrent respects the stillCurrent gate', () => {
    let n = 0;
    rescopeGraphIfCurrent(
      '/p',
      () => false,
      () => {
        n += 1;
      },
    );
    expect(n).toBe(0);
    rescopeGraphIfCurrent(
      '/p',
      () => true,
      () => {
        n += 1;
      },
    );
    expect(n).toBe(1);
  });
});

describe('focusRequest', () => {
  it('consumeFocusRequest advances each channel once per seq', () => {
    focusRequests.inspectorConsumed = 0;
    focusRequests.commitSummaryConsumed = 0;
    expect(consumeFocusRequest('inspector', 1)).toBe(true);
    expect(consumeFocusRequest('inspector', 1)).toBe(false);
    expect(consumeFocusRequest('commitSummary', 2)).toBe(true);
    expect(consumeFocusRequest('commitSummary', 2)).toBe(false);
  });
});

describe('fileDock', () => {
  it('close and openDiff keep list cursor with the dock', () => {
    expect(closeFileDock()).toEqual({ fileView: null, selectedFile: null });
    const opened = openDiffInDock({ path: 'a.ts', staged: true }, null, false);
    expect(opened.fileView).toEqual({ kind: 'diff', target: { path: 'a.ts', staged: true } });
    expect(opened.selectedFile).toEqual({ path: 'a.ts', staged: true });
    expect(opened.fullFileDiff).toBe(false);
    const switched = openDiffInDock(
      { path: 'b.ts' },
      { kind: 'diff', target: { path: 'a.ts' } },
      true,
    );
    expect(switched.fullFileDiff).toBe(true);
    const history = openFollowViewInDock(
      'history',
      'b.ts',
      { kind: 'diff', target: { path: 'a.ts' } },
      null,
      true,
    );
    expect(history.fullFileDiff).toBe(true);
  });

  it('asks the setting again when the dock rests in diff', () => {
    // The dock almost always holds a diff, so a kind already on screen must not
    // shadow the per-type default: that is the bug that made "Open as preview"
    // look inert after the first file.
    const fromDiff = openDiffInDock(
      { path: 'docs/index.html' },
      { kind: 'diff', target: { path: 'a.ts' } },
      false,
      'preview',
    );
    expect(fromDiff.fileView.kind).toBe('preview');

    const fromNothing = openDiffInDock({ path: 'docs/index.html' }, null, false, 'preview');
    expect(fromNothing.fileView.kind).toBe('preview');

    // A type without a renderer never opens in the preview.
    const noRenderer = openDiffInDock(
      { path: 'src/a.ts' },
      { kind: 'diff', target: { path: 'a.ts' } },
      false,
      'preview',
    );
    expect(noRenderer.fileView.kind).toBe('diff');
  });

  it('keeps a follow view while stepping through files', () => {
    for (const kind of ['history', 'blame', 'preview'] as const) {
      const stepped = openDiffInDock(
        { path: 'docs/index.html' },
        { kind, target: { path: 'a.md' } },
        false,
        'diff',
      );
      expect(stepped.fileView.kind).toBe(kind);
    }
  });
});
