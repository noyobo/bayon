import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gitSummary } from '../../apps/desktop/src/app/gitSummary';
import { demoGitInstall } from '../../apps/desktop/src/core/demo';
import { SETTING_SEARCH_ITEMS } from '../../apps/desktop/src/features/settings/settingsSearch';

const root = join(import.meta.dir, '../..');

describe('git install card', () => {
  it('demo mode shows a git that can run hooks', () => {
    const install = demoGitInstall();
    expect(install.message).toBeNull();
    expect(install.path).toBe('/usr/bin/git');
    expect(install.version).toBe('git version 2.39.5');
  });

  it('distinguishes missing Git, an old Git and a usable environment', () => {
    expect(demoGitInstall('missing').path).toBeNull();
    expect(demoGitInstall('missing').message).toContain('2.36');
    expect(demoGitInstall('old').version).toBe('git version 2.35.0');
    expect(demoGitInstall('old').message).toContain('2.36');
    expect(demoGitInstall().cliPath).toBe('/usr/local/bin/bayon');
  });

  it('reports first-launch problems without treating an opted-out CLI as an error', () => {
    const git = demoGitInstall();
    expect(gitSummary(git, true, git.cliPath).warning).toBe(false);
    expect(gitSummary(git, false, git.cliPath).description).toContain('email');
    expect(gitSummary(git, true, null).description).toContain('Another bayon');
    const noCli = { ...git, cliPath: null };
    expect(gitSummary(noCli, true, null).warning).toBe(false);
    expect(gitSummary(noCli, true, git.cliPath).description).toContain('PATH');
    expect(gitSummary(demoGitInstall('missing'), true, null).warning).toBe(true);
  });

  it('is searchable and allows rechecking the environment', () => {
    expect(SETTING_SEARCH_ITEMS.find((item) => item.id === 'git-install')).toMatchObject({
      section: 'git',
      title: 'Git',
    });

    const src = readFileSync(
      join(root, 'apps/desktop/src/features/settings/SettingsDialog.tsx'),
      'utf8',
    );
    const card = src.slice(
      src.indexOf('function GitInstallCard'),
      src.indexOf('function CliToolCard'),
    );
    expect(card).toContain('settingId="git-install"');
    expect(card).toContain('install.path');
    expect(card).toContain('install.version');
    expect(card).toContain('install.message');
    expect(card).toContain('Check again');
  });
});
