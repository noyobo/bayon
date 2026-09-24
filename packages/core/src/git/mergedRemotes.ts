/** Remote branch names safe to delete: merged into the remote default, not that default, not HEAD's upstream. */
export function deletableMergedRemotes(
  names: readonly string[],
  remote: string,
  defaultBranch: string,
  currentUpstream: string | null,
): string[] {
  const prefix = `${remote}/`;
  const own = currentUpstream?.startsWith(prefix) ? currentUpstream.slice(prefix.length) : null;
  return names.filter((name) => name !== defaultBranch && name !== own && name !== 'HEAD');
}
