/** Next commit-list cursor. `oid: null` is WIP. `null` return is a no-op. */
export function nextGraphCursor(
  selectedOid: string | null,
  oids: string[],
  step: 1 | -1 | 'home' | 'end',
  hasWip: boolean,
  /** When set, only these oids are visited (WIP is skipped). */
  selectable: ReadonlySet<string> | null = null,
): { oid: string | null; index: number | null } | null {
  const ok = (oid: string) => !selectable || selectable.has(oid);
  const wipOk = hasWip && !selectable;

  if (oids.length === 0 && !wipOk) return null;

  if (step === 'home') {
    if (wipOk) return { oid: null, index: null };
    const index = oids.findIndex(ok);
    return index >= 0 ? { oid: oids[index]!, index } : null;
  }
  if (step === 'end') {
    for (let i = oids.length - 1; i >= 0; i--) {
      if (ok(oids[i]!)) return { oid: oids[i]!, index: i };
    }
    return null;
  }

  if (selectedOid === null) {
    if (step === -1) return null;
    const index = oids.findIndex(ok);
    return index >= 0 ? { oid: oids[index]!, index } : null;
  }

  const current = oids.indexOf(selectedOid);
  if (current < 0) {
    const index = oids.findIndex(ok);
    return index >= 0 ? { oid: oids[index]!, index } : null;
  }

  if (step === 1) {
    for (let i = current + 1; i < oids.length; i++) {
      if (ok(oids[i]!)) return { oid: oids[i]!, index: i };
    }
    return null;
  }

  for (let i = current - 1; i >= 0; i--) {
    if (ok(oids[i]!)) return { oid: oids[i]!, index: i };
  }
  if (wipOk) return { oid: null, index: null };
  return null;
}
