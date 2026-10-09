import { afterAll, describe, expect, it } from 'bun:test';
import {
  DEMO_BEHIND_REPO_PATH,
  DEMO_CLEAN_REPO_PATH,
  DEMO_DIVERGED_CLEAN_PATH,
  DEMO_MISSING_REPO_PATH,
  DEMO_NO_UPSTREAM_PATH,
  demoBranchesAt,
  demoDivergedIsLocalRewrite,
  demoPull,
  demoPush,
  demoRecents,
  demoStatusAt,
  resetDemoStatus,
} from '../../apps/desktop/src/core/demo';

// Push/pull mutate the shared per-repo divergence (demoWorlds is module state).
// This file is the only divergence mutator, so it cleans up after itself — other
// files (e.g. demoDivergence) then read the seeded state, not our force/pull marks.
afterAll(() => resetDemoStatus());

// Each row uses a distinct repo path so the per-path mock state stays isolated;
// the four quadrants (ahead × behind) are the whole state space a push/pull can
// meet, so every quadrant must resolve to a defined outcome — never an undefined
// status or a raw throw without a code.
const DIVERGED = '/Users/demo/projects/bayon'; // main: 3 ahead, 2 behind
const DIVERGED_ISOLATED = DEMO_DIVERGED_CLEAN_PATH; // landing main 3/2, untouched elsewhere
const AHEAD_ONLY = '/Users/demo/projects/temple-ui'; // beta: 4 ahead, 0 behind
const BEHIND_ONLY = DEMO_BEHIND_REPO_PATH; // develop: 0 ahead, 4 behind
const CLEAN = DEMO_CLEAN_REPO_PATH; // notes main, force-synced: 0/0

describe('multiple demo remotes', () => {
  it('pushes to another remote without changing upstream tracking or divergence', () => {
    const beforeStatus = demoStatusAt(DIVERGED_ISOLATED);
    const beforeBranch = demoBranchesAt(DIVERGED_ISOLATED).find((branch) => branch.isHead);
    expect(demoPush(DIVERGED_ISOLATED, 'upstream', { setUpstream: false }).status).toBe('ok');
    expect(demoStatusAt(DIVERGED_ISOLATED)).toEqual(beforeStatus);
    expect(demoBranchesAt(DIVERGED_ISOLATED).find((branch) => branch.isHead)?.upstream).toBe(
      beforeBranch?.upstream,
    );
  });

  it('reports a missing same-name branch for an explicit pull', () => {
    expect(() => demoPull(DEMO_NO_UPSTREAM_PATH, 'upstream', { explicitRemote: true })).toThrow(
      'upstream has no branch feature/diff-viewer',
    );
  });
});

describe('push state matrix (ahead × behind)', () => {
  it('clean (0/0) reports up to date without touching the remote', () => {
    expect(demoStatusAt(CLEAN)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoPush(CLEAN, 'origin')).toMatchObject({ status: 'up_to_date' });
    expect(demoStatusAt(CLEAN)).toMatchObject({ ahead: 0, behind: 0 });
  });

  it('behind only reports up to date — nothing local to push', () => {
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 4 });
    expect(demoPush(BEHIND_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 4 });
  });

  it('ahead only fast-forwards and clears ahead without force', () => {
    expect(demoStatusAt(AHEAD_ONLY)).toMatchObject({ ahead: 4, behind: 0 });
    expect(demoPush(AHEAD_ONLY, 'origin')).toMatchObject({ status: 'ok' });
    expect(demoStatusAt(AHEAD_ONLY)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoPush(AHEAD_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
  });

  it('diverged rejects a plain push (with a code), then force push lands at 0/0', () => {
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 3, behind: 2 });
    let code: string | undefined;
    try {
      demoPush(DIVERGED, 'origin');
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    // The frontend keys the recovery dialog off this code, so the demo must carry it.
    expect(code).toBe('non_fast_forward');
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 3, behind: 2 });

    const forced = demoPush(DIVERGED, 'origin', { force: true });
    expect(forced).toMatchObject({ status: 'ok' });
    expect(forced.message).toContain('forced');
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 0, behind: 0 });
  });

  it('publishes a branch with no upstream to the remote named in the push', () => {
    const before = demoBranchesAt(DEMO_NO_UPSTREAM_PATH).find(
      (branch) => !branch.isRemote && branch.name === 'feature/diff-viewer',
    );
    expect(before).toMatchObject({ upstream: null, ahead: 0 });
    expect(demoPush(DEMO_NO_UPSTREAM_PATH, 'upstream')).toMatchObject({ status: 'ok' });
    const after = demoBranchesAt(DEMO_NO_UPSTREAM_PATH).find(
      (branch) => !branch.isRemote && branch.name === 'feature/diff-viewer',
    );
    expect(after?.upstream).toBe('upstream/feature/diff-viewer');
  });
});

describe('pull state matrix (ahead × behind)', () => {
  it('clean (0/0) reports up to date', () => {
    expect(demoPull(CLEAN, 'origin')).toMatchObject({ status: 'up_to_date' });
  });

  it('ahead only (behind 0) reports up to date', () => {
    // AHEAD_ONLY was force-cleared to 0/0 by the push matrix; either way behind is 0.
    expect(demoStatusAt(AHEAD_ONLY)).toMatchObject({ behind: 0 });
    expect(demoPull(AHEAD_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
  });

  it('behind only integrates and clears behind', () => {
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 4 });
    expect(demoPull(BEHIND_ONLY, 'origin', { explicitRemote: true })).toMatchObject({
      status: 'ok',
    });
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoPull(BEHIND_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
  });

  it('diverged pull (rebase) clears behind and keeps ahead for a re-push', () => {
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ ahead: 3, behind: 2 });
    const pulled = demoPull(DIVERGED_ISOLATED, 'origin', { rebase: true });
    expect(pulled).toMatchObject({ status: 'ok' });
    expect(pulled.message).toContain('rebase');
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ ahead: 3, behind: 0 });
  });
});

describe('rewrite detection drives the recovery dialog primary action', () => {
  it('only a diverged branch reads as our own rewrite (Force push primary)', () => {
    // DIVERGED_ISOLATED was rebased to ahead-only above, so re-read from a fresh diverged repo.
    expect(demoDivergedIsLocalRewrite('/Users/demo/projects/bayon')).toBe(false); // force-synced to 0/0
    expect(demoDivergedIsLocalRewrite(AHEAD_ONLY)).toBe(false);
    expect(demoDivergedIsLocalRewrite(BEHIND_ONLY)).toBe(false);
  });

  it('landing (diverged clean) is the positive fixture: Force push is primary', () => {
    resetDemoStatus();
    expect(demoDivergedIsLocalRewrite(DEMO_DIVERGED_CLEAN_PATH)).toBe(true);
    const { ahead, behind } = demoStatusAt(DEMO_DIVERGED_CLEAN_PATH);
    expect(ahead).toBeGreaterThan(0);
    expect(behind).toBeGreaterThan(0);
  });
});

// The guard that would have caught the "clean repo rejects a push" bug: the
// recovery heuristic must agree with the ahead/behind the UI actually shows, for
// every reachable demo repo. A force-synced repo whose branch seed reads as
// diverged (status 0/0 but push throws) fails here.
describe('status and recovery detection agree for every demo repo', () => {
  for (const { path, name } of demoRecents) {
    if (path === DEMO_MISSING_REPO_PATH) continue; // no git snapshot
    it(`${name} — divergedIsLocalRewrite matches shown ahead/behind`, () => {
      const { ahead, behind } = demoStatusAt(path);
      expect(demoDivergedIsLocalRewrite(path)).toBe(ahead > 0 && behind > 0);
    });
  }
});
