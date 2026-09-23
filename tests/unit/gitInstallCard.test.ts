import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it('is searchable and has no actions', () => {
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
    expect(card).not.toContain('<Button');
  });
});
