import { describe, expect, it } from 'bun:test';
import {
  demoAccountRepositoryResponse,
  demoHostingAccounts,
} from '../../apps/desktop/src/core/demo';
import { listAccountRepositories } from '../../packages/core/src/forge/repositories';

describe('saved account repositories', () => {
  for (const account of demoHostingAccounts) {
    it(`finds repositories on later ${account.provider} pages`, async () => {
      const request = async (url: string) => demoAccountRepositoryResponse(url);
      const first = await listAccountRepositories(account, request);
      expect(first.repositories.map((repo) => repo.fullName)).not.toContain(
        'demo/archived-handbook',
      );
      expect(first.next).not.toBeNull();

      const second = await listAccountRepositories(account, request, first.next);
      expect(second.repositories).toContainEqual({
        fullName: 'demo/archived-handbook',
        cloneUrl: `https://${account.host}/demo/archived-handbook.git`,
      });
      expect(second.next).toBeNull();
    });
  }

  it('rejects a pagination link to an unexpected origin', async () => {
    await expect(
      listAccountRepositories({ host: 'github.com', provider: 'github' }, async () => ({
        status: 200,
        body: '[]',
        link: '<https://git.example.test/user/repos?page=2>; rel="next"',
      })),
    ).rejects.toThrow('invalid repository pagination link');
  });

  it('keeps GitLab subgroup paths on the saved host and skips invalid names', async () => {
    const page = await listAccountRepositories(
      { host: 'git.corp.test:8443', provider: 'gitlab-self' },
      async (url) => {
        expect(url).toStartWith('https://git.corp.test:8443/api/v4/projects?');
        return {
          status: 200,
          body: JSON.stringify([
            { path_with_namespace: 'team/subgroup/app' },
            { path_with_namespace: 'team/../app' },
          ]),
        };
      },
    );
    expect(page.repositories).toEqual([
      {
        fullName: 'team/subgroup/app',
        cloneUrl: 'https://git.corp.test:8443/team/subgroup/app.git',
      },
    ]);
  });
});
