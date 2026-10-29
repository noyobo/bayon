export interface DeleteReportSkip {
  name: string;
  reason: string;
  details?: string;
}

export function deleteReportTitle(deleted: number, skipped: number): string {
  const branches = (count: number) => `${count} branch${count === 1 ? '' : 'es'}`;
  if (skipped === 0) return `Deleted ${branches(deleted)}`;
  if (deleted === 0) return `Nothing deleted — ${branches(skipped)} skipped`;
  return `Deleted ${deleted} · Skipped ${skipped}`;
}

/** Plain-text report behind Copy details: one line per branch, raw text beneath. */
export function deleteReportText(deleted: string[], skipped: DeleteReportSkip[]): string {
  const lines: string[] = [`Deleted ${deleted.length}`];
  for (const name of deleted) lines.push(`  ${name}`);
  lines.push(`Skipped ${skipped.length}`);
  for (const row of skipped) {
    lines.push(`  ${row.name}: ${row.reason}`);
    if (row.details && row.details !== row.reason) {
      for (const detail of row.details.split('\n')) {
        if (detail.trim()) lines.push(`    ${detail.trim()}`);
      }
    }
  }
  return lines.join('\n');
}
