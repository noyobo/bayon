export type SettingsSectionId =
  | 'appearance'
  | 'general'
  | 'git'
  | 'integrations'
  | 'accounts'
  | 'ai'
  | 'shortcuts';

export type SettingsSectionMeta = {
  id: SettingsSectionId;
  label: string;
  description: string;
};

export const SETTINGS_SHORTCUTS: Array<[string, string[]]> = [
  ['Command palette', ['mod', 'K']],
  ['Switch repository tab', ['mod', '1–9']],
  ['Toggle terminal', ['Ctrl', '`']],
  ['Switch branch', ['mod', 'B']],
  ['Refresh repository', ['mod', 'R']],
  ['Push', ['mod', 'P']],
  ['Settings', ['mod', ',']],
  ['Commit selected changes', ['mod', '⏎']],
  ['Previous / next commit', ['↑ / ↓']],
  ['First / last commit', ['Home / End']],
  ['Previous / next file (file list)', ['↑ / ↓']],
  ['Search commits / find in diff', ['mod', 'F']],
  ['Previous match (find in diff)', ['⇧', '⏎']],
  ['Select / copy diff side', ['mod', 'A / C']],
  ['Save (file editor)', ['mod', 'S']],
  ['Zoom in / out / reset', ['mod', '+ / − / 0']],
  ['Previous / next change (diff)', ['P / N']],
  ['Previous / next file (diff)', ['[ / ]']],
  ['Back to diff (Blame / File history)', ['Esc']],
];

export type SettingSearchItem = {
  id: string;
  section: SettingsSectionId;
  title: string;
  keywords?: string;
};

export const SETTING_SEARCH_ITEMS: SettingSearchItem[] = [
  {
    id: 'theme',
    section: 'appearance',
    title: 'Color Theme',
    keywords: 'dark light palette scheme follow system',
  },
  {
    id: 'chrome',
    section: 'appearance',
    title: 'Chrome',
    keywords: 'island line style corners seam flush square',
  },
  {
    id: 'accent',
    section: 'appearance',
    title: 'Accent color',
    keywords: 'highlight custom picker',
  },
  {
    id: 'authors',
    section: 'appearance',
    title: 'Graph authors',
    keywords: 'avatar gravatar initials name',
  },
  { id: 'zoom', section: 'appearance', title: 'Zoom', keywords: 'scale size' },
  { id: 'motion', section: 'appearance', title: 'Reduce motion', keywords: 'animation animate' },
  { id: 'commit-box', section: 'general', title: 'Commit box', keywords: 'wip message summary' },
  {
    id: 'sound-feedback',
    section: 'general',
    title: 'Sound feedback',
    keywords: 'audio sound beep copy delete discard',
  },
  { id: 'cli-tool', section: 'general', title: 'Command line tool', keywords: 'bayon terminal' },
  { id: 'audit-log', section: 'general', title: 'Audit log', keywords: 'diagnostic file' },
  {
    id: 'identity',
    section: 'git',
    title: 'Identity',
    keywords:
      'name email author gitconfig global repository Identity for this repository Global identity',
  },
  { id: 'profiles', section: 'git', title: 'Profiles', keywords: 'work personal' },
  { id: 'auto-fetch', section: 'git', title: 'Auto fetch', keywords: 'remote sync' },
  {
    id: 'pull-requests',
    section: 'git',
    title: 'Pull requests',
    keywords: 'merge request pr github gitlab',
  },
  {
    id: 'clone-destination',
    section: 'git',
    title: 'Clone destination',
    keywords: 'clone folder default directory',
  },
  {
    id: 'git-install',
    section: 'git',
    title: 'Git',
    keywords: 'path version hook 2.36',
  },
  {
    id: 'editor',
    section: 'integrations',
    title: 'External Editor',
    keywords: 'vscode cursor ide',
  },
  {
    id: 'shell',
    section: 'integrations',
    title: 'External Shell',
    keywords: 'terminal iterm',
  },
  {
    id: 'accounts',
    section: 'accounts',
    title: 'Accounts',
    keywords: 'github gitlab token login authentication',
  },
  {
    id: 'forge-hosts',
    section: 'accounts',
    title: 'Forge hosts',
    keywords: 'gitlab github bitbucket self-hosted hostname map ssh',
  },
  {
    id: 'credential-helper',
    section: 'accounts',
    title: 'System credential helper',
    keywords: 'password git',
  },
  { id: 'ssh', section: 'accounts', title: 'SSH', keywords: 'key agent passphrase' },
  { id: 'provider', section: 'ai', title: 'Provider', keywords: 'ollama openai model api key cli' },
  {
    id: 'commit-style',
    section: 'ai',
    title: 'Commit message style',
    keywords: 'conventional prefix',
  },
  { id: 'review', section: 'ai', title: 'AI review conventions', keywords: 'rules' },
  {
    id: 'shortcuts',
    section: 'shortcuts',
    title: 'Keyboard shortcuts',
    keywords: SETTINGS_SHORTCUTS.map(([label]) => label).join(' '),
  },
];

export function settingsSearchTerms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Escape clears a typed filter. An empty field leaves the dialog free to close. */
export function settingsEscapeClearsFilter(query: string): boolean {
  return settingsSearchTerms(query).length > 0;
}

export function matchesSettingsSearch(haystack: string, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const hay = haystack.toLowerCase();
  return terms.every((term) => hay.includes(term));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightSettingsQuery(
  text: string,
  terms: string[],
): Array<{ text: string; hit: boolean }> {
  if (terms.length === 0 || text.length === 0) return [{ text, hit: false }];
  const unique = [...new Set(terms.filter(Boolean))].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${unique.map(escapeRegExp).join('|')})`, 'gi');
  const parts: Array<{ text: string; hit: boolean }> = [];
  let last = 0;
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), hit: false });
    parts.push({ text: match[0], hit: true });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts.length > 0 ? parts : [{ text, hit: false }];
}

export type SettingsFilter = {
  terms: string[];
  showSection: (id: SettingsSectionId) => boolean;
  showCard: (id: string) => boolean;
  showShortcut: (label: string) => boolean;
};

/** Catalog order: first card Enter would scroll to. Empty query → nothing to locate. */
export function firstSettingsHit(
  filter: SettingsFilter,
  sections: SettingsSectionMeta[],
): string | null {
  if (filter.terms.length === 0) return null;
  const section = sections.find((entry) => filter.showSection(entry.id));
  if (!section) return null;
  const inSection = SETTING_SEARCH_ITEMS.filter(
    (item) => item.section === section.id && filter.showCard(item.id),
  );
  if (matchesSettingsSearch(section.label, filter.terms)) return inSection[0]?.id ?? null;
  // A title beats a keyword: "ssh" is the SSH card, not Forge hosts listing it.
  const own =
    inSection.find((item) => matchesSettingsSearch(item.title, filter.terms)) ??
    inSection.find((item) =>
      matchesSettingsSearch(`${item.title} ${item.keywords ?? ''}`, filter.terms),
    );
  return own?.id ?? inSection[0]?.id ?? null;
}

const SHOW_ALL: SettingsFilter = {
  terms: [],
  showSection: () => true,
  showCard: () => true,
  showShortcut: () => true,
};

export function filterSettings(query: string, sections: SettingsSectionMeta[]): SettingsFilter {
  const terms = settingsSearchTerms(query);
  if (terms.length === 0) return SHOW_ALL;

  const sectionHit = new Set<SettingsSectionId>();
  for (const section of sections) {
    // Label only. A description enumerates the cards below it, so matching one
    // would keep the whole section when the query names a single card.
    if (matchesSettingsSearch(section.label, terms)) sectionHit.add(section.id);
  }

  const cardHit = new Set<string>();
  const sectionHasCard = new Set<SettingsSectionId>();
  for (const item of SETTING_SEARCH_ITEMS) {
    if (matchesSettingsSearch(`${item.title} ${item.keywords ?? ''}`, terms)) {
      cardHit.add(item.id);
      sectionHasCard.add(item.section);
    }
  }

  return {
    terms,
    showSection: (id) => sectionHit.has(id) || sectionHasCard.has(id),
    showCard: (id) => {
      const item = SETTING_SEARCH_ITEMS.find((entry) => entry.id === id);
      // Missing from the catalog: hide while filtering so a new card cannot
      // sit on screen and still be unsearchable. Empty query uses SHOW_ALL.
      if (!item) return false;
      return sectionHit.has(item.section) || cardHit.has(id);
    },
    showShortcut: (label) =>
      sectionHit.has('shortcuts') ||
      matchesSettingsSearch('Keyboard shortcuts', terms) ||
      matchesSettingsSearch(label, terms),
  };
}
