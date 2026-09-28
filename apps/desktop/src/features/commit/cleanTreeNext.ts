export type CleanTreeAction = 'publish' | 'pull' | 'push';

/** One next step for an empty working tree. In sync returns no action. */
export function cleanTreeNext(input: { hasUpstream: boolean; ahead: number; behind: number }): {
  action: CleanTreeAction | null;
  note: string | null;
} {
  if (!input.hasUpstream) return { action: 'publish', note: null };
  const ahead = input.ahead > 0;
  const behind = input.behind > 0;
  if (ahead && behind) {
    return {
      action: 'pull',
      note: 'This branch has diverged from its upstream. Pull to update.',
    };
  }
  if (behind) return { action: 'pull', note: null };
  if (ahead) return { action: 'push', note: null };
  return { action: null, note: null };
}

export function cleanTreeActionLabel(action: CleanTreeAction): string {
  if (action === 'publish') return 'Publish';
  if (action === 'pull') return 'Pull';
  return 'Push';
}
