export function upstreamRemoteOf(headUpstream: string | null | undefined): string | null {
  const name = headUpstream?.split('/')[0];
  return name ? name : null;
}

/** Branch upstream, then `origin`, then the first remote. */
export function pickRemote<T extends { name: string }>(
  remotes: readonly T[],
  headUpstream: string | null | undefined,
): T | null {
  if (remotes.length === 0) return null;
  const upstreamRemote = upstreamRemoteOf(headUpstream);
  if (upstreamRemote) {
    const match = remotes.find((remote) => remote.name === upstreamRemote);
    if (match) return match;
  }
  return remotes.find((remote) => remote.name === 'origin') ?? remotes[0];
}

/** Publishing a branch establishes tracking; later pushes preserve it. */
export function pushSetsUpstream(headUpstream: string | null | undefined): boolean {
  return !headUpstream;
}
