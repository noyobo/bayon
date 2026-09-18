import { defaultBranchName } from '../git/switchBranches';
import type { BranchInfo } from '../git/types';

/** What the Graph walks — Cursor's SCM graph filter: `auto`, every ref, or one picked ref. */
export type GraphScope = { kind: 'auto' } | { kind: 'all' } | { kind: 'ref'; name: string };

interface ScopeRepo {
  headBranch: string | null;
  isDetached: boolean;
}

/**
 * Cursor's `auto` filter: the current branch, its upstream, and the branch it
 * forked from. A branch that is behind then shows its own history plus what it
 * is behind on, not every unrelated branch in the repository.
 *
 * ponytail: the base is the local `main`/`master` heuristic (`defaultBranchName`),
 * not Cursor's `branch.<name>.vscode-merge-base` → reflog `branch: Created from`
 * chain. Upgrade path is resolving it in the engine, where the reflog lives.
 */
export function autoGraphRefs(repo: ScopeRepo | null, branches: readonly BranchInfo[]): string[] {
  const head = repo && !repo.isDetached ? repo.headBranch : null;
  if (!head) return ['HEAD'];

  const refs = [`refs/heads/${head}`];
  const upstream = branches.find((b) => !b.isRemote && b.name === head)?.upstream;
  if (upstream) refs.push(`refs/remotes/${upstream}`);

  const baseName = defaultBranchName(branches);
  if (baseName !== null && baseName !== head) {
    const base = branches.find((b) => !b.isRemote && b.name === baseName);
    const baseRef = base?.upstream ? `refs/remotes/${base.upstream}` : `refs/heads/${baseName}`;
    if (!refs.includes(baseRef)) refs.push(baseRef);
  }
  return refs;
}

/** Walk tips for a scope. `all` is the empty list the engine reads as every ref. */
export function graphScopeRefs(
  scope: GraphScope,
  repo: ScopeRepo | null,
  branches: readonly BranchInfo[],
): string[] {
  if (scope.kind === 'all') return [];
  if (scope.kind === 'ref') return [scope.name];
  return autoGraphRefs(repo, branches);
}
