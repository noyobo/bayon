import { defaultBranchName } from '../git/switchBranches';
import type { BranchInfo } from '../git/types';

/** What the Graph walks — current branch, every ref, or one or more picked branches. */
export type GraphScope = { kind: 'auto' } | { kind: 'all' } | { kind: 'refs'; names: string[] };

/** Older sessions stored a single picked ref as `{ kind: 'ref', name }`. */
export function normalizeGraphScope(scope: unknown): GraphScope {
  if (!scope || typeof scope !== 'object') return { kind: 'auto' };
  const kind = (scope as { kind?: string }).kind;
  if (kind === 'all') return { kind: 'all' };
  if (kind === 'auto') return { kind: 'auto' };
  if (kind === 'refs') {
    const names = (scope as { names?: unknown }).names;
    const clean = Array.isArray(names)
      ? names.filter((name): name is string => typeof name === 'string' && name.length > 0)
      : [];
    return clean.length > 0 ? { kind: 'refs', names: clean } : { kind: 'auto' };
  }
  if (kind === 'ref') {
    const name = (scope as { name?: unknown }).name;
    return typeof name === 'string' && name ? { kind: 'refs', names: [name] } : { kind: 'auto' };
  }
  return { kind: 'auto' };
}

interface ScopeRepo {
  headBranch: string | null;
  isDetached: boolean;
}

/**
 * Cursor's `auto` filter: the current branch, its upstream, and the branch it
 * forked from. A branch that is behind then shows its own history plus what it
 * is behind on, not every unrelated branch in the repository.
 *
 * `incoming: false` walks only the current branch, the same set as
 * `git log --oneline --decorate --graph`: no upstream, no base. All-branches
 * and picked branches ignore the flag.
 *
 * ponytail: the base is the local `main`/`master` heuristic (`defaultBranchName`),
 * not Cursor's `branch.<name>.vscode-merge-base` → reflog `branch: Created from`
 * chain. Upgrade path is resolving it in the engine, where the reflog lives.
 */
export function autoGraphRefs(
  repo: ScopeRepo | null,
  branches: readonly BranchInfo[],
  options?: { incoming?: boolean },
): string[] {
  const head = repo && !repo.isDetached ? repo.headBranch : null;
  if (!head) return ['HEAD'];

  const refs = [`refs/heads/${head}`];
  if (options?.incoming === false) return refs;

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
  options?: { incoming?: boolean },
): string[] {
  const normalized = normalizeGraphScope(scope);
  if (normalized.kind === 'all') return [];
  if (normalized.kind === 'refs') return normalized.names;
  return autoGraphRefs(repo, branches, options);
}
