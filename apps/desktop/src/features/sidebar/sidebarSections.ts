export const SIDEBAR_SECTIONS = [
  'branches',
  'worktrees',
  'pullRequests',
  'remotes',
  'tags',
  'stashes',
  'submodules',
] as const;

export type SidebarSectionId = (typeof SIDEBAR_SECTIONS)[number];

export function sidebarSectionDefaults(
  preview: boolean,
  hasStashes: boolean,
): Record<SidebarSectionId, boolean> {
  return {
    branches: true,
    worktrees: true,
    pullRequests: true,
    remotes: preview,
    tags: preview,
    stashes: hasStashes,
    submodules: false,
  };
}

export function sidebarCanCollapse(anySectionOpen: boolean, folderCount: number): boolean {
  return anySectionOpen || folderCount > 0;
}
