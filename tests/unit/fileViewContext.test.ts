import { describe, expect, it } from 'bun:test';
import {
  diffViewChrome,
  diffViewContext,
  fileViewSessionKey,
} from '../../apps/desktop/src/features/file-view/fileViewContext';
import { createViewSession } from '../../apps/desktop/src/features/file-view/viewSession';

describe('file view context', () => {
  it('enables working chrome only for an uncommitted Diff target', () => {
    const target = { path: 'src/example.ts' };
    expect(diffViewContext('repo', 'diff', target).purpose).toBe('working');
    expect(diffViewContext('repo', 'diff', { ...target, staged: true }).purpose).toBe('working');
    for (const view of ['history', 'multi'] as const) {
      expect(diffViewContext('repo', view, target).purpose).toBe('review');
    }
    for (const revision of [{ oid: 'commit' }, { fromOid: 'base' }, { toOid: 'tip' }]) {
      expect(diffViewContext('repo', 'diff', { ...target, ...revision }).purpose).toBe('review');
    }
  });

  it('hides the change bar and selection while whitespace is ignored', () => {
    expect(diffViewChrome('working', false).showChangeBar).toBe(true);
    for (const mode of [true]) {
      expect(diffViewChrome('working', mode).showChangeBar).toBe(false);
      expect(diffViewChrome('working', mode).staging).toBe(false);
    }
    expect(diffViewChrome('working', false).staging).toBe(true);
    expect(diffViewChrome('review', false).showChangeBar).toBe(false);
  });

  it('isolates repositories, views, files, revisions, staging areas and scroll panes', () => {
    const target = { path: 'file', oid: 'commit' };
    const key = fileViewSessionKey('repo', 'diff', target);
    const others = [
      fileViewSessionKey('other-repo', 'diff', target),
      fileViewSessionKey('repo', 'history', target),
      fileViewSessionKey('repo', 'diff', { ...target, path: 'other-file' }),
      fileViewSessionKey('repo', 'diff', { ...target, oid: 'other-commit' }),
      fileViewSessionKey('repo', 'diff', { ...target, fromOid: 'base' }),
      fileViewSessionKey('repo', 'diff', { ...target, toOid: 'tip' }),
      fileViewSessionKey('repo', 'diff', { ...target, staged: true }),
      fileViewSessionKey('repo', 'diff', target, 'code'),
    ];
    expect(new Set([key, ...others]).size).toBe(others.length + 1);
    expect(diffViewContext('repo', 'diff', target).readingKey).toBe(key);
  });
});

describe('bounded view sessions', () => {
  it('evicts the oldest write while retaining a recently updated entry', () => {
    const session = createViewSession<number>();
    for (let index = 0; index < 100; index++) session.set(String(index), index);
    session.set('0', 200);
    session.set('100', 100);
    expect(session.get('0')).toBe(200);
    expect(session.has('1')).toBe(false);
    expect(session.get('2')).toBe(2);
    expect(session.get('100')).toBe(100);
  });

  it('keeps independent reading-state families separate', () => {
    const first = createViewSession<number>();
    const second = createViewSession<number>();
    first.set('file', 20);
    expect(second.has('file')).toBe(false);
  });
});
