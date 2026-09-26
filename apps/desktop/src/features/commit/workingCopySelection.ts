/** One Changes path. Staged is the file's checkbox, not a field on the row. */

export function sideClickMods(event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): {
  shift: boolean;
  toggle: boolean;
} {
  return {
    shift: event.shiftKey,
    toggle: !event.shiftKey && (event.metaKey || event.ctrlKey),
  };
}

function indexOf(paths: readonly string[], path: string | null): number {
  if (!path) return -1;
  return paths.indexOf(path);
}

/** Inclusive range along `visible`. Paths outside that list (folded, filtered) stay out. */
export function rangeSides(
  anchor: string | null,
  clicked: string,
  visible: readonly string[],
): string[] {
  const to = indexOf(visible, clicked);
  if (to < 0) return [clicked];
  const from = indexOf(visible, anchor);
  if (from < 0) return [visible[to]];
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return visible.slice(lo, hi + 1);
}

export function applySideClick(
  primary: string | null,
  selected: readonly string[],
  clicked: string,
  visible: readonly string[],
  mods: { shift: boolean; toggle: boolean },
): { primary: string | null; selected: string[] } {
  if (mods.shift) {
    const anchor = indexOf(visible, primary) >= 0 ? primary : clicked;
    return { primary: anchor, selected: rangeSides(primary, clicked, visible) };
  }
  if (mods.toggle) return togglePath(selected, clicked);
  return { primary: clicked, selected: [clicked] };
}

function togglePath(
  selected: readonly string[],
  clicked: string,
): { primary: string | null; selected: string[] } {
  if (selected.includes(clicked)) {
    const next = selected.filter((path) => path !== clicked);
    return { primary: next[next.length - 1] ?? null, selected: next };
  }
  return { primary: clicked, selected: [...selected, clicked] };
}

/**
 * Shift+arrow. The anchor stays put. A non-contiguous set (from Command-clicks)
 * starts a fresh range one step from the anchor.
 */
export function shiftSelectStep(
  anchor: string | null,
  selected: readonly string[],
  direction: 1 | -1,
  visible: readonly string[],
): { selected: string[]; edge: string } | null {
  const anchorIdx = indexOf(visible, anchor);
  if (anchorIdx < 0 || !anchor) return null;
  const indexes = selected
    .map((path) => indexOf(visible, path))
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
  return { selected: visible.slice(lo, hi + 1), edge: visible[nextEnd] };
}

export function selectAllSides(visible: readonly string[]): string[] {
  return [...visible];
}

/** Right-click inside a multi-selection keeps it. A click outside collapses to that path. */
export function menuSides(
  selected: readonly string[],
  clicked: string,
): { replace: boolean; paths: string[] } {
  if (selected.length > 1 && selected.includes(clicked)) {
    return { replace: false, paths: [...selected] };
  }
  return { replace: true, paths: [clicked] };
}

/** One row. Any staged content discards back to HEAD; unstaged-only restores the worktree. */
export function discardRequests(
  files: readonly { path: string; staged: string | null; unstaged: string | null }[],
): { file: string; staged: boolean }[] {
  return files.map((file) => ({
    file: file.path,
    staged: file.staged != null && file.unstaged !== 'conflicted',
  }));
}
