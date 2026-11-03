/**
 * Where a link or image in a Markdown file points.
 *
 * Markdown URLs are relative to the document, and a repository file is
 * untrusted input, so the resolution is a pure function: it never builds a path
 * that escapes the repository, and it says which of the three ways a URL can be
 * opened (system browser, scroll to a heading, or a file in the repository).
 */

export type MarkdownLink =
  | { kind: 'web'; url: string }
  | { kind: 'anchor'; id: string }
  /** Repository-relative path, already joined with the document's directory. */
  | { kind: 'asset'; path: string }
  | { kind: 'unknown'; raw: string };

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Resolve `raw` against `baseDir`, the directory of the document (empty at the
 * repository root).
 */
export function markdownLink(raw: string | undefined, baseDir: string): MarkdownLink {
  const url = (raw ?? '').trim();
  if (!url) return { kind: 'unknown', raw: url };
  if (url.startsWith('#')) return { kind: 'anchor', id: decodeURIComponent(url.slice(1)) };
  // Protocol-relative (`//host/x`) is a web URL; the browser would pick file:.
  if (url.startsWith('//')) return { kind: 'web', url: `https:${url}` };
  if (SCHEME.test(url)) return { kind: 'web', url };
  const target = url.split(/[?#]/)[0];
  // A leading slash is read from the repository root, as on GitHub.
  const path = joinRelative(target.startsWith('/') ? '' : baseDir, target);
  if (!path) return { kind: 'unknown', raw: url };
  return { kind: 'asset', path };
}

/** Join a document-relative URL onto its directory. Null when it escapes. */
function joinRelative(baseDir: string, urlPath: string): string | null {
  const segments: string[] = [];
  for (const part of urlPath.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (segments.pop() === undefined) return null;
      continue;
    }
    segments.push(part);
  }
  const base = baseDir.split('/').filter(Boolean);
  return base.concat(segments).join('/');
}

/**
 * Document URL for a repository-relative asset, served by the same protocol the
 * HTML preview uses so a sibling image loads next to its document.
 */
export function markdownAssetUrl(path: string): string {
  const encoded = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `bayon-html://localhost/${encoded}`;
}

/** GitHub-style heading id, so a link to `#installing` finds its heading. */
export function headingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}
