import { LANGS } from './registry';

const BASENAME_TO_LANG: Record<string, string> = {};
const EXT_TO_LANG: Record<string, string> = {};
const MARKUP_GRAMMARS: Record<string, string> = {};
const BLOCK_COMMENT_OPENERS: Record<string, string> = {};

for (const lang of LANGS) {
  for (const name of lang.names ?? []) BASENAME_TO_LANG[name] = lang.id;
  for (const ext of lang.ext ?? []) EXT_TO_LANG[ext] = lang.id;
  if (lang.line) MARKUP_GRAMMARS[lang.id] = lang.line;
  if (lang.opener) BLOCK_COMMENT_OPENERS[lang.line ?? lang.id] = lang.opener;
}

export function grammarOf(language: string): string {
  return MARKUP_GRAMMARS[language] ?? language;
}

export function hasEmbeddedLanguages(language: string | null): language is string {
  return language !== null && grammarOf(language) === 'xml';
}

export function blockCommentOpener(grammar: string): string | undefined {
  return BLOCK_COMMENT_OPENERS[grammar];
}

export function supportsBlockComments(language: string | null): boolean {
  return language !== null && grammarOf(language) in BLOCK_COMMENT_OPENERS;
}

function fileName(path: string): string {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return (slash >= 0 ? path.slice(slash + 1) : path).toLowerCase();
}

export function languageOf(path: string): string | null {
  const name = fileName(path);
  const byName = BASENAME_TO_LANG[name];
  if (byName) return byName;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  return EXT_TO_LANG[name.slice(dot + 1)] ?? null;
}
