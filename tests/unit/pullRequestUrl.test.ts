import { describe, expect, it } from 'bun:test';
import { pullRequestUrl } from '@angkorgit/core';

describe('pullRequestUrl', () => {
  it('builds a GitHub compare URL from an https remote', () => {
    expect(pullRequestUrl('https://github.com/cheat2001/angkorgit.git', 'feature/test1')).toBe(
      'https://github.com/cheat2001/angkorgit/compare/feature%2Ftest1?expand=1',
    );
  });

  it('builds a GitHub compare URL from an scp-style remote', () => {
    expect(pullRequestUrl('git@github.com:cheat2001/angkorgit.git', 'main')).toBe(
      'https://github.com/cheat2001/angkorgit/compare/main?expand=1',
    );
  });

  it('builds a merge request URL for self-hosted GitLab', () => {
    expect(pullRequestUrl('https://gitlab.example.com/team/api.git', 'fix/login')).toBe(
      'https://gitlab.example.com/team/api/-/merge_requests/new?merge_request%5Bsource_branch%5D=fix%2Flogin',
    );
  });

  it('builds a Bitbucket pull request URL', () => {
    expect(pullRequestUrl('git@bitbucket.org:team/repo.git', 'dev')).toBe(
      'https://bitbucket.org/team/repo/pull-requests/new?source=dev',
    );
  });

  it('handles ssh:// remotes with a user', () => {
    expect(pullRequestUrl('ssh://git@github.com/o/r', 'b')).toBe(
      'https://github.com/o/r/compare/b?expand=1',
    );
  });

  it('keeps a non-standard https port in the link', () => {
    expect(pullRequestUrl('https://gitlab.example.com:8443/team/api.git', 'dev')).toBe(
      'https://gitlab.example.com:8443/team/api/-/merge_requests/new?merge_request%5Bsource_branch%5D=dev',
    );
  });

  it('preserves plain http for LAN remotes', () => {
    expect(pullRequestUrl('http://gitlab.internal/team/api.git', 'dev')).toBe(
      'http://gitlab.internal/team/api/-/merge_requests/new?merge_request%5Bsource_branch%5D=dev',
    );
  });

  it('uses the Bitbucket Server shape for /scm/ clone paths', () => {
    expect(pullRequestUrl('https://bitbucket.company.com/scm/proj/repo.git', 'dev')).toBe(
      'https://bitbucket.company.com/projects/PROJ/repos/repo/pull-requests?create&sourceBranch=refs%2Fheads%2Fdev',
    );
  });

  it('drops the ssh port instead of leaking it into the web link', () => {
    expect(pullRequestUrl('ssh://git@github.com:7999/o/r.git', 'b')).toBe(
      'https://github.com/o/r/compare/b?expand=1',
    );
  });

  it('strips .git even behind a trailing slash', () => {
    expect(pullRequestUrl('https://github.com/o/r.git/', 'b')).toBe(
      'https://github.com/o/r/compare/b?expand=1',
    );
  });

  it('treats an unrecognized host as GitLab instead of dropping the link', () => {
    expect(
      pullRequestUrl('ssh://git@registry.code.example.com:10023/group/project.git', 'feat/x'),
    ).toBe(
      'https://registry.code.example.com/group/project/-/merge_requests/new?merge_request%5Bsource_branch%5D=feat%2Fx',
    );
  });

  it('returns null for unparseable urls', () => {
    expect(pullRequestUrl('/local/path/repo', 'main')).toBeNull();
    expect(pullRequestUrl('https://github.com/o/r.git', '')).toBeNull();
    expect(pullRequestUrl('https://bitbucket.company.com/other/path.git', 'main')).toBeNull();
  });
});
