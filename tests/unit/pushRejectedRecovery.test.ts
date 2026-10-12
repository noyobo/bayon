import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (rel: string) => readFileSync(join(__dirname, '../../apps/desktop/src', rel), 'utf8');

/**
 * The push-rejected recovery is wired across several files. These source asserts
 * pin the seams (the repo has no React render harness) so the guided flow cannot
 * silently regress: rejected push -> detect rewrite -> dialog -> force / rebase.
 */
describe('push-rejected recovery wiring', () => {
  it('finishes handled push failures without rejecting fire-and-forget UI calls', () => {
    const content = src('features/repository/operations.ts');
    const start = content.indexOf("if (code !== 'non_fast_forward'");
    const end = content.indexOf('const { pushRejectedDialog }', start);
    const handledFailure = content.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(handledFailure).toContain('notifyPushFailure(error, remote, targetBranch)');
    expect(handledFailure).toContain('return;');
    expect(handledFailure).not.toContain('throw');
  });

  it('the dialog offers both actions and leads with Force push on a local rewrite', () => {
    const content = src('components/pushRejected.tsx');
    expect(content).toContain('Force push');
    expect(content).toContain('Pull (rebase)');
    // Force push is the destructive/primary action when it is our own rewrite.
    expect(content).toContain('variant="danger"');
    expect(content).toContain('likelyRewrite');
    // Rebase carries a yellow warning tint because it may hit conflicts.
    expect(content).toContain('text-warning');
    // The primary (auto-focused) button flips with likelyRewrite.
    expect(content).toContain('rewrite ? primaryRef : undefined');
    expect(content).toContain('rewrite ? undefined : primaryRef');
    // The clicked action stays in the dialog with a loading spinner; buttons lock.
    expect(content).toContain('<Spinner />');
    expect(content).toContain('disabled={busy}');
  });

  it('the host is mounted app-wide', () => {
    expect(src('app/overlays.tsx')).toContain('<PushRejectedHost />');
  });

  it('uses the same detailed failure guidance for initial pushes and force retries', () => {
    expect(src('features/repository/operations.ts')).toContain(
      'notifyPushFailure(error, remote, targetBranch)',
    );
    const recovery = src('components/pushRejected.tsx');
    expect(recovery).toContain('notifyPushFailure(error, request?.remote');
    expect(recovery).toContain("failure.kind === 'protected_branch'");
    const feedback = src('shared/pushFailure.ts');
    expect(feedback).toContain("label: 'View details'");
    expect(feedback).toContain("import('@/components/confirm')");
    expect(feedback).toContain('details: failure.details');
    expect(src('components/confirm.tsx')).toContain('select-text');
  });

  it('pushOperation recovers only on a non-fast-forward reject, not a forced push', () => {
    const content = src('features/repository/operations.ts');
    expect(content).toContain("code !== 'non_fast_forward'");
    expect(content).toContain('divergedIsLocalRewrite');
    expect(content).toContain('pushRejectedDialog');
    // Force retry and rebase retry both go straight through ipc (no re-locking).
    expect(content).toContain('ipc.push(path, remote, true, tags, setUpstream, branch, source)');
    expect(content).toContain('ipc.pull(path, remote, true, true)');
  });

  it('recovery force and rebase close over the same remote the push selected', () => {
    const content = src('features/repository/operations.ts');
    // Selected once (toolbar / upstream-aware), then captured by both handlers.
    expect(content).toContain(
      'const remote = options.remote ?? defaultRemoteName(branches, remotes, branch);',
    );
    const dialog = content.indexOf('pushRejectedDialog({');
    const onForce = content.indexOf('onForce:', dialog);
    const onRebase = content.indexOf('onRebase:', dialog);
    const forcePush = content.indexOf('ipc.push(path, remote, true', onForce);
    const rebasePull = content.indexOf('ipc.pull(path, remote, true, true)', onRebase);
    expect(dialog).toBeGreaterThan(-1);
    expect(forcePush).toBeGreaterThan(onForce);
    expect(rebasePull).toBeGreaterThan(onRebase);
    // No hard-coded origin inside the recovery callbacks.
    const recoveryBlock = content.slice(dialog, content.indexOf('});', onRebase) + 3);
    expect(recoveryBlock).not.toMatch(/ipc\.(push|pull)\([^)]*'origin'/);
  });

  it('blocks ESC and outside dismiss while a recovery action is pending', () => {
    const content = src('components/pushRejected.tsx');
    expect(content).toContain('if (!busy) onOpenChange(next)');
    expect(content).toContain('disabled={busy}');
  });

  it('exposes a standing Pull (rebase) entry in the toolbar and palette', () => {
    expect(src('components/Toolbar.tsx')).toContain('Pull (rebase)');
    expect(src('components/Toolbar.tsx')).toContain('rebase: true');
    expect(src('components/CommandPalette.tsx')).toContain('Pull (rebase)');
  });

  it('the IPC boundary carries the rebase flag and the detection command', () => {
    const content = src('core/ipc.ts');
    expect(content).toContain('branch_diverged_is_local_rewrite');
    expect(content).toContain(
      "invoke<OpOutcome>('remote_pull', { path, remote, rebase, explicitRemote })",
    );
  });
});
