import type { DiffLine } from '@bayon/core';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { panControllers } from '../layout/diffVirtual';
import type { FlatRow } from '../render/VirtualDiff';

interface Endpoint {
  layer: HTMLElement;
  row: number;
  offset: number;
}

interface LogicalSelection {
  anchor: Endpoint;
  focus: Endpoint;
}

interface Boundary {
  node: Node;
  offset: number;
}

interface Signature {
  anchor: Boundary;
  focus: Boundary;
}

interface Applied {
  desired: Signature;
  actual: Signature;
}

interface Point {
  x: number;
  y: number;
}

type Located = { kind: 'row'; endpoint: Endpoint } | { kind: 'layer' } | { kind: 'outside' };

const LAYER_SELECTOR = '[data-diff-layer]';
const ROW_SELECTOR = '[data-diff-row]';
const START_SENTINEL = '[data-diff-sentinel="start"]';
const END_SENTINEL = '[data-diff-sentinel="end"]';

const readers = new WeakMap<HTMLElement, () => string | null>();

export function diffSelectionText(scroller: HTMLElement | null): string | null {
  if (!scroller) return null;
  return readers.get(scroller)?.() ?? null;
}

function elementOf(node: Node | null): Element | null {
  if (!node) return null;
  return node instanceof Element ? node : node.parentElement;
}

function locate(node: Node | null, offset: number, root: HTMLElement): Located {
  const el = elementOf(node);
  if (!node || !el || !root.contains(node)) return { kind: 'outside' };
  const layer = el.closest<HTMLElement>(LAYER_SELECTOR);
  if (!layer) return { kind: 'outside' };
  const rowEl = el.closest<HTMLElement>(ROW_SELECTOR);
  if (!rowEl || !layer.contains(rowEl)) return { kind: 'layer' };
  const range = document.createRange();
  range.setStart(rowEl, 0);
  range.setEnd(node, offset);
  return {
    kind: 'row',
    endpoint: {
      layer,
      row: Number(rowEl.dataset.diffRow),
      offset: absoluteLineOffset(range.toString().length, charStartOf(rowEl)),
    },
  };
}

function textPosition(rowEl: HTMLElement, offset: number): Boundary {
  const walker = document.createTreeWalker(rowEl, NodeFilter.SHOW_TEXT);
  let remaining = windowLocalOffset(offset, charStartOf(rowEl), rowEl.textContent?.length ?? 0);
  let last: Text | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (remaining <= node.length) return { node, offset: remaining };
    remaining -= node.length;
    last = node;
  }
  if (last) return { node: last, offset: last.length };
  return { node: rowEl, offset: 0 };
}

type Projection = Boundary | 'before' | 'after';

function project(endpoint: Endpoint): Projection {
  const { layer, row, offset } = endpoint;
  const children = layer.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!(child instanceof HTMLElement) || child.dataset.diffRow === undefined) continue;
    const index = Number(child.dataset.diffRow);
    if (index === row) return textPosition(child, offset);
    if (index > row) return 'before';
  }
  return 'after';
}

function sentinelText(layer: HTMLElement, selector: string): Text | null {
  const node = layer.querySelector(selector)?.firstChild;
  return node instanceof Text && node.length > 0 ? node : null;
}

function resolve(selection: LogicalSelection): { anchor: Boundary; focus: Boundary } | null {
  const anchorProjection = project(selection.anchor);
  const focusProjection = project(selection.focus);
  const bothOnSentinel =
    typeof anchorProjection === 'string' && anchorProjection === focusProjection;
  const anchorFirst =
    selection.anchor.row < selection.focus.row ||
    (selection.anchor.row === selection.focus.row &&
      selection.anchor.offset <= selection.focus.offset);
  const settle = (
    projection: Projection,
    layer: HTMLElement,
    isAnchor: boolean,
  ): Boundary | null => {
    if (typeof projection !== 'string') return projection;
    const text = sentinelText(layer, projection === 'before' ? START_SENTINEL : END_SENTINEL);
    if (!text) return null;
    if (!bothOnSentinel) return { node: text, offset: projection === 'before' ? 0 : text.length };
    const first = isAnchor ? anchorFirst : !anchorFirst;
    return { node: text, offset: first ? 0 : text.length };
  };
  const anchor = settle(anchorProjection, selection.anchor.layer, true);
  const focus = settle(focusProjection, selection.focus.layer, false);
  return anchor && focus ? { anchor, focus } : null;
}

function matches(dom: Selection, signature: Signature): boolean {
  return (
    dom.anchorNode === signature.anchor.node &&
    dom.anchorOffset === signature.anchor.offset &&
    dom.focusNode === signature.focus.node &&
    dom.focusOffset === signature.focus.offset
  );
}

function sameSignature(a: Signature, b: Signature): boolean {
  return (
    a.anchor.node === b.anchor.node &&
    a.anchor.offset === b.anchor.offset &&
    a.focus.node === b.focus.node &&
    a.focus.offset === b.focus.offset
  );
}

function snapshot(dom: Selection): Signature | null {
  if (!dom.anchorNode || !dom.focusNode) return null;
  return {
    anchor: { node: dom.anchorNode, offset: dom.anchorOffset },
    focus: { node: dom.focusNode, offset: dom.focusOffset },
  };
}

function sameEndpoint(a: Endpoint, b: Endpoint): boolean {
  return a.layer === b.layer && a.row === b.row && a.offset === b.offset;
}

/** Same-line selection lies fully outside the painted window, so the DOM must not keep it. */
export function rangeOutsideWindow(
  anchor: number,
  focus: number,
  charStart: number,
  charEnd: number,
): boolean {
  const lo = Math.min(anchor, focus);
  const hi = Math.max(anchor, focus);
  if (lo === hi) return lo < charStart || lo >= charEnd;
  return hi <= charStart || lo >= charEnd;
}

/** Line index of a caret inside a painted character window. */
export function absoluteLineOffset(windowOffset: number, charStart: number): number {
  return charStart + Math.max(0, windowOffset);
}

/** Painted-text index for a line-absolute caret. Clamped into the window. */
export function windowLocalOffset(
  lineOffset: number,
  charStart: number,
  paintedLength: number,
): number {
  const local = lineOffset - charStart;
  if (local <= 0) return 0;
  if (local >= paintedLength) return paintedLength;
  return local;
}

/**
 * Pixels to pan one frame while a selection drag sits past the code's right edge.
 * 0 while the pointer is still inside. Capped so a flick does not skip the line.
 */
export function selectionEdgePan(pointerX: number, right: number): number {
  if (pointerX <= right) return 0;
  return Math.min(pointerX - right, 48);
}

function charStartOf(rowEl: HTMLElement): number {
  const raw = rowEl.dataset.charStart;
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function charEndOf(rowEl: HTMLElement): number | null {
  const raw = rowEl.dataset.charEnd;
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function rowElement(layer: HTMLElement, row: number): HTMLElement | null {
  return layer.querySelector<HTMLElement>(`[data-diff-row="${row}"]`);
}

function pastEdge(root: HTMLElement, pointer: Point): boolean {
  const box = root.getBoundingClientRect();
  return pointer.y <= box.top || pointer.y >= box.bottom;
}

/** Rendered text row under the pointer, if any. Split blank pair sides leave gaps. */
function rowElAtPointer(layer: HTMLElement, pointer: Point): HTMLElement | null {
  const layerBox = layer.getBoundingClientRect();
  if (pointer.x < layerBox.left || pointer.x >= layerBox.right) return null;
  for (const el of layer.querySelectorAll<HTMLElement>(ROW_SELECTOR)) {
    const rect = el.getBoundingClientRect();
    if (pointer.y >= rect.top && pointer.y < rect.bottom) return el;
  }
  return null;
}

function edgeEndpoint(layer: HTMLElement, root: HTMLElement, pointer: Point): Endpoint | null {
  const box = root.getBoundingClientRect();
  const rowEls = Array.from(layer.querySelectorAll<HTMLElement>(ROW_SELECTOR));
  if (rowEls.length === 0) return null;
  const visible = rowEls.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.bottom > box.top && rect.top < box.bottom;
  });
  const pool = visible.length > 0 ? visible : rowEls;
  let target: HTMLElement;
  let atEnd: boolean;
  if (pointer.y >= box.bottom) {
    target = pool[pool.length - 1];
    atEnd = true;
  } else if (pointer.y <= box.top) {
    target = pool[0];
    atEnd = false;
  } else {
    const hit = rowElAtPointer(layer, pointer);
    target = hit ?? (pointer.y > box.top + box.height / 2 ? pool[pool.length - 1] : pool[0]);
    atEnd = pointer.x >= layer.getBoundingClientRect().left;
  }
  return {
    layer,
    row: Number(target.dataset.diffRow),
    offset: atEnd ? (target.textContent ?? '').length : 0,
  };
}

function lineOf(row: FlatRow | undefined, side: string | undefined): DiffLine | null {
  if (!row) return null;
  if (row.kind === 'line') return row.line;
  if (row.kind === 'pair') return side === 'old' ? row.left : row.right;
  return null;
}

export function selectedDiffText(rows: FlatRow[], selection: LogicalSelection): string | null {
  const { anchor, focus } = selection;
  if (anchor.layer !== focus.layer) return null;
  const backwards =
    focus.row < anchor.row || (focus.row === anchor.row && focus.offset < anchor.offset);
  const start = backwards ? focus : anchor;
  const end = backwards ? anchor : focus;
  const side = anchor.layer.closest<HTMLElement>('[data-diff-pane]')?.dataset.diffPane;
  const out: string[] = [];
  for (let i = start.row; i <= end.row; i++) {
    const line = lineOf(rows[i], side);
    if (!line) continue;
    let text = line.content;
    if (i === end.row) text = text.slice(0, end.offset);
    if (i === start.row) text = text.slice(start.offset);
    out.push(text);
  }
  return out.join('\n');
}

const isEditable = (el: Element | null): boolean =>
  !!el &&
  (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);

export function useStableSelection(
  rows: FlatRow[],
  scrollRef: React.RefObject<HTMLDivElement>,
): void {
  const logical = useRef<LogicalSelection | null>(null);
  const applied = useRef<Applied | null>(null);
  const dragging = useRef(false);
  const pointer = useRef<Point | null>(null);
  const followEdge = useRef(false);
  const repainting = useRef(false);
  const applying = useRef(false);
  const hidden = useRef(false);
  const rowsRef = useRef(rows);
  // Set before commit so a pan that replaces line text cannot drop the selection.
  repainting.current = true;

  const sync = useCallback(() => {
    let selection = logical.current;
    const dom = window.getSelection();
    const root = scrollRef.current;
    if (!selection || !dom || !root) return;
    if (!selection.anchor.layer.isConnected || !selection.focus.layer.isConnected) {
      logical.current = null;
      applied.current = null;
      return;
    }
    const ptr = pointer.current;
    const clamped = dragging.current && ptr !== null && pastEdge(root, ptr);
    if (clamped && ptr) {
      const focus = edgeEndpoint(selection.anchor.layer, root, ptr);
      if (focus && !sameEndpoint(selection.anchor, focus)) {
        selection = { anchor: selection.anchor, focus };
        logical.current = selection;
      }
    }
    if (followEdge.current) {
      const rowEl = rowElement(selection.focus.layer, selection.focus.row);
      const end = rowEl ? charEndOf(rowEl) : null;
      if (end != null && selection.focus.offset !== end) {
        selection = {
          anchor: selection.anchor,
          focus: { layer: selection.focus.layer, row: selection.focus.row, offset: end },
        };
        logical.current = selection;
      }
    }
    if (
      !followEdge.current &&
      selection.anchor.row === selection.focus.row &&
      selection.anchor.layer === selection.focus.layer
    ) {
      const rowEl = rowElement(selection.anchor.layer, selection.anchor.row);
      const charEnd = rowEl ? charEndOf(rowEl) : null;
      if (
        rowEl &&
        charEnd != null &&
        rangeOutsideWindow(
          selection.anchor.offset,
          selection.focus.offset,
          charStartOf(rowEl),
          charEnd,
        )
      ) {
        hidden.current = true;
        applying.current = true;
        try {
          if (dom.rangeCount > 0) dom.removeAllRanges();
        } finally {
          applying.current = false;
        }
        applied.current = null;
        return;
      }
    }
    hidden.current = false;
    // Split blank gaps have no data-diff-row; the caret snaps to a neighbor and
    // reverses the range. Hold the logical endpoints — do not follow the DOM.
    const inBlankGap =
      dragging.current && !!ptr && !clamped && !rowElAtPointer(selection.anchor.layer, ptr);
    const resolved = resolve(selection);
    if (!resolved) return;
    let { focus } = resolved;
    const { anchor } = resolved;
    if (
      dragging.current &&
      !followEdge.current &&
      !clamped &&
      !inBlankGap &&
      dom.focusNode &&
      root.contains(dom.focusNode)
    ) {
      focus = { node: dom.focusNode, offset: dom.focusOffset };
    }
    const desired = { anchor, focus };
    const previous = applied.current;
    if (previous && sameSignature(previous.desired, desired) && matches(dom, previous.actual))
      return;
    if (matches(dom, desired)) {
      applied.current = { desired, actual: desired };
      return;
    }
    applying.current = true;
    try {
      dom.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
      applied.current = { desired, actual: snapshot(dom) ?? desired };
    } finally {
      applying.current = false;
    }
  }, [scrollRef]);

  useLayoutEffect(() => {
    if (rowsRef.current !== rows) {
      rowsRef.current = rows;
      const root = scrollRef.current;
      const dom = window.getSelection();
      if (root && dom?.anchorNode && root.contains(dom.anchorNode)) dom.removeAllRanges();
      logical.current = null;
      applied.current = null;
      dragging.current = false;
      pointer.current = null;
      followEdge.current = false;
      hidden.current = false;
      repainting.current = false;
      return;
    }
    sync();
    repainting.current = false;
  });

  useEffect(() => {
    const read = () =>
      logical.current ? selectedDiffText(rowsRef.current, logical.current) : null;

    let panRaf = 0;
    let cancelled = false;
    const stopPan = () => {
      if (panRaf) cancelAnimationFrame(panRaf);
      panRaf = 0;
    };
    const stepPan = () => {
      panRaf = 0;
      if (cancelled || !dragging.current || !pointer.current) return;
      const selection = logical.current;
      if (!selection) return;
      const pane = selection.anchor.layer.closest<HTMLElement>('[data-diff-pane]');
      if (!pane?.isConnected) return;
      const dx = selectionEdgePan(pointer.current.x, pane.getBoundingClientRect().right);
      const rowEl = rowElement(selection.focus.layer, selection.focus.row);
      // Wrapped rows omit the window, so a drag past the pane must not pan.
      if (dx === 0 || !rowEl || rowEl.dataset.charEnd == null) {
        followEdge.current = false;
        return;
      }
      followEdge.current = true;
      panControllers.get(pane)?.(dx);
      sync();
      panRaf = requestAnimationFrame(stepPan);
    };

    const onSelectionChange = () => {
      const root = scrollRef.current;
      const dom = window.getSelection();
      if (!root || !dom) return;
      if (repainting.current || applying.current) return;
      if (followEdge.current) {
        sync();
        return;
      }
      if (applied.current && matches(dom, applied.current.actual)) return;
      if (dom.rangeCount === 0) {
        if (hidden.current) return;
        logical.current = null;
        return;
      }
      const a = locate(dom.anchorNode, dom.anchorOffset, root);
      const f = locate(dom.focusNode, dom.focusOffset, root);
      const previous = logical.current;
      const ptr = pointer.current;
      // Only when the pointer leaves the scroller — not when it crosses a split blank
      // gap (no data-diff-row on the empty pair side), which also reads as "outside".
      if (f.kind === 'outside' && dragging.current && ptr && pastEdge(root, ptr)) {
        const anchor = a.kind === 'row' ? a.endpoint : (previous?.anchor ?? null);
        if (!anchor) return;
        const focus = edgeEndpoint(anchor.layer, root, ptr);
        if (!focus || sameEndpoint(anchor, focus)) return;
        logical.current = { anchor, focus };
        sync();
        return;
      }
      // Blank pair side / chrome: caret snaps to a neighbor and would reverse the
      // selection — keep the last stable focus and re-assert it against the DOM.
      if (dragging.current && ptr && !pastEdge(root, ptr) && previous) {
        if (!rowElAtPointer(previous.anchor.layer, ptr)) {
          sync();
          return;
        }
      }
      if (a.kind === 'outside' || f.kind === 'outside') {
        if (dragging.current && ptr && !pastEdge(root, ptr) && previous) {
          sync();
          return;
        }
        logical.current = null;
        return;
      }
      if (dom.isCollapsed) return;
      if (a.kind === 'layer' && f.kind === 'layer') return;
      const anchor = a.kind === 'row' ? a.endpoint : (previous?.anchor ?? null);
      const focus = f.kind === 'row' ? f.endpoint : (previous?.focus ?? null);
      if (!anchor || !focus || sameEndpoint(anchor, focus)) return;
      logical.current = { anchor, focus };
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const root = scrollRef.current;
      if (!root || !(e.target instanceof Node) || !root.contains(e.target)) {
        logical.current = null;
        applied.current = null;
        hidden.current = false;
        return;
      }
      dragging.current = true;
      pointer.current = { x: e.clientX, y: e.clientY };
      if (e.shiftKey) return;
      logical.current = null;
      applied.current = null;
      hidden.current = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      pointer.current = { x: e.clientX, y: e.clientY };
      const root = scrollRef.current;
      const selection = logical.current;
      if (!root || !selection) return;
      if (pastEdge(root, pointer.current)) sync();
      // Fight caret snap while crossing a split blank gap.
      else if (!rowElAtPointer(selection.anchor.layer, pointer.current)) sync();
      const pane = selection.anchor.layer.closest<HTMLElement>('[data-diff-pane]');
      if (!pane) return;
      const dx = selectionEdgePan(pointer.current.x, pane.getBoundingClientRect().right);
      if ((dx !== 0 || followEdge.current) && !panRaf) panRaf = requestAnimationFrame(stepPan);
    };
    const endDrag = () => {
      if (!dragging.current) return;
      dragging.current = false;
      followEdge.current = false;
      pointer.current = null;
      stopPan();
      const dom = window.getSelection();
      if (dom && !hidden.current && (dom.rangeCount === 0 || dom.isCollapsed)) {
        logical.current = null;
        applied.current = null;
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      if (isEditable(document.activeElement)) return;
      const text = read();
      if (text === null) return;
      e.preventDefault();
      e.clipboardData?.setData('text/plain', text);
    };

    const root = scrollRef.current;
    if (root) readers.set(root, read);
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', endDrag, true);
    window.addEventListener('blur', endDrag);
    document.addEventListener('copy', onCopy);
    return () => {
      cancelled = true;
      stopPan();
      if (root && readers.get(root) === read) readers.delete(root);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', endDrag, true);
      window.removeEventListener('blur', endDrag);
      document.removeEventListener('copy', onCopy);
    };
  }, [scrollRef, sync]);
}
