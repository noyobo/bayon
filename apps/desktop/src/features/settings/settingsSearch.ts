import Fuse from 'fuse.js';

export type SettingsSectionId =
  | 'appearance'
  | 'general'
  | 'file-types'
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
  ['Back to diff (Blame / File history / Preview)', ['Esc']],
];

export type SettingSearchItem = {
  id: string;
  section: SettingsSectionId;
  title: string;
  keywords?: string;
};

function itemHaystack(item: SettingSearchItem): string {
  return [item.title, item.keywords].filter(Boolean).join(' ');
}

export const SETTING_SEARCH_ITEMS: SettingSearchItem[] = [
  {
    id: 'file-preview',
    section: 'file-types',
    title: 'Open as preview',
    keywords: 'render markdown html document default view instead of diff',
  },
  {
    id: 'mermaid-diagram-style',
    section: 'file-types',
    title: 'Mermaid diagram style',
    keywords: 'markdown preview flowchart look theme neo classic hand-drawn follow diagram',
  },
  {
    id: 'file-associations',
    section: 'file-types',
    title: 'File type associations',
    keywords:
      'syntax highlighting language extension filename pattern WXML TYML WXSS TYSS WXS SJS JavaScript CSS plain text',
  },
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
    keywords: 'path version hook 2.36 lfs ssh cli environment',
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

/** One edit on a word. 0.34 keeps zom→zoom (0.333) and drops git→bit. */
const TYPO_THRESHOLD = 0.34;

/** `term` is `word` with one character left out (zom → zoom). */
function droppedOneLetter(term: string, word: string): boolean {
  if (word.length !== term.length + 1) return false;
  let index = 0;
  for (const char of word) {
    if (index < term.length && char === term[index]) index++;
  }
  return index === term.length;
}

/** Lowercase words in `hay` that are one edit from `term`. */
function typoWords(hay: string, term: string): string[] {
  if (term.length < 3) return [];
  const words = hay.split(/[^a-z0-9]+/).filter((word) => word.length >= 3);
  // Three letters: only a dropped letter. Fuse scores ssh→show the same as zom→zoom.
  if (term.length < 4) return [...new Set(words.filter((word) => droppedOneLetter(term, word)))];
  const close = words.filter((word) => Math.abs(word.length - term.length) <= 1);
  if (close.length === 0) return [];
  const fuse = new Fuse(close, { threshold: TYPO_THRESHOLD, ignoreLocation: true });
  return fuse.search(term).map((hit) => hit.item);
}

export function matchesSettingsSearch(haystack: string, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const hay = haystack.toLowerCase();
  return terms.every((term) => hay.includes(term) || typoWords(hay, term).length > 0);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightSettingsQuery(
  text: string,
  terms: string[],
): Array<{ text: string; hit: boolean }> {
  if (terms.length === 0 || text.length === 0) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const needles = new Set<string>();
  for (const term of terms) {
    if (!term) continue;
    if (lower.includes(term)) needles.add(term);
    else for (const word of typoWords(lower, term)) needles.add(word);
  }
  const unique = [...needles].sort((a, b) => b.length - a.length);
  if (unique.length === 0) return [{ text, hit: false }];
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

/** The card Enter would scroll to. Empty query → nothing to locate. */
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
  // An exact title beats keyword hits in earlier sections, e.g. SSH under Accounts.
  const query = filter.terms.join(' ');
  const exact = SETTING_SEARCH_ITEMS.find(
    (item) =>
      item.title.toLowerCase() === query &&
      filter.showCard(item.id) &&
      sections.some((entry) => entry.id === item.section),
  );
  if (exact) return exact.id;
  const own =
    inSection.find((item) => matchesSettingsSearch(item.title, filter.terms)) ??
    inSection.find((item) => matchesSettingsSearch(itemHaystack(item), filter.terms));
  return own?.id ?? inSection[0]?.id ?? null;
}

/** Visible cards in catalog order, with the Enter target first. Empty query → none. */
export function settingsMatchIds(
  filter: SettingsFilter,
  sections: SettingsSectionMeta[],
): string[] {
  if (filter.terms.length === 0) return [];
  const visible = SETTING_SEARCH_ITEMS.filter((item) => filter.showCard(item.id)).map(
    (item) => item.id,
  );
  const first = firstSettingsHit(filter, sections);
  if (!first) return visible;
  return [first, ...visible.filter((id) => id !== first)];
}

/** Wrap through `ids`. No current match: down lands on the first, up on the last. */
export function stepSettingsMatch(
  ids: string[],
  current: string | null,
  delta: 1 | -1,
): string | null {
  if (ids.length === 0) return null;
  const index = current == null ? -1 : ids.indexOf(current);
  if (index < 0) return delta === 1 ? ids[0] : ids[ids.length - 1];
  return ids[(index + delta + ids.length) % ids.length];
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
    if (matchesSettingsSearch(itemHaystack(item), terms)) {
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
