export function replaceRepoTabPaths(
  tabs: string[],
  currentPath: string,
  nextPath: string,
): string[] {
  if (currentPath === nextPath) return tabs;
  const currentIndex = tabs.indexOf(currentPath);
  if (currentIndex < 0) return tabs.includes(nextPath) ? tabs : [...tabs, nextPath];
  const next = tabs.filter((path) => path !== currentPath && path !== nextPath);
  next.splice(Math.min(currentIndex, next.length), 0, nextPath);
  return next;
}

/** Pinned tabs stay left of unpinned ones; drop pins that are no longer open. */
export function orderRepoTabs(
  repoTabs: string[],
  pinned: string[],
): { repoTabs: string[]; pinnedTabs: string[] } {
  const seen = new Set<string>();
  const pinnedTabs: string[] = [];
  for (const path of pinned) {
    if (repoTabs.includes(path) && !seen.has(path)) {
      seen.add(path);
      pinnedTabs.push(path);
    }
  }
  return {
    repoTabs: [...pinnedTabs, ...repoTabs.filter((path) => !seen.has(path))],
    pinnedTabs,
  };
}

export function pinPath(
  repoTabs: string[],
  pinned: string[],
  path: string,
): { repoTabs: string[]; pinnedTabs: string[] } {
  if (!repoTabs.includes(path) || pinned.includes(path)) {
    return orderRepoTabs(repoTabs, pinned);
  }
  return orderRepoTabs(repoTabs, [...pinned, path]);
}

export function unpinPath(
  repoTabs: string[],
  pinned: string[],
  path: string,
): { repoTabs: string[]; pinnedTabs: string[] } {
  return orderRepoTabs(
    repoTabs,
    pinned.filter((item) => item !== path),
  );
}

export function dropRepoTab(
  repoTabs: string[],
  pinned: string[],
  path: string,
): { repoTabs: string[]; pinnedTabs: string[] } {
  return orderRepoTabs(
    repoTabs.filter((item) => item !== path),
    pinned.filter((item) => item !== path),
  );
}

/** Keep this tab and every pin; drop the rest. */
export function closeOtherRepoTabs(
  repoTabs: string[],
  pinned: string[],
  keep: string,
): { repoTabs: string[]; pinnedTabs: string[] } {
  return orderRepoTabs(
    repoTabs.filter((path) => path === keep || pinned.includes(path)),
    pinned,
  );
}

/** Free tabs after `from` (pins to the right stay). */
export function unpinnedAfter(repoTabs: string[], pinned: string[], from: string): string[] {
  const index = repoTabs.indexOf(from);
  if (index < 0) return [];
  return repoTabs.slice(index + 1).filter((path) => !pinned.includes(path));
}

/** Drop free tabs to the right of `from`; pins stay. */
export function closeTabsToTheRight(
  repoTabs: string[],
  pinned: string[],
  from: string,
): { repoTabs: string[]; pinnedTabs: string[] } {
  const index = repoTabs.indexOf(from);
  if (index < 0) return orderRepoTabs(repoTabs, pinned);
  return orderRepoTabs(
    repoTabs.filter((path, i) => i <= index || pinned.includes(path)),
    pinned,
  );
}

/** Same-group reorder only — a free tab cannot land among pins. */
export function clampMove(
  repoTabs: string[],
  pinned: string[],
  from: string,
  to: string,
): string[] {
  const fromIdx = repoTabs.indexOf(from);
  const toIdx = repoTabs.indexOf(to);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return repoTabs;
  const pinnedSet = new Set(pinned);
  if (pinnedSet.has(from) !== pinnedSet.has(to)) return repoTabs;
  const next = [...repoTabs];
  next.splice(fromIdx, 1);
  next.splice(toIdx, 0, from);
  return next;
}

/** Only an explicit missing result closes a tab; incomplete checks keep it open. */
export function missingRepoTabs(tabs: readonly string[], exists: readonly boolean[]): string[] {
  return tabs.filter((_, index) => exists[index] === false);
}

export function missingRepoTabsNotice(paths: readonly string[]): string {
  const names = paths.map((path) => path.split(/[\\/]/).filter(Boolean).pop() ?? path);
  if (paths.length === 1) return `Closed the ${names[0]} tab: its folder no longer exists`;
  return `Closed tabs whose folders no longer exist: ${names.join(', ')}`;
}
