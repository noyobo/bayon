import { afterAll, describe, expect, it } from 'bun:test';
import {
  DEMO_PROTECTED_BRANCH_PATH,
  DEMO_PUSH_HOOK_PATH,
  demoPush,
  demoRecents,
  demoStatusAt,
  resetDemoStatus,
} from '../../apps/desktop/src/core/demo';
import { pushFailure } from '../../packages/core/src/git/pushFailure';

afterAll(() => resetDemoStatus());

function refusedPush(path: string, remote: string, force = false): unknown {
  try {
    demoPush(path, remote, { force });
  } catch (error) {
    return error;
  }
  throw new Error('Expected a rejected demo push');
}

describe('reachable push rejection fixtures', () => {
  it('shows protected-branch guidance even when diverged or forced, without changing refs', () => {
    expect(demoRecents.some((repo) => repo.path === DEMO_PROTECTED_BRANCH_PATH)).toBe(true);
    const before = demoStatusAt(DEMO_PROTECTED_BRANCH_PATH);
    expect(before.ahead).toBeGreaterThan(0);
    expect(before.behind).toBeGreaterThan(0);
    for (const force of [false, true]) {
      const error = refusedPush(DEMO_PROTECTED_BRANCH_PATH, 'origin', force);
      expect(pushFailure(error, 'origin', 'main').title).toBe(
        'Cannot push directly to origin/main',
      );
      expect(demoStatusAt(DEMO_PROTECTED_BRANCH_PATH)).toEqual(before);
    }
    expect(demoPush(DEMO_PROTECTED_BRANCH_PATH, 'upstream', { setUpstream: false }).status).toBe(
      'ok',
    );
    expect(demoStatusAt(DEMO_PROTECTED_BRANCH_PATH)).toEqual(before);
  });

  it('shows an unexplained rejection for the selected secondary remote', () => {
    expect(demoRecents.some((repo) => repo.path === DEMO_PUSH_HOOK_PATH)).toBe(true);
    const before = demoStatusAt(DEMO_PUSH_HOOK_PATH);
    const error = refusedPush(DEMO_PUSH_HOOK_PATH, 'upstream');
    const failure = pushFailure(error, 'upstream', 'main');
    expect(failure.title).toBe('Server rejected the push to upstream/main');
    expect(failure.description).not.toContain('protected');
    expect(demoStatusAt(DEMO_PUSH_HOOK_PATH)).toEqual(before);
  });
});
