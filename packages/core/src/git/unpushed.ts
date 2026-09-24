/** Commits reachable from `headOid` but not from `upstreamOid` within a loaded window.
 * Demo / unit helper only — the real app uses engine `history_unpushed` (`upstream..HEAD`). */
export function unpushedAheadOids(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  headOid: string | null | undefined,
  upstreamOid: string | null | undefined,
  ahead = 0,
): Set<string> {
  if (!headOid || !upstreamOid || ahead <= 0 || headOid === upstreamOid) {
    return new Set();
  }

  const byOid = new Map(commits.map((c) => [c.oid, c]));

  if (!byOid.has(upstreamOid)) {
    // Upstream tip not loaded yet — approximate with first-parent × ahead.
    const out = new Set<string>();
    let oid: string | undefined = headOid;
    for (let i = 0; i < ahead && oid; i++) {
      if (!byOid.has(oid)) break;
      out.add(oid);
      oid = byOid.get(oid)?.parents[0];
    }
    return out;
  }

  const upstreamReachable = new Set<string>();
  const upStack = [upstreamOid];
  while (upStack.length > 0) {
    const oid = upStack.pop()!;
    if (upstreamReachable.has(oid)) continue;
    upstreamReachable.add(oid);
    const commit = byOid.get(oid);
    if (!commit) continue;
    for (const parent of commit.parents) upStack.push(parent);
  }

  const unpushed = new Set<string>();
  const seen = new Set<string>();
  const headStack = [headOid];
  while (headStack.length > 0) {
    const oid = headStack.pop()!;
    if (seen.has(oid) || upstreamReachable.has(oid)) continue;
    seen.add(oid);
    if (byOid.has(oid)) unpushed.add(oid);
    const commit = byOid.get(oid);
    if (!commit) continue;
    for (const parent of commit.parents) headStack.push(parent);
  }
  return unpushed;
}

/** Commits in `commits` reachable from `upstreamOid` but not from `headOid`, in input order.
 *  Empty when either tip is outside the loaded window — callers keep `behind` as the count.
 *  ponytail: a windowed graph can drop a parent link, so this list can be shorter than `behind`. */
export function commitsUpstreamNotHead(
  commits: ReadonlyArray<{ oid: string; parents: string[]; summary: string }>,
  headOid: string | null | undefined,
  upstreamOid: string | null | undefined,
): { oid: string; summary: string }[] {
  if (!headOid || !upstreamOid || headOid === upstreamOid) return [];
  const byOid = new Map(commits.map((commit) => [commit.oid, commit]));
  if (!byOid.has(headOid) || !byOid.has(upstreamOid)) return [];

  const onHead = new Set<string>();
  const headStack = [headOid];
  while (headStack.length > 0) {
    const oid = headStack.pop();
    if (!oid || onHead.has(oid)) continue;
    onHead.add(oid);
    const commit = byOid.get(oid);
    if (!commit) continue;
    for (const parent of commit.parents) headStack.push(parent);
  }

  const dropped = new Set<string>();
  const upStack = [upstreamOid];
  while (upStack.length > 0) {
    const oid = upStack.pop();
    if (!oid || dropped.has(oid) || onHead.has(oid)) continue;
    const commit = byOid.get(oid);
    if (!commit) continue;
    dropped.add(oid);
    for (const parent of commit.parents) upStack.push(parent);
  }

  return commits
    .filter((commit) => dropped.has(commit.oid))
    .map((commit) => ({ oid: commit.oid, summary: commit.summary }));
}

/** Parent to mixed-reset to, or null. Desktop Undo: only the newest unpushed commit, and only if it has a parent. */
export function undoLocalCommitTarget(
  headOid: string | null | undefined,
  parentOid: string | null | undefined,
  unpushedOids: readonly string[],
): string | null {
  if (!headOid || !parentOid) return null;
  if (unpushedOids[0] !== headOid) return null;
  return parentOid;
}

export function upstreamTipOid(
  branches: ReadonlyArray<{ name: string; isRemote: boolean; targetOid: string }>,
  upstream: string | null | undefined,
): string | null {
  if (!upstream) return null;
  return branches.find((b) => b.isRemote && b.name === upstream)?.targetOid ?? null;
}
