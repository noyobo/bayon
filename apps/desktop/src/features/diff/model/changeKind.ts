export type SplitConnectorKind = 'addition' | 'deletion' | 'change';

export function pairConnectorKind(row: {
  kind: string;
  left?: { kind: string } | null;
  right?: { kind: string } | null;
}): SplitConnectorKind | null {
  if (row.kind !== 'pair') return null;
  const left = row.left && row.left.kind !== 'context';
  const right = row.right && row.right.kind !== 'context';
  if (!left && !right) return null;
  if (left && right) return 'change';
  if (left) return 'deletion';
  return 'addition';
}
