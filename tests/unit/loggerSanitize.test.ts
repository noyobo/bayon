import { describe, expect, it } from 'bun:test';
import { cmdLogMeta, redactLogString, sanitizeMeta } from '../../apps/desktop/src/core/logger';

describe('sanitizeMeta (#136)', () => {
  it('redacts exact sensitive keys and leaves author alone', () => {
    const out = sanitizeMeta({
      password: 'secret123',
      token: 'ghp_aaaa',
      content: 'fn main() {}',
      apiKey: 'xyz',
      author: 'Ada',
      authorized: true,
    });
    expect(out?.password).toBe('[REDACTED]');
    expect(out?.token).toBe('[REDACTED]');
    expect(out?.content).toBe('[REDACTED]');
    expect(out?.apiKey).toBe('[REDACTED]');
    expect(out?.author).toBe('Ada');
    expect(out?.authorized).toBe(true);
  });

  it('replaces absolute path with repo basename', () => {
    const out = sanitizeMeta({
      path: '/Users/demo/projects/angkorgit',
      oid: 'deadbeef',
    });
    expect(out?.repo).toBe('angkorgit');
    expect(out?.path).toBeUndefined();
    expect(out?.oid).toBe('deadbeef');
  });
});

describe('cmdLogMeta (#136)', () => {
  it('logs only status, duration, repo, and relative file — no args payload', () => {
    const out = cmdLogMeta(
      {
        path: '/home/u/my-repo',
        file: 'src/a.ts',
        content: 'export const x = 1;',
        password: 'nope',
      },
      { status: 'ok', duration: 12 },
    );
    expect(out).toEqual({
      status: 'ok',
      duration: 12,
      repo: 'my-repo',
      file: 'src/a.ts',
    });
    expect(out).not.toHaveProperty('content');
    expect(out).not.toHaveProperty('password');
    expect(out).not.toHaveProperty('args');
  });

  it('includes scrubbed error on failure', () => {
    const out = cmdLogMeta(
      { path: '/Users/demo/angkorgit' },
      { status: 'error', duration: 3, error: 'Bearer ghp_ABCDEFG123 refused' },
    );
    expect(out.status).toBe('error');
    expect(out.repo).toBe('angkorgit');
    expect(out.error).toContain('Bearer [REDACTED]');
    expect(out.error).not.toContain('ABCDEFG123');
  });
});

describe('redactLogString (#136)', () => {
  it('scrubs Bearer and token prefixes', () => {
    const out = redactLogString('auth Bearer ghp_ABCDEFG123 and glpat-xyz99 done');
    expect(out).toContain('Bearer [REDACTED]');
    expect(out).not.toContain('ABCDEFG123');
    expect(out).not.toContain('xyz99');
  });

  it('scrubs URL userinfo', () => {
    const out = redactLogString('clone https://user:secret123@github.com/org/repo.git');
    expect(out).toContain('https://***@github.com/org/repo.git');
    expect(out).not.toContain('secret123');
  });

  it('truncates long strings', () => {
    const out = redactLogString('x'.repeat(2100));
    expect(out.endsWith('…')).toBe(true);
    expect([...out].length).toBeLessThanOrEqual(2049);
  });
});
