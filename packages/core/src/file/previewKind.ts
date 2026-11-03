/**
 * Files that read better rendered than diffed: a document, a table, or a
 * document tree has no meaningful line-by-line diff, so the dock can open them
 * in a preview instead.
 *
 * This module is the single source of truth for "what can be previewed" — the
 * file menu, the header control, and the settings checkboxes all read it, so a
 * new renderer only has to flip `available` to appear everywhere.
 */

export type PreviewKindId = 'html' | 'markdown' | 'csv' | 'json';

export interface PreviewKindSpec {
  id: PreviewKindId;
  label: string;
  /** Lowercase extensions, dot included. */
  extensions: string[];
  /**
   * A renderer ships in this build. A kind without one is never offered: it is
   * listed here as the roadmap, not as a choice the user can make.
   */
  available: boolean;
}

export const PREVIEW_KINDS: readonly PreviewKindSpec[] = [
  { id: 'html', label: 'HTML', extensions: ['.html', '.htm'], available: true },
  {
    id: 'markdown',
    label: 'Markdown',
    extensions: ['.md', '.markdown', '.mdown', '.mkd', '.mkdn'],
    available: false,
  },
  { id: 'csv', label: 'CSV / TSV', extensions: ['.csv', '.tsv'], available: false },
  { id: 'json', label: 'JSON', extensions: ['.json', '.jsonc', '.json5'], available: false },
];

/** Lowercase extension of a path, dot included; empty when there is none. */
function extensionOf(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
}

/** The kinds the user can actually turn on, in list order. */
export function availablePreviewKinds(): PreviewKindSpec[] {
  return PREVIEW_KINDS.filter((kind) => kind.available);
}

/** The kind a path renders as, or null when it opens as a diff. */
export function previewKindFor(path: string): PreviewKindId | null {
  const ext = extensionOf(path);
  if (!ext) return null;
  return PREVIEW_KINDS.find((kind) => kind.available && kind.extensions.includes(ext))?.id ?? null;
}

/**
 * Kind a file opens in by default: `preview` when the file has an available
 * renderer and the user enabled that kind, otherwise `diff`.
 */
export function defaultFileViewKind(
  path: string,
  enabled: Readonly<Partial<Record<PreviewKindId, boolean>>>,
): 'preview' | 'diff' {
  const kind = previewKindFor(path);
  if (kind && enabled[kind]) return 'preview';
  return 'diff';
}
