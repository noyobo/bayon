import { type DeleteReportSkip, deleteFailure } from '@bayon/core';
import { notifyDeleted, playSystemSound } from '@/shared/opFeedback';

export type DeleteSkipRow = DeleteReportSkip;

export interface DeleteBatchPass {
  title: string;
  description: string;
}

export interface DeleteBatchOutcome {
  deleted: string[];
  failed: { name: string; error: unknown }[];
}

/** Classified skip row: a short reason for the list, raw text for Copy details. */
export function deleteSkipRow(name: string, error: unknown): DeleteSkipRow {
  const failure = deleteFailure(error);
  return { name, reason: failure.reason, details: failure.details };
}

/**
 * One blocking pass over `names`. Keeps going after a failure so one refused
 * branch cannot swallow the rest of the batch.
 */
export async function runDeleteBatch(
  names: string[],
  pass: DeleteBatchPass,
  step: (name: string) => Promise<unknown>,
): Promise<DeleteBatchOutcome> {
  const { startDeleteProgress } = await import('@/components/deleteProgressDialog');
  const progress = startDeleteProgress(pass.title, pass.description, names);
  const deleted: string[] = [];
  const failed: { name: string; error: unknown }[] = [];
  try {
    for (const name of names) {
      try {
        await step(name);
        deleted.push(name);
        progress.mark(name, 'done');
      } catch (error) {
        failed.push({ name, error });
        progress.mark(name, 'failed');
      }
    }
  } finally {
    progress.stop();
  }
  return { deleted, failed };
}

/** Clean runs stay a toast; anything skipped gets the structured report. */
export async function reportDeleteOutcome(
  deleted: string[],
  skipped: DeleteSkipRow[],
  successMessage?: string,
): Promise<void> {
  if (deleted.length === 0 && skipped.length === 0) return;
  if (skipped.length === 0) {
    notifyDeleted(
      successMessage ??
        (deleted.length === 1 ? `Deleted ${deleted[0]}` : `Deleted ${deleted.length} branches`),
    );
    return;
  }
  if (deleted.length > 0) playSystemSound('item-deleted');
  const { showDeleteResult } = await import('@/components/deleteResultDialog');
  await showDeleteResult({ deleted, skipped });
}
