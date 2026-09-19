/**
 * One-shot "open the first file when the listing arrives" for Tip Frame continuity.
 * Working Copy and Commit details share this decision; each panel still runs the open.
 */
export type FirstFileOpenDecision = 'wait' | 'disarm' | 'open';

export function firstFileOpenDecision(input: {
  armed: boolean;
  /** null while the listing has not arrived. */
  listingCount: number | null;
  /** Working Copy: WIP is the Graph subject. Commit details: this commit is shown. */
  subjectOwns: boolean;
  dockEmpty: boolean;
  /** Tip Frame still provisional — wait so Diff does not race the tip paint. */
  repoSettled: boolean;
}): FirstFileOpenDecision {
  if (!input.armed) return 'wait';
  if (!input.repoSettled || input.listingCount === null) return 'wait';
  if (!input.subjectOwns || !input.dockEmpty || input.listingCount === 0) return 'disarm';
  return 'open';
}
