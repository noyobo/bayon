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
