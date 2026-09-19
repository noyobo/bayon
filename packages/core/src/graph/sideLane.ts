/**
 * True when `oid` sits on a lane other than HEAD's — the Graph's "other
 * branch" signal for opening MultiDiff instead of Inspector → Diff.
 */
export function isSideLaneOid(
  oid: string,
  rows: readonly { node: { oid: string; lane: number } }[],
  headOid: string | null | undefined,
): boolean {
  const headLane = (headOid && rows.find((r) => r.node.oid === headOid)?.node.lane) ?? 0;
  const lane = rows.find((r) => r.node.oid === oid)?.node.lane;
  return lane !== undefined && lane !== headLane;
}
