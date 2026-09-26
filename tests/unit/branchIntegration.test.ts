import { describe, expect, it, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serializeNetworkOperation } from '../../apps/desktop/src/features/repository/networkOperation';
import { mergeOperation } from '../../apps/desktop/src/features/repository/operations';

const toasts: string[] = [];

mock.module('sonner', () => ({
  toast: {
    info: (message: string) => {
      toasts.push(`info:${message}`);
    },
    success: (message: string) => {
      toasts.push(`success:${message}`);
    },
    error: (message: string) => {
      toasts.push(`error:${message}`);
    },
    warning: (message: string) => {
      toasts.push(`warning:${message}`);
    },
    message: (message: string) => {
      toasts.push(`message:${message}`);
    },
  },
}));

const root = join(__dirname, '../..');

describe('branch integration', () => {
  it('does not report success when the repository is already busy', async () => {
    toasts.length = 0;
    let release!: () => void;
    const held = serializeNetworkOperation(
      '/repos/busy',
      'Fetch',
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    await mergeOperation(
      { path: '/repos/busy', branches: [], remotes: [], source: 'test' },
      'main',
      true,
    );
    expect(toasts.some((line) => line.startsWith('success:'))).toBe(false);
    expect(toasts).toContain('info:Fetch is already in progress');
    release();
    await held;
  });

  it('shares push recovery with sync and leaves the default-branch guard in the menu', () => {
    const ops = readFileSync(
      join(root, 'apps/desktop/src/features/repository/operations.ts'),
      'utf8',
    );
    const pushAt = ops.indexOf('export async function pushOperation');
    const syncAt = ops.indexOf('export async function syncOperation');
    const mergeAt = ops.indexOf('export function mergeOperation');
    expect(ops.slice(pushAt, syncAt)).toContain('await completePush(');
    const sync = ops.slice(syncAt, mergeAt);
    expect(sync.indexOf("status === 'conflicts'")).toBeLessThan(
      sync.indexOf('await completePush('),
    );
    expect(sync).toContain('await completePush(');

    const menu = readFileSync(join(root, 'apps/desktop/src/features/menu/menuHandler.ts'), 'utf8');
    const update = menu.slice(
      menu.indexOf("case 'update-from-default'"),
      menu.indexOf("case 'compare-to-branch'"),
    );
    expect(update.indexOf('repo.headBranch === name')).toBeLessThan(
      update.indexOf('mergeOperation'),
    );
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    expect(palette).not.toContain('runGraphOp');
  });
});
