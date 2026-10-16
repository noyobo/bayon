export function externalConflictState(
  original: string | null,
  current: string,
  conflicted: boolean,
  hasDraft: boolean,
): 'unchanged' | 'reload' | 'changed' | 'resolved' {
  if (!conflicted) return 'resolved';
  if (original === null) return 'reload';
  if (original === current) return 'unchanged';
  return hasDraft ? 'changed' : 'reload';
}
