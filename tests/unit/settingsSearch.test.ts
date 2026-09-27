import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  filterSettings,
  firstSettingsHit,
  highlightSettingsQuery,
  SETTING_SEARCH_ITEMS,
  SETTINGS_SHORTCUTS,
  type SettingsSectionMeta,
} from '../../apps/desktop/src/features/settings/settingsSearch';

const root = join(import.meta.dir, '../..');

const SECTIONS: SettingsSectionMeta[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Theme, chrome, accent color, graph authors, zoom, and motion',
  },
  {
    id: 'general',
    label: 'General',
    description: 'Commit box, sound, the bayon command, and the diagnostic log',
  },
  {
    id: 'git',
    label: 'Git',
    description:
      'Identity, profiles, fetch, pull requests, clone folder, and the git used for hooks',
  },
  { id: 'integrations', label: 'Integrations', description: 'External editor and shell' },
  {
    id: 'accounts',
    label: 'Authentication',
    description:
      'https:// remotes use accounts · git@ remotes use SSH keys · map a self-hosted host without a token',
  },
  { id: 'ai', label: 'AI Assistant', description: 'Provider, connection and message style' },
  { id: 'shortcuts', label: 'Shortcuts', description: 'Keyboard reference' },
];

describe('settings shortcuts', () => {
  it('matches the keys the repository page binds', () => {
    const rows = new Map(SETTINGS_SHORTCUTS);
    expect(rows.get('Command palette')).toEqual(['mod', 'K']);
    expect(rows.get('Push')).toEqual(['mod', 'P']);
    expect([...rows.keys()].some((label) => label.includes('back to the graph'))).toBe(false);
  });
});

describe('settings search', () => {
  it('shows everything when the query is empty', () => {
    const filter = filterSettings('', SECTIONS);
    expect(filter.terms).toEqual([]);
    expect(filter.showSection('git')).toBe(true);
    expect(filter.showCard('ssh')).toBe(true);
    expect(filter.showShortcut('Command palette')).toBe(true);
  });

  it('keeps matching cards and drops the rest', () => {
    const filter = filterSettings('zoom', SECTIONS);
    expect(filter.showCard('zoom')).toBe(true);
    expect(filter.showCard('theme')).toBe(false);
    expect(filter.showSection('appearance')).toBe(true);
    expect(filter.showSection('git')).toBe(false);
    expect(filter.showSection('shortcuts')).toBe(true);
    expect(filter.showShortcut('Zoom in / out / reset')).toBe(true);
    expect(filter.showShortcut('Command palette')).toBe(false);
  });

  it('shows every card in a section when the section label matches', () => {
    const filter = filterSettings('git', SECTIONS);
    expect(filter.showSection('git')).toBe(true);
    expect(filter.showCard('auto-fetch')).toBe(true);
    expect(filter.showCard('identity')).toBe(true);
    expect(filter.showCard('theme')).toBe(false);
  });

  it('is case-insensitive and requires every term', () => {
    expect(filterSettings('SSH', SECTIONS).showCard('ssh')).toBe(true);
    expect(filterSettings('zoom git', SECTIONS).showCard('zoom')).toBe(false);
    expect(filterSettings('  ', SECTIONS).showCard('zoom')).toBe(true);
  });

  it('highlights the longest match first', () => {
    expect(highlightSettingsQuery('Color Theme', ['theme'])).toEqual([
      { text: 'Color ', hit: false },
      { text: 'Theme', hit: true },
    ]);
    expect(highlightSettingsQuery('gitlab git', ['git', 'gitlab'])).toEqual([
      { text: 'gitlab', hit: true },
      { text: ' ', hit: false },
      { text: 'git', hit: true },
    ]);
    expect(highlightSettingsQuery('Zoom', [])).toEqual([{ text: 'Zoom', hit: false }]);
  });

  it('picks the first catalog card a query would show', () => {
    expect(firstSettingsHit(filterSettings('', SECTIONS), SECTIONS)).toBeNull();
    expect(firstSettingsHit(filterSettings('zoom', SECTIONS), SECTIONS)).toBe('zoom');
    expect(firstSettingsHit(filterSettings('git', SECTIONS), SECTIONS)).toBe('identity');
    expect(firstSettingsHit(filterSettings('ssh', SECTIONS), SECTIONS)).toBe('ssh');
    expect(firstSettingsHit(filterSettings('xyzzy', SECTIONS), SECTIONS)).toBeNull();
  });

  it('wires every catalog id onto a SettingCard', () => {
    const dialog = readFileSync(
      join(root, 'apps/desktop/src/features/settings/SettingsDialog.tsx'),
      'utf8',
    );
    const accounts = readFileSync(
      join(root, 'apps/desktop/src/features/settings/AccountsTab.tsx'),
      'utf8',
    );
    const card = readFileSync(
      join(root, 'apps/desktop/src/features/settings/SettingCard.tsx'),
      'utf8',
    );
    const source = `${dialog}\n${accounts}`;
    expect(dialog).toContain('placeholder="Search settings"');
    expect(dialog).toContain('aria-label="Search settings"');
    expect(dialog).toContain("e.key !== 'Enter'");
    expect(dialog).toContain('firstSettingsHit');
    expect(dialog).toContain('scrollAndFlash');
    expect(dialog).toContain('targetFullyVisible');
    expect(dialog).toContain('animate-locate');
    expect(card).toContain('data-setting-id={settingId}');
    for (const item of SETTING_SEARCH_ITEMS) {
      expect(source).toContain(`settingId="${item.id}"`);
    }
  });
});
