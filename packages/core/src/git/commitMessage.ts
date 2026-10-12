export interface CommitMessageParts {
  summary: string;
  body: string;
}

export type CommitInclusionState = boolean | 'indeterminate';

export function commitInclusionState(
  files: readonly { staged: unknown; unstaged: unknown }[],
): CommitInclusionState {
  if (files.length === 0) return false;
  if (files.every((file) => !!file.staged && !file.unstaged)) return true;
  if (files.some((file) => !!file.staged)) return 'indeterminate';
  return false;
}

export function splitCommitMessage(message: string): CommitMessageParts {
  const normalized = message.replace(/\r\n/g, '\n');
  const newline = normalized.indexOf('\n');
  if (newline === -1) return { summary: normalized, body: '' };
  const summary = normalized.slice(0, newline);
  const rest = normalized.slice(newline + 1);
  return { summary, body: rest.startsWith('\n') ? rest.slice(1) : rest };
}

export function joinCommitMessage(summary: string, body: string): string {
  const line = summary.replace(/\r?\n/g, ' ');
  if (body.length === 0) return line;
  return `${line}\n\n${body}`;
}

/** True when amend would change HEAD (edited message and/or staged files). */
export function amendHasWork(
  draft: string,
  headMessage: string | null,
  stagedCount: number,
): boolean {
  if (stagedCount > 0) return true;
  const next = draft.trim();
  if (!next) return false;
  if (headMessage == null) return true;
  return next !== headMessage.trim();
}

export interface CommitButtonOptions {
  committing: boolean;
  summary: string;
  amend: boolean;
  amendReady: boolean;
  stagedCount: number;
  isMerge: boolean;
  allowEmpty?: boolean;
  hasConflicts?: boolean;
}

export function commitNeedsSelection(
  opts: Pick<CommitButtonOptions, 'stagedCount' | 'amend' | 'isMerge' | 'allowEmpty'>,
): boolean {
  return opts.stagedCount === 0 && !opts.amend && !opts.isMerge && !opts.allowEmpty;
}

/** One source for disabled state and the action that unlocks committing. */
export function commitBlockReason(opts: CommitButtonOptions): string | null {
  if (opts.committing) return 'Committing…';
  // Same guards as the Commit button `disabled` expression, in the same spirit:
  // tell the user the action that unlocks the button.
  if (opts.hasConflicts) return 'Resolve conflicts before committing';
  if (opts.amend && !opts.amendReady) return 'Select files or edit the message to amend';
  if (commitNeedsSelection(opts)) return 'Select files to commit';
  if (!opts.summary.trim() && !opts.amend) return 'Enter a commit message';
  return null;
}

/** Hover guidance includes the same reason shown beside a blocked button. */
export function commitButtonHint(opts: CommitButtonOptions): string {
  const blocked = commitBlockReason(opts);
  if (blocked) return blocked;
  if (opts.amend) return 'Amend the tip commit';
  if (opts.isMerge) return 'Complete the merge';
  if (opts.allowEmpty) return 'Create empty commit';
  return 'Commit selected changes';
}
