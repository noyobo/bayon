import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cmdLogMeta,
  redactLogString,
  sanitizeMeta,
  stringifyLogValue,
} from '../../apps/desktop/src/core/logger';
import { expectOrder } from '../sourceOrder';

const root = join(import.meta.dir, '../..');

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
  it('correlates revisions using only hexadecimal object ids', () => {
    const oid = 'db2c5132856e564265d08287af4451250adc71ba';
    expect(
      cmdLogMeta({ oid, rev: oid, fromOid: 'ed8e5664', toOid: oid }, { status: 'ok', duration: 1 }),
    ).toMatchObject({ oid, rev: oid, fromOid: 'ed8e5664', toOid: oid });
    const meta = cmdLogMeta(
      { oid: 'secret text', rev: '/Users/private/file', content: 'payload' },
      { status: 'ok', duration: 1 },
    );
    expect(meta).toEqual({ status: 'ok', duration: 1 });
  });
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

describe('stringifyLogValue (#141)', () => {
  it('reads message from Tauri invoke payloads instead of [object Object]', () => {
    expect(
      stringifyLogValue({
        code: 'git',
        message: "not a valid reference 'refs/tags/*'; class=Invalid (3)",
      }),
    ).toBe("not a valid reference 'refs/tags/*'; class=Invalid (3)");
    expect(stringifyLogValue(new Error('boom'))).toBe('boom');
    expect(stringifyLogValue('already a string')).toBe('already a string');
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

describe('audit logging toggle (#136)', () => {
  it('defaults on and is a General settings switch', () => {
    const store = readFileSync(join(root, 'apps/desktop/src/features/settings/store.ts'), 'utf8');
    expect(store).toContain('auditLogging: boolean');
    expect(store).toContain('auditLogging: true');
    expect(store).toContain('setAuditLogging: (auditLogging) => {');
    expect(store).toContain('void ipc.logSetEnabled(auditLogging)');
    expect(store).toContain('void ipc.logSetEnabled(state.auditLogging !== false)');

    const settings = readFileSync(
      join(root, 'apps/desktop/src/features/settings/SettingsDialog.tsx'),
      'utf8',
    );
    expect(settings).toContain('title="Audit log"');
    expect(settings).toContain('checked={settings.auditLogging}');
    expect(settings).toContain('onCheckedChange={(v) => settings.setAuditLogging(v === true)}');
    expectOrder(
      settings,
      "visibleSection === 'general'",
      'title="Audit log"',
      "visibleSection === 'git'",
    );

    const logger = readFileSync(join(root, 'apps/desktop/src/core/logger.ts'), 'utf8');
    expect(logger).toContain('export function setFileLoggingEnabled');
    expect(logger).toContain('if (!fileLoggingEnabled) return;');
  });
});
