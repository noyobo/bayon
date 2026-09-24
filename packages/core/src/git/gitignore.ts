/** Characters gitignore treats as pattern syntax, not literals. */
const GITIGNORE_SPECIAL = /[[\]!*#?]/g;

export function escapeGitignorePattern(pattern: string): string {
  return pattern.replace(GITIGNORE_SPECIAL, (char) => `\\${char}`);
}

export interface GitignoreMenuEntry {
  label: string;
  /** Line appended to the root `.gitignore`. */
  pattern: string;
}

export interface GitignoreFileMenu {
  /** False when the path is `.gitignore` itself. */
  enabled: boolean;
  file: GitignoreMenuEntry;
  /** Nearest parent first. Empty when the file sits at the repo root. */
  folders: GitignoreMenuEntry[];
  extension: GitignoreMenuEntry | null;
}

function folderIgnoreEntries(parts: string[]): GitignoreMenuEntry[] {
  return parts.map((_, index) => {
    const label = `/${parts.slice(0, parts.length - index).join('/')}`;
    return { label, pattern: escapeGitignorePattern(label) };
  });
}

/** Working Copy ignore menu for one repo-relative path. Matches GitHub Desktop. */
export function gitignoreFileMenu(filePath: string): GitignoreFileMenu {
  const normalized = filePath.replaceAll('\\', '/');
  const slash = normalized.lastIndexOf('/');
  const base = slash < 0 ? normalized : normalized.slice(slash + 1);
  const parents = slash < 0 ? [] : normalized.slice(0, slash).split('/');
  const folders = folderIgnoreEntries(parents);
  const dot = base.lastIndexOf('.');
  const extension = dot > 0 ? base.slice(dot) : '';
  return {
    enabled: base !== '.gitignore',
    file: {
      label: 'Ignore File (Add to .gitignore)',
      pattern: escapeGitignorePattern(normalized),
    },
    folders,
    extension:
      extension.length > 0
        ? {
            label: `Ignore All ${extension} Files (Add to .gitignore)`,
            pattern: `*${extension}`,
          }
        : null,
  };
}

/** Ignore menu for a directory row. The directory itself is the nearest folder. */
export function gitignoreFolderMenu(folderPath: string): GitignoreFileMenu {
  const normalized = folderPath.replaceAll('\\', '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter((part) => part.length > 0);
  return {
    enabled: true,
    file: {
      label: 'Ignore File (Add to .gitignore)',
      pattern: escapeGitignorePattern(normalized),
    },
    folders: folderIgnoreEntries(parts),
    extension: null,
  };
}

/**
 * Append `pattern` as its own line. No-op when that line is already present.
 * ponytail: newline follows the file (CRLF if it already has `\r\n`, else LF), not core.autocrlf.
 */
export function appendGitignoreRule(contents: string, pattern: string): string {
  if (contents.split(/\r?\n/).some((line) => line === pattern)) return contents;
  const nl = contents.includes('\r\n') ? '\r\n' : '\n';
  const base = contents === '' || contents.endsWith('\n') ? contents : `${contents}${nl}`;
  return `${base}${pattern}${nl}`;
}

/**
 * True when `filePath` is covered by a pattern {@link gitignoreFileMenu} writes.
 * ponytail: not a gitignore parser. Negation, `**`, and character classes are out.
 */
export function pathMatchesGitignorePattern(filePath: string, pattern: string): boolean {
  const path = filePath.replaceAll('\\', '/');
  if (pattern.startsWith('*') && !pattern.includes('*', 1)) {
    const suffix = pattern.slice(1);
    const base = path.slice(path.lastIndexOf('/') + 1);
    return suffix.length > 0 && base.endsWith(suffix);
  }
  const literal = pattern.replace(/\\(.)/g, '$1');
  if (pattern.startsWith('/')) {
    const rooted = literal.slice(1);
    return path === rooted || path.startsWith(`${rooted}/`);
  }
  return path === literal;
}
