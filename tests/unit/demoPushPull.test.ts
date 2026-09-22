import { describe, expect, it } from 'bun:test';
import {
  DEMO_BEHIND_REPO_PATH,
  DEMO_DIVERGED_CLEAN_PATH,
  demoDivergedIsLocalRewrite,
  demoPull,
  demoPush,
  demoStatusAt,
} from '../../apps/desktop/src/core/demo';

// Each case uses a distinct repo path so the per-path mock state stays isolated.
const DIVERGED = '/Users/demo/projects/bayon'; // main: 3 ahead, 2 behind
const DIVERGED_ISOLATED = DEMO_DIVERGED_CLEAN_PATH; // landing main 3/2, untouched elsewhere
const AHEAD_ONLY = '/Users/demo/projects/temple-ui'; // beta: 4 ahead, 0 behind
const BEHIND_ONLY = DEMO_BEHIND_REPO_PATH; // develop: 0 ahead, 4 behind

describe('demo git mock reconciles like a real remote', () => {
  it('rejects a plain push on a diverged branch, then force push lands at 0/0', () => {
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 3, behind: 2 });

    // Non-fast-forward: a plain push must be rejected (mirrors libgit2).
    expect(() => demoPush(DIVERGED, 'origin')).toThrow(/rejected/i);
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 3, behind: 2 });

    // Force push overwrites the remote — the branch is now fully in sync.
    const forced = demoPush(DIVERGED, 'origin', { force: true });
    expect(forced).toMatchObject({ status: 'ok' });
    expect(forced.message).toContain('forced');
    expect(demoStatusAt(DIVERGED)).toMatchObject({ ahead: 0, behind: 0 });
  });

  it('fast-forward push (ahead only) clears ahead without force', () => {
    expect(demoStatusAt(AHEAD_ONLY)).toMatchObject({ ahead: 4, behind: 0 });
    const pushed = demoPush(AHEAD_ONLY, 'origin');
    expect(pushed).toMatchObject({ status: 'ok' });
    expect(demoStatusAt(AHEAD_ONLY)).toMatchObject({ ahead: 0, behind: 0 });
    // Already up to date on a second push.
    expect(demoPush(AHEAD_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
  });

  it('pull clears behind', () => {
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 4 });
    const pulled = demoPull(BEHIND_ONLY, 'origin');
    expect(pulled).toMatchObject({ status: 'ok' });
    expect(demoStatusAt(BEHIND_ONLY)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoPull(BEHIND_ONLY, 'origin')).toMatchObject({ status: 'up_to_date' });
  });
});

describe('demo guided recovery from a rejected push', () => {
  it('a rejected plain push carries the non_fast_forward code', () => {
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ ahead: 3, behind: 2 });
    let code: string | undefined;
    try {
      demoPush(DIVERGED_ISOLATED, 'origin');
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    // The frontend keys the recovery dialog off this code, so the demo must carry it.
    expect(code).toBe('non_fast_forward');
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ ahead: 3, behind: 2 });
  });

  it('reads a diverged branch as our own rewrite (Force push primary)', () => {
    expect(demoDivergedIsLocalRewrite(DIVERGED_ISOLATED)).toBe(true);
    expect(demoDivergedIsLocalRewrite(AHEAD_ONLY)).toBe(false);
    expect(demoDivergedIsLocalRewrite(BEHIND_ONLY)).toBe(false);
  });

  it('pull (rebase) clears behind and notes the rebase', () => {
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ behind: 2 });
    const pulled = demoPull(DIVERGED_ISOLATED, 'origin', { rebase: true });
    expect(pulled).toMatchObject({ status: 'ok' });
    expect(pulled.message).toContain('rebase');
    expect(demoStatusAt(DIVERGED_ISOLATED)).toMatchObject({ ahead: 3, behind: 0 });
  });
});
