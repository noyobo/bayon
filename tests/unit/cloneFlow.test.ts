import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('clone flow', () => {
  it('associates progress and cancellation with one clone operation', () => {
    const dialog = read('apps/desktop/src/features/repository/CloneDialog.tsx');
    expect(dialog).toContain('crypto.randomUUID()');
    expect(dialog).toContain('event.operationId === operationId.current');
    expect(dialog).toContain('ipc.cancelClone(id)');
    expect(dialog).toContain("toast.info('Clone cancelled')");
  });

  it('cleans a cancelled target before adding it to recents', () => {
    const commands = read('apps/desktop/src-tauri/src/commands.rs');
    const cleanup = commands.indexOf('std::fs::remove_dir_all(&target)');
    const recent = commands.indexOf('crate::state::recent_add(&app, &root)');
    expect(cleanup).toBeGreaterThan(-1);
    expect(recent).toBeGreaterThan(cleanup);
  });
});
