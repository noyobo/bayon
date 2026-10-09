import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (rel: string) => readFileSync(join(__dirname, '../../apps/desktop/src', rel), 'utf8');

describe('force push confirm', () => {
  it('asks before an explicit force push, then still pushes with force', () => {
    const ops = src('features/repository/operations.ts');
    const ask = ops.indexOf('forcePushConfirmDialog');
    const run = ops.indexOf('runRepositoryNetworkOperation(path, label');
    expect(ask).toBeGreaterThan(-1);
    expect(run).toBeGreaterThan(ask);
    expect(ops).toContain('if (!ok) return;');
    expect(ops).toContain('ipc.push(path, remote, force, tags, setUpstream, branch, source)');
    const onForce = ops.indexOf('onForce:');
    const recovery = ops.slice(onForce, ops.indexOf('onRebase:'));
    expect(recovery).toContain('ipc.push(path, remote, true');
    expect(recovery).not.toContain('forcePushConfirmDialog');
  });

  it('fetch refreshes the overwrite list and does not push', () => {
    const ops = src('features/repository/operations.ts');
    const fetch = ops.slice(
      ops.indexOf('function fetchForForcePush'),
      ops.indexOf('export async function pushOperation'),
    );
    expect(fetch).toContain('ipc.fetch');
    expect(fetch).toContain('forcePushPicture');
    expect(fetch).not.toContain('ipc.push');
    const picture = ops.slice(
      ops.indexOf('function forcePushPicture'),
      ops.indexOf('async function fetchForForcePush'),
    );
    expect(picture).toContain('commitsUpstreamNotHead');
  });

  it('the dialog offers Fetch and Force push and blocks dismiss while fetching', () => {
    const content = src('components/forcePushConfirm.tsx');
    expect(content).toContain('Force push');
    expect(content).toContain('Fetch');
    expect(content).toContain('variant="danger"');
    expect(content).toContain('aria-label={`Fetch ${remote}`}');
    expect(content).toContain('if (!pending) onOpenChange(next)');
    expect(content).toContain('disabled={pending}');
    expect(content).not.toContain('ipc.push');
  });

  it('mounts the host off the toolbar boot path', () => {
    expect(src('app/overlays.tsx')).toContain('<ForcePushHost />');
    expect(src('components/Toolbar.tsx')).not.toContain('forcePushConfirm');
    expect(src('components/CommandPalette.tsx')).not.toContain('forcePushConfirm');
    expect(src('components/Toolbar.tsx')).toContain("label: 'Push (force)'");
    expect(src('components/CommandPalette.tsx')).toContain("label: 'Push (force)'");
  });
});
