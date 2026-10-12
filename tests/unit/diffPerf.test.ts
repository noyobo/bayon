import { describe, expect, it } from 'bun:test';
import { sanitizeMeta } from '../../apps/desktop/src/core/logger';
import { diffPerfSubject } from '../../apps/desktop/src/features/diff/diffPerf';
import { fileViewSessionKey } from '../../apps/desktop/src/features/file-view/fileViewContext';

describe('diff performance identity', () => {
  it('correlates a revision without recording the absolute repository path', () => {
    const oid = 'db2c5132856e564265d08287af4451250adc71ba';
    const readingKey = fileViewSessionKey('/Users/private/lynx-miniapp-framework', 'diff', {
      path: 'bun.lock',
      oid,
    });
    const meta = sanitizeMeta(diffPerfSubject(readingKey, 'bun.lock'));
    expect(meta).toMatchObject({
      repo: 'lynx-miniapp-framework',
      view: 'diff',
      file: 'bun.lock',
      oid,
    });
    expect(meta).not.toHaveProperty('path');
    expect(JSON.stringify(meta)).not.toContain('/Users/private');
  });

  it('keeps a file measurement when the reading identity is missing or legacy', () => {
    expect(diffPerfSubject(undefined, 'bun.lock')).toEqual({ file: 'bun.lock' });
    expect(diffPerfSubject('legacy', 'bun.lock')).toEqual({ file: 'bun.lock' });
  });
});
