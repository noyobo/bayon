import { toast } from 'sonner';

/**
 * Graph menu actions toast on an outcome. `false` is a cancel. `undefined` is a
 * network op that did not start — void commands must return `{ status: 'ok' }`.
 */
export function graphActionAnnounces(
  result: { status?: string; message?: string } | false | undefined,
): result is { status?: string; message?: string } {
  return result !== false && result !== undefined;
}

export function toastOutcome(
  outcome: { status?: string; message?: string } | undefined,
  fallback: string,
): void {
  if (outcome?.status === 'conflicts') toast.warning(outcome.message ?? fallback);
  else if (outcome?.status === 'up_to_date') toast.info(outcome.message ?? fallback);
  else toast.success(outcome?.message ?? fallback);
}
