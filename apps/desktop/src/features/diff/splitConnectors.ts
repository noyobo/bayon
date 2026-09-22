import type { DiffLine } from '@bayon/core';
import { HEADER_H, LINE_H } from './diffRow';
import type { ExpandButton } from './textDiffExpansion';

/** Matches Tailwind `w-10` (the right line-number strip between the two code panes). */
export const SPLIT_CONNECTOR_W = 40;

interface SplitRow {
  kind: 'header' | 'pair' | 'expand' | 'eof';
  left?: DiffLine | null;
  right?: DiffLine | null;
  buttons?: ExpandButton[];
  hunkIndex?: number;
}

export function connectorRowHeight(row: SplitRow): number {
  if (row.kind === 'expand' || row.kind === 'header') return HEADER_H;
  return LINE_H;
}

export type SplitConnectorKind = 'addition' | 'deletion' | 'change';

export interface SplitConnector {
  kind: SplitConnectorKind;
  leftStart: number;
  leftEnd: number;
  rightStart: number;
  rightEnd: number;
}

export function pairConnectorKind(row: {
  kind: string;
  left?: { kind: string } | null;
  right?: { kind: string } | null;
}): SplitConnectorKind | null {
  if (row.kind !== 'pair') return null;
  const left = row.left && row.left.kind !== 'context';
  const right = row.right && row.right.kind !== 'context';
  if (!left && !right) return null;
  if (left && right) return 'change';
  if (left) return 'deletion';
  return 'addition';
}

/**
 * One IDEA-style trapezoid per change: adjacent delete+insert is one replace
 * (left range → right range), not two pinched triangles.
 */
export function splitConnectors(
  rows: SplitRow[],
  heightOf: (row: SplitRow) => number = connectorRowHeight,
): SplitConnector[] {
  const out: SplitConnector[] = [];
  let y = 0;
  let run: {
    leftStart: number | null;
    leftEnd: number | null;
    rightStart: number | null;
    rightEnd: number | null;
    top: number;
  } | null = null;

  const flush = (bottom: number) => {
    if (!run) return;
    const left = run.leftStart !== null;
    const right = run.rightStart !== null;
    const kind: SplitConnectorKind = left && right ? 'change' : left ? 'deletion' : 'addition';
    out.push({
      kind,
      leftStart: run.leftStart ?? run.top,
      leftEnd: run.leftEnd ?? run.top,
      rightStart: run.rightStart ?? bottom,
      rightEnd: run.rightEnd ?? bottom,
    });
    run = null;
  };

  for (const row of rows) {
    const h = heightOf(row);
    const kind = pairConnectorKind(row);
    if (!kind) {
      flush(y);
      y += h;
      continue;
    }
    if (kind === 'change') {
      flush(y);
      out.push({
        kind,
        leftStart: y,
        leftEnd: y + h,
        rightStart: y,
        rightEnd: y + h,
      });
      y += h;
      continue;
    }
    if (!run) run = { leftStart: null, leftEnd: null, rightStart: null, rightEnd: null, top: y };
    if (kind === 'deletion') {
      if (run.leftStart === null) run.leftStart = y;
      run.leftEnd = y + h;
    } else {
      if (run.rightStart === null) run.rightStart = y;
      run.rightEnd = y + h;
    }
    y += h;
  }
  flush(y);
  return out;
}

export interface SplitLead {
  kind: 'deletion' | 'addition';
  side: 'old' | 'new';
  y: number;
}

/** Hairlines sit on the trapezoid pinch, not mid-row. */
function alignedChange(band: SplitConnector): boolean {
  return band.leftStart === band.rightStart && band.leftEnd === band.rightEnd;
}

export function splitLeads(rows: SplitRow[]): SplitLead[] {
  const out: SplitLead[] = [];
  for (const band of splitConnectors(rows)) {
    if (alignedChange(band)) continue;
    if ((band.kind === 'deletion' || band.kind === 'change') && band.leftEnd > band.leftStart) {
      out.push({ kind: 'deletion', side: 'new', y: band.leftEnd - 1 });
    }
    if ((band.kind === 'addition' || band.kind === 'change') && band.rightEnd > band.rightStart) {
      out.push({ kind: 'addition', side: 'old', y: band.rightStart });
    }
  }
  return out;
}

/** Replace paints as a red delete pinch + green add pinch, not one blue slab. */
export function connectorFills(
  band: SplitConnector,
  width = SPLIT_CONNECTOR_W,
): { kind: 'deletion' | 'addition'; d: string }[] {
  if (band.kind === 'change') {
    return [
      {
        kind: 'deletion',
        d: connectorPath(
          {
            ...band,
            kind: 'deletion',
            rightStart: band.leftEnd,
            rightEnd: band.leftEnd,
          },
          width,
        ),
      },
      {
        kind: 'addition',
        d: connectorPath(
          {
            ...band,
            kind: 'addition',
            leftStart: band.rightStart,
            leftEnd: band.rightStart,
          },
          width,
        ),
      },
    ];
  }
  return [{ kind: band.kind, d: connectorPath(band, width) }];
}

export function connectorPath(band: SplitConnector, width = SPLIT_CONNECTOR_W): string {
  const x0 = 0;
  const x1 = width;
  const c1 = width * 0.42;
  const c2 = width * 0.58;
  const { leftStart, leftEnd, rightStart, rightEnd } = band;
  return `M ${x0} ${leftStart} C ${c1} ${leftStart} ${c2} ${rightStart} ${x1} ${rightStart} L ${x1} ${rightEnd} C ${c2} ${rightEnd} ${c1} ${leftEnd} ${x0} ${leftEnd} Z`;
}

export function connectorsInView(
  bands: SplitConnector[],
  viewStart: number,
  viewEnd: number,
): SplitConnector[] {
  return bands.filter((band) => {
    const top = Math.min(band.leftStart, band.rightStart);
    const bottom = Math.max(band.leftEnd, band.rightEnd);
    return bottom > viewStart && top < viewEnd;
  });
}
