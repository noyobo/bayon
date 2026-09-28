import { describe, expect, it } from 'bun:test';
import {
  cleanTreeActionLabel,
  cleanTreeNext,
} from '../../apps/desktop/src/features/commit/cleanTreeNext';

describe('cleanTreeNext', () => {
  it('picks publish, pull, push, or nothing from upstream and ahead/behind', () => {
    expect(cleanTreeNext({ hasUpstream: false, ahead: 0, behind: 0 })).toEqual({
      action: 'publish',
      note: null,
    });
    expect(cleanTreeNext({ hasUpstream: true, ahead: 0, behind: 4 })).toEqual({
      action: 'pull',
      note: null,
    });
    expect(cleanTreeNext({ hasUpstream: true, ahead: 3, behind: 0 })).toEqual({
      action: 'push',
      note: null,
    });
    expect(cleanTreeNext({ hasUpstream: true, ahead: 0, behind: 0 })).toEqual({
      action: null,
      note: null,
    });
    const diverged = cleanTreeNext({ hasUpstream: true, ahead: 3, behind: 2 });
    expect(diverged.action).toBe('pull');
    expect(diverged.note).toContain('diverged');
    expect(cleanTreeActionLabel('publish')).toBe('Publish');
    expect(cleanTreeActionLabel('pull')).toBe('Pull');
    expect(cleanTreeActionLabel('push')).toBe('Push');
  });
});
