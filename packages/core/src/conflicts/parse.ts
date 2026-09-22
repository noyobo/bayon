export interface TextBlock {
  kind: 'text';
  lines: string[];
}

export interface ConflictMarkers {
  open: string;
  base: string | null;
  separator: string;
  close: string;
}

export interface ConflictBlock {
  kind: 'conflict';
  current: string[];
  base: string[] | null;
  incoming: string[];
  currentLabel: string;
  incomingLabel: string;
  markers: ConflictMarkers;
  resolution: Resolution;
}

export type Resolution = 'unresolved' | 'current' | 'incoming' | 'both' | 'manual';

export type ConflictSide = 'current' | 'incoming';

export type Block = TextBlock | ConflictBlock;

/** One line taken from one side of a conflict. `line` is -1 for a side with no lines. */
export interface ConflictPick {
  side: ConflictSide;
  line: number;
}

/**
 * Order picks by the side that was taken first, keeping file order within a side.
 *
 * Callers push onto an already-normalized array, so `picks[0].side` is the side that
 * leads, and taking `incoming` before `current` writes incoming first — VS Code's
 * merge editor works the same way, and shows the order back as "incoming + current".
 * Dropping every pick of the leading side promotes the other one.
 */
export function normalizePicks(picks: readonly ConflictPick[]): ConflictPick[] {
  const first = picks[0]?.side;
  return [...picks].sort((x, y) =>
    x.side === y.side ? x.line - y.line : x.side === first ? -1 : 1,
  );
}

const OPEN_MARKER = /^<{7}(?: |\r?$)/;
const BASE_MARKER = /^\|{7}(?: |\r?$)/;
const SEPARATOR_MARKER = /^={7}\r?$/;
const CLOSE_MARKER = /^>{7}(?: |\r?$)/;

export function parseConflicts(content: string): Block[] {
  const lines = content.split('\n');
  const blocks: Block[] = [];
  let text: string[] = [];
  let i = 0;

  const flushText = () => {
    if (text.length > 0) {
      blocks.push({ kind: 'text', lines: text });
      text = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    if (OPEN_MARKER.test(line)) {
      const start = i;
      const current: string[] = [];
      const incoming: string[] = [];
      let base: string[] | null = null;
      let baseMarker: string | null = null;
      let separator: string | null = null;
      let close: string | null = null;
      let incomingLabel = '';
      i++;
      let section: 'current' | 'base' | 'incoming' = 'current';
      while (i < lines.length) {
        const l = lines[i];
        if (BASE_MARKER.test(l) && section === 'current') {
          section = 'base';
          base = [];
          baseMarker = l;
        } else if (SEPARATOR_MARKER.test(l) && section !== 'incoming') {
          section = 'incoming';
          separator = l;
        } else if (CLOSE_MARKER.test(l)) {
          incomingLabel = l.slice(7).trim();
          close = l;
          i++;
          break;
        } else if (section === 'current') {
          current.push(l);
        } else if (section === 'base') {
          base!.push(l);
        } else {
          incoming.push(l);
        }
        i++;
      }
      if (close !== null && separator !== null) {
        flushText();
        blocks.push({
          kind: 'conflict',
          current,
          base,
          incoming,
          currentLabel: line.slice(7).trim(),
          incomingLabel,
          markers: { open: line, base: baseMarker, separator, close },
          resolution: 'unresolved',
        });
      } else {
        text.push(...lines.slice(start, i));
      }
      continue;
    }
    text.push(line);
    i++;
  }
  flushText();
  return blocks;
}

export function serializeResolution(
  blocks: readonly Block[],
  manualEdits?: ReadonlyMap<number, string[]>,
): string {
  const out: string[] = [];
  blocks.forEach((block, index) => {
    if (block.kind === 'text') {
      out.push(...block.lines);
      return;
    }
    const manual = manualEdits?.get(index);
    switch (block.resolution) {
      case 'current':
        out.push(...block.current);
        break;
      case 'incoming':
        out.push(...block.incoming);
        break;
      case 'both':
        out.push(...block.current, ...block.incoming);
        break;
      case 'manual':
        out.push(...(manual ?? []));
        break;
      case 'unresolved':
        out.push(block.markers.open, ...block.current);
        if (block.markers.base !== null) out.push(block.markers.base, ...(block.base ?? []));
        out.push(block.markers.separator, ...block.incoming, block.markers.close);
        break;
    }
  });
  return out.join('\n');
}

export function allResolved(blocks: readonly Block[]): boolean {
  return blocks.every((b) => b.kind === 'text' || b.resolution !== 'unresolved');
}

export function conflictCount(blocks: readonly Block[]): number {
  return blocks.filter((b) => b.kind === 'conflict').length;
}

/** Mark every conflict block as taking `current` (ours) or `incoming` (theirs). */
export function takeAllConflictSide(
  blocks: readonly Block[],
  side: 'current' | 'incoming',
): Block[] {
  return blocks.map((block) =>
    block.kind === 'conflict' ? { ...block, resolution: side } : block,
  );
}

/**
 * git writes MERGE_MSG as the prefilled commit message followed by a `# Conflicts:` block
 * naming every path that conflicted. Comment lines never reach the commit, and once a file is
 * resolved and staged nothing else in the repo remembers it conflicted — that block is the
 * only record. So the backend hands MERGE_MSG over raw and the split happens here.
 *
 * ponytail: assumes git's default `#` comment char; `core.commentChar` would need reading.
 */

/** The commit message inside MERGE_MSG, with git's comment lines stripped. */
export function mergeCommitMessage(raw: string): string {
  return raw
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n')
    .trim();
}

/** Every path listed under `# Conflicts:`, whether or not it is still unresolved. */
export function mergeConflictPaths(raw: string): string[] {
  const lines = raw.split('\n');
  const start = lines.findIndex((line) => line.startsWith('# Conflicts:'));
  if (start < 0) return [];
  const paths: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith('#\t')) break;
    paths.push(line.slice(2));
  }
  return paths;
}

/** First conflict's side labels, if any. */
export function firstConflictLabels(
  blocks: readonly Block[],
): { current: string; incoming: string } | null {
  const conflict = blocks.find((b) => b.kind === 'conflict');
  if (!conflict || conflict.kind !== 'conflict') return null;
  return { current: conflict.currentLabel, incoming: conflict.incomingLabel };
}
