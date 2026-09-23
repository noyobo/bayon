/** Next commit-list cursor. `null` return is a no-op. */
export function nextGraphCursor(
  selectedOid: string | null,
  oids: string[],
  step: 1 | -1 | 'home' | 'end',
  /** When set, only these oids are visited. */
  selectable: ReadonlySet<string> | null = null,
): { oid: string; index: number } | null {
  const ok = (oid: string) => !selectable || selectable.has(oid);

  if (oids.length === 0) return null;

  if (step === 'home') {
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
  return null;
}
