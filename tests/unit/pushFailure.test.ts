import { describe, expect, it } from 'bun:test';
import { pushFailure } from '../../packages/core/src/git/pushFailure';

describe('push failure guidance', () => {
  it('does not mistake a generic hook rejection for branch protection', () => {
    const message = '! [rejected] refs/heads/main (pre-receive hook declined)';
    const failure = pushFailure({ message }, 'upstream', 'main');
    expect(failure.title).toBe('Server rejected the push to upstream/main');
    expect(failure.description).not.toContain('protected');
    expect(failure.details).toBe(message);
  });

  it('uses the rejected branch rather than HEAD and explains branch protection', () => {
    const failure = pushFailure(
      { message: '! [rejected] refs/heads/release/v2 (protected branch hook declined)' },
      'upstream',
      'main',
    );
    expect(failure.title).toBe('Branch protection rejected the push to upstream/release/v2');
    expect(failure.description).toContain('pull request');
    expect(failure.description).not.toContain('Force push');
  });

  it('does not assume every protected-branch check failure prohibits direct pushes', () => {
    const failure = pushFailure(
      'GH006: Protected branch update failed\nRequired status check is expected.',
      'origin',
      'main',
    );
    expect(failure.kind).toBe('protected_branch');
    expect(failure.title).toBe('Branch protection rejected the push to origin/main');
    expect(failure.description).not.toContain('another branch');
  });

  it('recognizes the remote explanation accompanying a generic rejection', () => {
    const failure = pushFailure(
      {
        message:
          '! [rejected] refs/heads/main (pre-receive hook declined)\nRemote response:\nGH013: Repository rule violations found\nChanges must be made through a pull request.',
      },
      'origin',
      'main',
    );
    expect(failure.title).toBe('Cannot push directly to origin/main');
  });

  it('does not treat every repository rule violation as a ban on direct pushes', () => {
    const failure = pushFailure(
      'GH013: Repository rule violations found\nCommits must have verified signatures.',
      'origin',
      'main',
    );
    expect(failure.title).toBe('Repository rules rejected the push to origin/main');
    expect(failure.description).not.toContain('another branch');
  });

  it('does not attribute a rejected tag or multiple refs to the current branch', () => {
    expect(pushFailure('! [rejected] refs/tags/v1 (already exists)', 'origin', 'main').title).toBe(
      'Server rejected the push to origin',
    );
    expect(
      pushFailure(
        '! [rejected] refs/heads/main (hook declined)\n! [rejected] refs/tags/v1 (hook declined)',
        'upstream',
        'main',
      ).title,
    ).toBe('Server rejected the push to upstream');
  });

  it('explains a push containing both a branch and tags without guessing the hook policy', () => {
    const message =
      '! [rejected] refs/heads/v5 (pre-receive hook declined)\n' +
      '! [rejected] refs/tags/plugin@3.0.5 (pre-receive hook declined)';
    const failure = pushFailure(message, 'upstream', 'v5');
    expect(failure.title).toBe('Server rejected the push to upstream');
    expect(failure.description).toContain('all local tags');
    expect(failure.description).toContain('ordinary Push');
    expect(failure.description).not.toContain('protected');
    expect(failure.details).toBe(message);
  });

  it('keeps other failure explanations and handles thrown strings', () => {
    expect(
      pushFailure({ code: 'auth', message: 'Token expired' }, 'origin', 'main').description,
    ).toBe('Token expired');
    expect(pushFailure('Connection refused', 'origin', 'main').details).toBe('Connection refused');
    expect(pushFailure(null, 'origin').title).toBe('Push failed');
  });
});
