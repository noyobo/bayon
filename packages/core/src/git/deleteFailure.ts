/** Why a branch delete was refused, and the one line the result dialog shows. */
export type DeleteFailureKind =
  | 'protected_branch'
  | 'not_fully_merged'
  | 'no_remote'
  | 'auth_denied'
  | 'remote_missing'
  | 'server_rejected'
  | 'other';

export interface DeleteFailure {
  kind: DeleteFailureKind;
  /** One line for the result row. */
  reason: string;
  /** Raw engine / server output, kept for Copy details. */
  details: string;
}

export const DELETE_FAILURE_REASON: Record<DeleteFailureKind, string> = {
  protected_branch: 'Protected on the remote — delete it on the web interface',
  not_fully_merged: 'Not fully merged into HEAD',
  no_remote: 'No remote to delete',
  auth_denied: 'No permission to delete on the remote',
  remote_missing: 'Remote branch no longer exists',
  server_rejected: 'The remote refused the delete',
  other: 'Delete failed',
};

const DETAIL_FALLBACK = 'Delete failed';

const PROTECTED = /protected branch|protected branches|protected_branch|GH006/i;
const AUTH_DENIED =
  /permission denied|authentication failed|could not read (?:username|password)|access denied|not authorized|403 forbidden|insufficient permission/i;
const REMOTE_MISSING = /remote ref does not exist|couldn't find remote ref|no such remote ref/i;
const NOT_MERGED = /not fully merged/i;
const SERVER_REJECTED = /pre-receive hook declined|hook declined|remote rejected/i;

export function deleteFailureKind(message: string): DeleteFailureKind {
  if (PROTECTED.test(message)) return 'protected_branch';
  if (NOT_MERGED.test(message)) return 'not_fully_merged';
  if (REMOTE_MISSING.test(message)) return 'remote_missing';
  if (AUTH_DENIED.test(message)) return 'auth_denied';
  if (SERVER_REJECTED.test(message)) return 'server_rejected';
  return 'other';
}

/** First meaningful line of an engine failure, stripped of the transport prefixes. */
export function deleteFailureHeadline(details: string): string {
  const first = details
    .split('\n')
    .map((row) =>
      row
        .trim()
        .replace(/^(?:push|delete) failed:\s*/i, '')
        .replace(/^remote:\s*/i, '')
        .trim(),
    )
    .find((row) => row.length > 0);
  if (!first) return DETAIL_FALLBACK;
  return first.length > 120 ? `${first.slice(0, 117)}…` : first;
}

function detailsOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error ?? '');
}

export function deleteFailure(error: unknown): DeleteFailure {
  const details = detailsOf(error);
  const kind = deleteFailureKind(details);
  return {
    kind,
    reason: kind === 'other' ? deleteFailureHeadline(details) : DELETE_FAILURE_REASON[kind],
    details,
  };
}
