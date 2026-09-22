import { HEADER_H, LINE_H } from './diffRow';
import { pairConnectorKind } from './splitConnectors';

/** Pixel span (virtual) or row indexes when `heightOf` is unit. */
export type ChangeBarBlock = { start: number; end: number; hunkIndex: number };

type ChangeBarRow = {
  kind: string;
  hunkIndex?: number;
  line?: { kind: string };
  left?: { kind: string } | null;
  right?: { kind: string } | null;
};

function rowHeight(row: ChangeBarRow): number {
  if (row.kind === 'expand' || row.kind === 'header') return HEADER_H;
  return LINE_H;
}

/**
 * Where the change bar covers. `inline` is consecutive changed lines.
 * `split` is the taller side of a dirty pair run (tie keeps the left).
 */
export function changeBarBlocks(
  rows: readonly ChangeBarRow[],
  view: 'inline' | 'split',
  heightOf: (row: ChangeBarRow) => number = rowHeight,
): ChangeBarBlock[] {
  return view === 'inline' ? inlineBlocks(rows, heightOf) : splitBlocks(rows, heightOf);
}

export function changeBarHunkAt(blocks: readonly ChangeBarBlock[], index: number): number | null {
  for (const block of blocks) {
    if (index >= block.start && index < block.end) return block.hunkIndex;
  }
  return null;
}

/** Wrap passes unit height, then asks which row starts a block. */
export function changeBarMark(
  blocks: readonly ChangeBarBlock[],
  index: number,
): { active: boolean; check: boolean } {
  for (const block of blocks) {
    if (index < block.start || index >= block.end) continue;
    return { active: true, check: index === block.start };
  }
  return { active: false, check: false };
}

function inlineBlocks(
  rows: readonly ChangeBarRow[],
  heightOf: (row: ChangeBarRow) => number,
): ChangeBarBlock[] {
  const out: ChangeBarBlock[] = [];
  let y = 0;
  let run: { start: number; hunkIndex: number } | null = null;
  const flush = (end: number) => {
    if (!run) return;
    out.push({ start: run.start, end, hunkIndex: run.hunkIndex });
    run = null;
  };
  for (const row of rows) {
    const changed = row.kind === 'line' && row.line?.kind !== 'context';
    const hunkIndex = row.hunkIndex ?? 0;
    if (!changed || (run && run.hunkIndex !== hunkIndex)) flush(y);
    if (changed && !run) run = { start: y, hunkIndex };
    y += heightOf(row);
  }
  flush(y);
  return out;
}

function splitBlocks(
  rows: readonly ChangeBarRow[],
  heightOf: (row: ChangeBarRow) => number,
): ChangeBarBlock[] {
  const out: ChangeBarBlock[] = [];
  let y = 0;
  let run: {
    hunkIndex: number;
    leftStart: number | null;
    leftEnd: number | null;
    rightStart: number | null;
    rightEnd: number | null;
  } | null = null;

  const flush = () => {
    if (!run) return;
    const left = (run.leftEnd ?? 0) - (run.leftStart ?? 0);
    const right = (run.rightEnd ?? 0) - (run.rightStart ?? 0);
    const hunkIndex = run.hunkIndex;
    if (right > left && run.rightStart != null && run.rightEnd != null) {
      out.push({ start: run.rightStart, end: run.rightEnd, hunkIndex });
    } else if (run.leftStart != null && run.leftEnd != null && left > 0) {
      out.push({ start: run.leftStart, end: run.leftEnd, hunkIndex });
    } else if (run.rightStart != null && run.rightEnd != null && right > 0) {
      out.push({ start: run.rightStart, end: run.rightEnd, hunkIndex });
    }
    run = null;
  };

  for (const row of rows) {
    const h = heightOf(row);
    const kind = pairConnectorKind(row);
    const hunkIndex = row.hunkIndex ?? 0;
    if (!kind) {
      flush();
      y += h;
      continue;
    }
    if (run && run.hunkIndex !== hunkIndex) flush();
    if (!run) {
      run = { hunkIndex, leftStart: null, leftEnd: null, rightStart: null, rightEnd: null };
    }
    if (kind === 'deletion' || kind === 'change') {
      if (run.leftStart === null) run.leftStart = y;
      run.leftEnd = y + h;
    }
    if (kind === 'addition' || kind === 'change') {
      if (run.rightStart === null) run.rightStart = y;
      run.rightEnd = y + h;
    }
    y += h;
  }
  flush();
  return out;
}
