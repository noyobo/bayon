import { afterEach, describe, expect, it } from 'bun:test';
import {
  DEMO_COMMIT_LAB_PATH,
  demoHistory,
  demoRebaseInteractive,
  demoRepo,
  demoRepoAt,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';

afterEach(() => {
  resetDemoHistory();
});

describe('demoRebaseInteractive', () => {
  it('reorders tip commits and updates HEAD', () => {
    const before = demoHistory({ skip: 0, limit: 5, refs: [] }).commits;
    const [a, b, c] = before;
    expect(a && b && c).toBeTruthy();
    const baseOid = c!.parents[0]!;
    // Oldest-first todo over {c,b,a}: swap a and b → tip becomes b, a, c…
    const head = demoRebaseInteractive(demoRepo.path, baseOid, [
      { oid: c!.oid, action: 'pick' },
      { oid: a!.oid, action: 'pick' },
      { oid: b!.oid, action: 'pick' },
    ]);
    const after = demoHistory({ skip: 0, limit: 5, refs: [] }).commits;
    expect(after[0]?.oid).toBe(head);
    expect(demoRepo.headOid).toBe(head);
    expect(after.map((x) => x.summary)).toEqual([
      b!.summary,
      a!.summary,
      c!.summary,
      after[3]!.summary,
      after[4]!.summary,
    ]);
    expect(after[0]?.parents[0]).toBe(after[1]?.oid);
    expect(after[1]?.parents[0]).toBe(after[2]?.oid);
  });

  it('squashes the second commit into the first with a custom message', () => {
    const before = demoHistory({ skip: 0, limit: 4, refs: [] }).commits;
    const [a, b, c] = before;
    const baseOid = c!.parents[0]!;
    const head = demoRebaseInteractive(demoRepo.path, baseOid, [
      { oid: c!.oid, action: 'pick' },
      { oid: b!.oid, action: 'pick' },
      { oid: a!.oid, action: 'squash', message: 'squashed tip\n\ncombined body' },
    ]);
    const after = demoHistory({ skip: 0, limit: 4, refs: [] }).commits;
    expect(after[0]?.oid).toBe(head);
    expect(after[0]?.summary).toBe('squashed tip');
    expect(after[0]?.body).toBe('combined body');
    expect(after).toHaveLength(4);
    expect(after[1]?.summary).toBe(c!.summary);
  });

  it('rewrites the open demo repository, not the main fixture', () => {
    const before = demoHistory({ skip: 0, limit: 5, refs: [] }, DEMO_COMMIT_LAB_PATH).commits;
    const [a, b, c] = before;
    const baseOid = c!.parents[0]!;
    const head = demoRebaseInteractive(DEMO_COMMIT_LAB_PATH, baseOid, [
      { oid: c!.oid, action: 'pick' },
      { oid: a!.oid, action: 'pick' },
      { oid: b!.oid, action: 'pick' },
    ]);
    const after = demoHistory({ skip: 0, limit: 5, refs: [] }, DEMO_COMMIT_LAB_PATH).commits;
    expect(after[0]?.oid).toBe(head);
    expect(after.map((commit) => commit.summary).slice(0, 3)).toEqual([
      b!.summary,
      a!.summary,
      c!.summary,
    ]);
    expect(demoRepoAt(DEMO_COMMIT_LAB_PATH).headOid).toBe(head);
    // The main fixture is untouched.
    expect(demoHistory({ skip: 0, limit: 1, refs: [] }).commits[0]?.oid).toBe(demoRepo.headOid);
  });
});
