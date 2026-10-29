import { describe, expect, it } from 'bun:test';
import {
  DELETE_FAILURE_REASON,
  deleteFailure,
  deleteFailureHeadline,
  deleteFailureKind,
} from '../../packages/core/src/git/deleteFailure';

const GITLAB_PROTECTED = `push failed: ! [remote rejected] refs/heads/master (pre-receive hook declined)
remote: GitLab: You can only delete protected branches using the web interface.`;

const GITHUB_PROTECTED = `remote: error: GH006: Protected branch update failed for refs/heads/main.
remote: error: Cannot delete this protected branch.`;

describe('deleteFailureKind', () => {
  it('maps a GitLab protected-branch rejection', () => {
    expect(deleteFailureKind(GITLAB_PROTECTED)).toBe('protected_branch');
  });

  it('maps a GitHub protected-branch rejection', () => {
    expect(deleteFailureKind(GITHUB_PROTECTED)).toBe('protected_branch');
  });

  it('maps the engine refuse message for unmerged locals', () => {
    expect(
      deleteFailureKind("branch 'ai-dev' is not fully merged — use force delete if you're sure"),
    ).toBe('not_fully_merged');
  });

  it('maps credential failures', () => {
    expect(
      deleteFailureKind("fatal: Authentication failed for 'https://example.com/repo.git/'"),
    ).toBe('auth_denied');
    expect(deleteFailureKind('remote: HTTP Basic: Access denied')).toBe('auth_denied');
  });

  it('maps a stale remote ref', () => {
    expect(deleteFailureKind("error: unable to delete 'gone': remote ref does not exist")).toBe(
      'remote_missing',
    );
  });

  it('maps a bare pre-receive rejection to server_rejected, not protected', () => {
    expect(
      deleteFailureKind('! [remote rejected] refs/heads/topic (pre-receive hook declined)'),
    ).toBe('server_rejected');
  });

  it('keeps local-only refusals as other', () => {
    expect(deleteFailureKind("Cannot delete 'main' while it is checked out")).toBe('other');
  });
});

describe('deleteFailure', () => {
  it('gives the protected branch a web-interface instruction', () => {
    const failure = deleteFailure(new Error(GITLAB_PROTECTED));
    expect(failure.kind).toBe('protected_branch');
    expect(failure.reason).toBe(DELETE_FAILURE_REASON.protected_branch);
    expect(failure.reason).toContain('web interface');
    expect(failure.details).toContain('pre-receive hook declined');
  });

  it('keeps the raw server text for Copy details', () => {
    const failure = deleteFailure({ message: GITHUB_PROTECTED });
    expect(failure.details).toBe(GITHUB_PROTECTED);
  });

  it('falls back to the first meaningful line for unknown failures', () => {
    const failure = deleteFailure(new Error("Cannot delete 'main' while it is checked out"));
    expect(failure.kind).toBe('other');
    expect(failure.reason).toBe("Cannot delete 'main' while it is checked out");
  });

  it('survives a thrown string', () => {
    expect(deleteFailure('permission denied').kind).toBe('auth_denied');
  });
});

describe('deleteFailureHeadline', () => {
  it('drops the transport prefix and the remote: prefix', () => {
    expect(deleteFailureHeadline('push failed: \nremote: something went wrong')).toBe(
      'something went wrong',
    );
  });

  it('truncates very long lines', () => {
    const headline = deleteFailureHeadline('x'.repeat(400));
    expect(headline.length).toBe(118);
    expect(headline.endsWith('…')).toBe(true);
  });

  it('never returns an empty reason', () => {
    expect(deleteFailureHeadline('   \n  ')).toBe(DELETE_FAILURE_REASON.other);
  });
});
