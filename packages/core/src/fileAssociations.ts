export interface FileAssociation {
  pattern: string;
  language: string;
}

export interface SyntaxLanguage {
  id: string;
  label: string;
  extensions: string[];
}

export function normalizeFilePattern(value: string): string {
  const pattern = value.trim().toLowerCase();
  return /^\.[\w-]+$/.test(pattern) ? `*${pattern}` : pattern;
}

export function filePatternError(pattern: string): string | null {
  if (!pattern) return 'Enter a filename or pattern.';
  if (pattern.length > 128) return 'Use at most 128 characters.';
  if (/[\/\\\[\]{}\s\x00-\x1f]/.test(pattern)) {
    return 'Use a filename with optional * or ? wildcards, without folders or spaces.';
  }
  return null;
}

export function sanitizeFileAssociations(value: unknown): FileAssociation[] {
  if (!Array.isArray(value)) return [];
  const result = new Map<string, FileAssociation>();
  for (const item of value) {
    if (!item || typeof item.pattern !== 'string' || typeof item.language !== 'string') continue;
    const pattern = normalizeFilePattern(item.pattern);
    if (filePatternError(pattern) || !item.language.trim() || item.language.length > 128) continue;
    result.set(pattern, { pattern, language: item.language });
  }
  return [...result.values()];
}

// Iterative wildcard matching avoids backtracking on user-entered patterns.
export function filePatternMatches(name: string, pattern: string): boolean {
  let n = 0;
  let p = 0;
  let star = -1;
  let retry = 0;
  while (n < name.length) {
    if (pattern[p] === '?' || pattern[p] === name[n]) {
      n++;
      p++;
    } else if (pattern[p] === '*') {
      star = p++;
      retry = n;
    } else if (star !== -1) {
      p = star + 1;
      n = ++retry;
    } else return false;
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

function specificity(pattern: string): number {
  const literal = pattern.replace(/[?*]/g, '').length;
  return literal + (/[?*]/.test(pattern) ? 0 : 1024);
}

/** Undefined means no override; null explicitly requests Plain Text. */
export function resolveFileAssociation(
  path: string,
  rules: readonly FileAssociation[],
): string | null | undefined {
  const name = path
    .slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
    .toLowerCase();
  const match = rules
    .filter((rule) => filePatternMatches(name, rule.pattern))
    .sort(
      (a, b) =>
        specificity(b.pattern) - specificity(a.pattern) || a.pattern.localeCompare(b.pattern),
    )[0];
  return match ? (match.language === 'plaintext' ? null : match.language) : undefined;
}
