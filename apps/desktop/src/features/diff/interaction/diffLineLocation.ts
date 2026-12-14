import type { FileDiff } from '@bayon/core';
import type { MouseEvent } from 'react';
import { characterStart, lineLocation, sourceColumn } from '../model/lineLocation';
import type { LineMenuInfo } from '../render/VirtualDiff';

type CaretDocument = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

const SOURCE = '[data-diff-source]';
const CLIP_HINT = '[data-diff-clip-hint]';

/** Test seam: the browser's caret + rect lookup, replaceable without touching the document. */
export type PaintedProbe = {
  caretAt?: (doc: CaretDocument, x: number, y: number) => { node: Node; offset: number } | null;
  rectsOf?: (range: Range) => ArrayLike<DOMRect>;
};

function caretAt(doc: CaretDocument, x: number, y: number) {
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position) return { node: position.offsetNode, offset: position.offset };
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** A caret snaps to the nearest boundary, even in empty space. Check the glyph on either side. */
export function paintedCharacterOffset(
  source: Element,
  x: number,
  y: number,
  probe: PaintedProbe = {},
): number | null {
  const doc = source.ownerDocument as CaretDocument;
  const caret = (probe.caretAt ?? caretAt)(doc, x, y);
  const rectsOf = probe.rectsOf ?? ((range: Range) => range.getClientRects());
  if (!caret || !source.contains(caret.node)) return null;

  const range = doc.createRange();
  range.setStart(source, 0);
  range.setEnd(caret.node, caret.offset);
  const boundary = range.toString().length;
  const walker = doc.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  let start = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest(CLIP_HINT) || start > boundary) break;
    const end = start + node.length;
    for (const offset of [boundary - 1, boundary]) {
      if (offset < start || offset >= end) continue;
      const local = characterStart(node.data, offset - start);
      const length = (node.data.codePointAt(local) ?? 0) > 0xffff ? 2 : 1;
      range.setStart(node, local);
      range.setEnd(node, local + length);
      for (const rect of Array.from(rectsOf(range))) {
        if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) {
          return start + local;
        }
      }
    }
    start = end;
  }
  return null;
}

export function diffLineLocation(
  event: MouseEvent,
  info: LineMenuInfo,
  file: Pick<FileDiff, 'path' | 'oldPath'> | null,
  probe?: PaintedProbe,
): string | null {
  if (!file) return null;
  const row = event.currentTarget as HTMLElement;
  const target =
    event.target instanceof Element
      ? event.target
      : event.target instanceof Node
        ? event.target.parentElement
        : null;
  const source = target?.closest(SOURCE);
  const offset =
    source && row.contains(source) && !target?.closest(CLIP_HINT)
      ? paintedCharacterOffset(source, event.clientX, event.clientY, probe)
      : null;
  const column = sourceColumn(info.line.content, Number(row.dataset.charStart ?? 0), offset);
  return lineLocation(file, info.line, info.side, column);
}
