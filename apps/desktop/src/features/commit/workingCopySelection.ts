/** One Changes row. A path with both sides is two rows. */

export interface SideRef {
  path: string;
  staged: boolean;
}

export function sameSide(a: SideRef | null | undefined, b: SideRef | null | undefined): boolean {
  return !!a && !!b && a.path === b.path && a.staged === b.staged;
}

export function sideClickMods(event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): {
  shift: boolean;
  toggle: boolean;
} {
  return {
    shift: event.shiftKey,
    toggle: !event.shiftKey && (event.metaKey || event.ctrlKey),
  };
}

function copySide(side: SideRef): SideRef {
  return { path: side.path, staged: side.staged };
}

function indexOf(sides: readonly SideRef[], side: SideRef | null): number {
  if (!side) return -1;
  return sides.findIndex((item) => sameSide(item, side));
}

/** Inclusive range along `visible`. Sides outside that list (folded, filtered) stay out. */
export function rangeSides(
  anchor: SideRef | null,
  clicked: SideRef,
  visible: readonly SideRef[],
): SideRef[] {
  const to = indexOf(visible, clicked);
  if (to < 0) return [copySide(clicked)];
  const from = indexOf(visible, anchor);
  if (from < 0) return [copySide(visible[to])];
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return visible.slice(lo, hi + 1).map(copySide);
}

export function applySideClick(
  primary: SideRef | null,
  selected: readonly SideRef[],
  clicked: SideRef,
  visible: readonly SideRef[],
  mods: { shift: boolean; toggle: boolean },
): { primary: SideRef | null; selected: SideRef[] } {
  if (mods.shift) {
    const anchor = indexOf(visible, primary) >= 0 ? primary : clicked;
    return { primary: anchor, selected: rangeSides(primary, clicked, visible) };
  }
  if (mods.toggle) return toggleSide(selected, clicked);
  return { primary: clicked, selected: [copySide(clicked)] };
}

function toggleSide(
  selected: readonly SideRef[],
  clicked: SideRef,
): { primary: SideRef | null; selected: SideRef[] } {
  if (selected.some((side) => sameSide(side, clicked))) {
    const next = selected.filter((side) => !sameSide(side, clicked)).map(copySide);
    return { primary: next[next.length - 1] ?? null, selected: next };
  }
  return { primary: clicked, selected: [...selected.map(copySide), copySide(clicked)] };
}

/**
 * Shift+arrow. The anchor stays put. A non-contiguous set (from Command-clicks)
 * starts a fresh range one step from the anchor.
 */
export function shiftSelectStep(
  anchor: SideRef | null,
  selected: readonly SideRef[],
  direction: 1 | -1,
  visible: readonly SideRef[],
): { selected: SideRef[]; edge: SideRef } | null {
  const anchorIdx = indexOf(visible, anchor);
  if (anchorIdx < 0 || !anchor) return null;
  const indexes = selected
    .map((side) => indexOf(visible, side))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b);
  const contiguous =
    indexes.length > 0 &&
    indexes[indexes.length - 1] - indexes[0] + 1 === indexes.length &&
    (indexes[0] === anchorIdx || indexes[indexes.length - 1] === anchorIdx);
  const endIdx = contiguous
    ? indexes[0] === anchorIdx
      ? indexes[indexes.length - 1]
      : indexes[0]
    : anchorIdx;
  const nextEnd = Math.min(visible.length - 1, Math.max(0, endIdx + direction));
  const lo = Math.min(anchorIdx, nextEnd);
  const hi = Math.max(anchorIdx, nextEnd);
  const range = visible.slice(lo, hi + 1).map(copySide);
  return { selected: range, edge: copySide(visible[nextEnd]) };
}

export function selectAllSides(visible: readonly SideRef[]): SideRef[] {
  return visible.map(copySide);
}

/** Right-click inside a multi-selection keeps it. A click outside collapses to that row. */
export function menuSides(
  selected: readonly SideRef[],
  clicked: SideRef,
): { replace: boolean; sides: SideRef[] } {
  if (selected.length > 1 && selected.some((side) => sameSide(side, clicked))) {
    return { replace: false, sides: selected.map(copySide) };
  }
  return { replace: true, sides: [copySide(clicked)] };
}

/** One request per path. Selecting both sides discards back to HEAD. */
export function discardRequests(sides: readonly SideRef[]): { file: string; staged: boolean }[] {
  const staged = new Map<string, boolean>();
  const order: string[] = [];
  for (const side of sides) {
    const previous = staged.get(side.path);
    if (previous === undefined) order.push(side.path);
    staged.set(side.path, (previous ?? false) || side.staged);
  }
  return order.map((file) => ({ file, staged: staged.get(file) ?? false }));
}
