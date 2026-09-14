/** Next commit-list cursor. `oid: null` is WIP. `null` return is a no-op. */
export function nextGraphCursor(
  selectedOid: string | null,
  oids: string[],
  step: 1 | -1 | 'home' | 'end',
  hasWip: boolean,
): { oid: string | null; index: number | null } | null {
  if (oids.length === 0 && !hasWip) return null;
  if (step === 'home') {
    if (hasWip) return { oid: null, index: null };
    return oids[0] ? { oid: oids[0], index: 0 } : null;
  }
  if (step === 'end') {
    return oids.length ? { oid: oids[oids.length - 1], index: oids.length - 1 } : null;
  }
  if (selectedOid === null) {
    if (hasWip || step === 1) return step === 1 && oids[0] ? { oid: oids[0], index: 0 } : null;
    return oids.length ? { oid: oids[oids.length - 1], index: oids.length - 1 } : null;
  }
  const current = oids.indexOf(selectedOid);
  if (current < 0) return step === 1 && oids[0] ? { oid: oids[0], index: 0 } : null;
  if (current === 0 && step === -1) return hasWip ? { oid: null, index: null } : null;
  const next = current + step;
  if (next < 0 || next >= oids.length) return null;
  return { oid: oids[next], index: next };
}
