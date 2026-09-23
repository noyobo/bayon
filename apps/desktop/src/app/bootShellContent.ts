/**
 * Toolbar labels for the pre-React `#boot-shell`. Keep the branch rules in
 * sync with the inline script in `index.html` (ADR-0023 / #130).
 * Changes plates stay empty — the shell does not paint a Graph tip row.
 */

export type BootShellLabels = {
  repoLabel: string | null;
  branchLabel: string | null;
};

type BootShellStamp = {
  path?: string | null;
  info?: {
    name?: string | null;
    headBranch?: string | null;
    isDetached?: boolean | null;
  } | null;
  tip?: unknown;
};

function basename(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || path;
}

/** Map a boot stamp to toolbar labels. No tip → all null (empty chrome). */
export function bootShellContent(boot: BootShellStamp | null | undefined): BootShellLabels {
  const empty: BootShellLabels = { repoLabel: null, branchLabel: null };
  if (!boot?.tip) return empty;

  const repo =
    (boot.info?.name && boot.info.name.trim()) || (boot.path ? basename(boot.path) : '') || null;
  const branch = boot.info?.isDetached
    ? 'Detached'
    : (boot.info?.headBranch && boot.info.headBranch.trim()) || null;

  return { repoLabel: repo, branchLabel: branch };
}
