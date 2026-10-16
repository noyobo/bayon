import { afterEach, describe, expect, it } from 'bun:test';
import {
  demoConflictFile,
  demoConflicts,
  demoExternalConflictChange,
  demoResolveConflictChecked,
  seedDemoConflicts,
} from '@/core/demo';
import { externalConflictState } from '@/features/conflicts/externalConflict';

describe('external conflict updates', () => {
  it('loads the initial snapshot and follows external edits without a draft', () => {
    expect(externalConflictState(null, 'markers', true, false)).toBe('reload');
    expect(externalConflictState('markers', 'external result', true, false)).toBe('reload');
  });

  it('preserves picks and hand edits when disk content changes', () => {
    expect(externalConflictState('markers', 'external result', true, true)).toBe('changed');
    expect(externalConflictState('markers', 'markers', true, true)).toBe('unchanged');
  });

  it('recognizes an external index resolution even when content is unchanged', () => {
    expect(externalConflictState('result', 'result', false, true)).toBe('resolved');
    expect(externalConflictState(null, '', false, false)).toBe('resolved');
  });
});

describe('external conflict demo', () => {
  afterEach(() => seedDemoConflicts());

  it('changes disk content independently of the conflict index and rejects a stale save', () => {
    seedDemoConflicts();
    const file = demoConflicts()[0];
    const original = demoConflictFile(file);
    demoExternalConflictChange(file, 'edit');
    const external = demoConflictFile(file);
    expect(external).not.toBe(original);
    expect(external).toContain('<<<<<<<');
    expect(demoConflicts()).toContain(file);
    expect(() => demoResolveConflictChecked(file, 'stale draft', original)).toThrow();
    expect(demoConflictFile(file)).toBe(external);
    expect(demoConflicts()).toContain(file);
  });

  it('clears markers without staging, then resolves externally without losing the disk result', () => {
    seedDemoConflicts();
    const file = demoConflicts()[0];
    demoExternalConflictChange(file, 'clear');
    const external = demoConflictFile(file);
    expect(external.length).toBeGreaterThan(0);
    expect(external).not.toContain('<<<<<<<');
    expect(demoConflicts()).toContain(file);
    demoExternalConflictChange(file, 'resolve');
    expect(demoConflicts()).not.toContain(file);
    const resolved = demoConflictFile(file);
    expect(resolved.length).toBeGreaterThan(0);
    expect(() => demoResolveConflictChecked(file, 'stale draft', resolved)).toThrow();
    expect(demoConflictFile(file)).toBe(resolved);
  });

  it('accepts the current snapshot and can resolve to an empty file', () => {
    seedDemoConflicts();
    const file = demoConflicts()[0];
    demoResolveConflictChecked(file, '', demoConflictFile(file));
    expect(demoConflictFile(file)).toBe('');
    expect(demoConflicts()).not.toContain(file);
  });
});
