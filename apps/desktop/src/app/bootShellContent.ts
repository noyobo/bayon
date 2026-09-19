/**
 * Labels for the pre-React `#boot-shell` tip. Keep the truncate / branch rules
 * in sync with the inline script in `index.html` (ADR-0023 / #130).
 */

export type BootShellLabels = {
  repoLabel: string | null;
  branchLabel: string | null;
  tipOid: string | null;
  tipSummary: string | null;
  tipAuthor: string | null;
};

type BootShellStamp = {
  path?: string | null;
  info?: {
    name?: string | null;
    headBranch?: string | null;
    isDetached?: boolean | null;
  } | null;
  tip?: {
    shortOid?: string | null;
    summary?: string | null;
    author?: { name?: string | null } | null;
  } | null;
};

const SUMMARY_MAX = 80;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function basename(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || path;
}

/** Map a boot stamp to chrome + tip labels. No tip → all null (empty plates). */
export function bootShellContent(boot: BootShellStamp | null | undefined): BootShellLabels {
  const empty: BootShellLabels = {
    repoLabel: null,
    branchLabel: null,
    tipOid: null,
    tipSummary: null,
    tipAuthor: null,
  };
  if (!boot?.tip) return empty;

  const repo =
    (boot.info?.name && boot.info.name.trim()) || (boot.path ? basename(boot.path) : '') || null;
  const branch = boot.info?.isDetached
    ? 'Detached'
    : (boot.info?.headBranch && boot.info.headBranch.trim()) || null;
  const oid = (boot.tip.shortOid || '').slice(0, 7) || null;
  const summary = truncate((boot.tip.summary || '').trim() || oid || '', SUMMARY_MAX) || null;
  const author = (boot.tip.author?.name && boot.tip.author.name.trim()) || null;

  return {
    repoLabel: repo,
    branchLabel: branch,
    tipOid: oid,
    tipSummary: summary,
    tipAuthor: author,
  };
}
