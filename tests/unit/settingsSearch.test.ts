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
  settingsEscapeClearsFilter,
  settingsMatchIds,
  stepSettingsMatch,
} from '../../apps/desktop/src/features/settings/settingsSearch';

const root = join(import.meta.dir, '../..');

/** settingId then title, including a ternary of string literals. */
function cardTitles(source: string): Array<{ id: string; titles: string[] }> {
  const found: Array<{ id: string; titles: string[] }> = [];
  const re = /settingId="([^"]+)"\s+title=(?:"([^"]+)"|\{([^}]+)\})/g;
  for (const match of source.matchAll(re)) {
    const literal = match[2];
    const expr = match[3];
    const titles = literal ? [literal] : [...expr.matchAll(/'([^']+)'/g)].map((part) => part[1]);
    found.push({ id: match[1], titles });
  }
  return found;
}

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
    id: 'file-types',
    label: 'File Types',
    description: 'Filename patterns and syntax highlighting',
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
    expect(filterSettings('identity for this repository', SECTIONS).showCard('identity')).toBe(
      true,
    );
    expect(filterSettings('global identity', SECTIONS).showCard('identity')).toBe(true);
    expect(filterSettings('zoom', SECTIONS).showCard('not-a-card')).toBe(false);
  });

  it('matches a typo against one word and highlights that word', () => {
    const zom = filterSettings('zom', SECTIONS);
    expect(zom.showCard('zoom')).toBe(true);
    expect(zom.showCard('theme')).toBe(false);
    expect(firstSettingsHit(zom, SECTIONS)).toBe('zoom');
    expect(filterSettings('fech', SECTIONS).showCard('auto-fetch')).toBe(true);
    const appearance = filterSettings('appearnce', SECTIONS);
    expect(appearance.showCard('theme')).toBe(true);
    expect(appearance.showCard('zoom')).toBe(true);
    expect(appearance.showCard('identity')).toBe(false);
    expect(filterSettings('for', SECTIONS).showCard('accent')).toBe(false);
    expect(filterSettings('xyzzy', SECTIONS).showCard('zoom')).toBe(false);
    expect(highlightSettingsQuery('Zoom', ['zom'])).toEqual([{ text: 'Zoom', hit: true }]);
    expect(highlightSettingsQuery('Auto fetch', ['fech'])).toEqual([
      { text: 'Auto ', hit: false },
      { text: 'fetch', hit: true },
    ]);
    expect(highlightSettingsQuery('Appearance', ['appearnce'])).toEqual([
      { text: 'Appearance', hit: true },
    ]);
    expect(highlightSettingsQuery('Accent color', ['for'])).toEqual([
      { text: 'Accent color', hit: false },
    ]);
  });

  it('does not match words that only appear in the card description', () => {
    expect(filterSettings('syntax', SECTIONS).showCard('theme')).toBe(false);
    expect(filterSettings('hairline', SECTIONS).showCard('chrome')).toBe(false);
    expect(filterSettings('teammates', SECTIONS).showCard('auto-fetch')).toBe(false);
  });

  it('clears on Escape only while a filter is typed', () => {
    expect(settingsEscapeClearsFilter('zoom')).toBe(true);
    expect(settingsEscapeClearsFilter('SSH key')).toBe(true);
    expect(settingsEscapeClearsFilter('')).toBe(false);
    expect(settingsEscapeClearsFilter('   ')).toBe(false);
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
    expect(firstSettingsHit(filterSettings(' SSH ', SECTIONS), SECTIONS)).toBe('ssh');
    expect(firstSettingsHit(filterSettings('git ssh', SECTIONS), SECTIONS)).toBe('git-install');
    expect(firstSettingsHit(filterSettings('xyzzy', SECTIONS), SECTIONS)).toBeNull();
  });

  it('walks visible cards from the Enter target and wraps', () => {
    const ssh = settingsMatchIds(filterSettings('ssh', SECTIONS), SECTIONS);
    expect(ssh[0]).toBe('ssh');
    expect(ssh).toContain('git-install');
    expect(ssh).toContain('forge-hosts');
    expect(settingsMatchIds(filterSettings('git', SECTIONS), SECTIONS)[0]).toBe('identity');
    expect(settingsMatchIds(filterSettings('', SECTIONS), SECTIONS)).toEqual([]);
    expect(stepSettingsMatch(['a', 'b', 'c'], null, 1)).toBe('a');
    expect(stepSettingsMatch(['a', 'b', 'c'], null, -1)).toBe('c');
    expect(stepSettingsMatch(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(stepSettingsMatch(['a', 'b', 'c'], 'a', -1)).toBe('c');
  });

  it('finds file associations by mini-program extensions', () => {
    const filter = filterSettings('wxml', SECTIONS);
    expect(filter.showSection('file-types')).toBe(true);
    expect(filter.showCard('file-associations')).toBe(true);
    expect(firstSettingsHit(filter, SECTIONS)).toBe('file-associations');
  });

  it('lists every dialog card title in the catalog', () => {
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
    const fileTypes = readFileSync(
      join(root, 'apps/desktop/src/features/settings/FileTypesSettings.tsx'),
      'utf8',
    );
    const filePreview = readFileSync(
      join(root, 'apps/desktop/src/features/settings/FilePreviewSettings.tsx'),
      'utf8',
    );
    const cards = [
      ...cardTitles(dialog),
      ...cardTitles(accounts),
      ...cardTitles(fileTypes),
      ...cardTitles(filePreview),
    ];
    expect(dialog).toContain('placeholder="Search settings"');
    expect(dialog).toContain('aria-label="Search settings"');
    expect(dialog).toContain("e.key === 'Enter' || next");
    expect(dialog).toContain("e.key === 'ArrowDown'");
    expect(dialog).toContain("e.key === 'ArrowUp'");
    expect(dialog).toContain('e.ctrlKey');
    expect(dialog).not.toContain('noun="Match"');
    expect(dialog).toContain('stepSettingsMatch');
    expect(dialog).toContain('settingsMatchIds');
    expect(dialog).toContain('scrollAndFlash');
    expect(dialog).toContain('targetFullyVisible');
    expect(dialog).toContain('targetLanded');
    expect(dialog).not.toContain('scrollend');
    expect(dialog).toContain('onEscapeKeyDown');
    expect(dialog).toContain('settingsEscapeClearsFilter');
    expect(dialog).toContain('searchRef.current?.focus()');
    expect(dialog).toContain('PALETTE_EXIT_FOCUS_MS');
    expect(dialog).toContain('animate-locate-settle');
    expect(card).toContain('data-setting-id={settingId}');
    const highlight = card.slice(
      card.indexOf('export function SettingsHighlight'),
      card.indexOf('function highlighted'),
    );
    expect(highlight).toContain('<span>');
    expect(cards.map((entry) => entry.id).sort()).toEqual(
      SETTING_SEARCH_ITEMS.map((item) => item.id).sort(),
    );
    for (const entry of cards) {
      const item = SETTING_SEARCH_ITEMS.find((candidate) => candidate.id === entry.id);
      const hay = `${item?.title ?? ''} ${item?.keywords ?? ''}`;
      for (const title of entry.titles) expect(hay).toContain(title);
    }
  });
});
