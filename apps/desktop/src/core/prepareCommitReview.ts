import type { CommitFileInfo, FileDiff } from '@bayon/core';
import { ipc } from './ipc';
import { logger } from './logger';

type ReviewReader = {
  commitFiles: (repo: string, oid: string) => Promise<CommitFileInfo[]>;
  commitFileDiff: typeof ipc.commitFileDiff;
  diffFileText: typeof ipc.diffFileText;
};

/** Prepare resources without changing selection; the Inspector still owns which file opens. */
export async function prepareCommitReview(
  repo: string,
  oid: string,
  preferredPath: string | undefined,
  ignoreWhitespace: boolean,
  current: () => boolean,
  reader: ReviewReader = ipc,
): Promise<FileDiff | null> {
  const started = performance.now();
  void logger.perf('commit.prepare-start', {
    path: repo,
    oid,
    file: preferredPath ?? null,
    at_ms: Math.round(started),
  });
  const files = await reader.commitFiles(repo, oid);
  if (!current()) return null;
  const file = files.find((item) => item.path === preferredPath) ?? files[0];
  if (!file) return null;
  const [diff] = await Promise.all([
    reader.commitFileDiff(
      repo,
      file.sourceOid ?? oid,
      file.path,
      file.oldPath,
      undefined,
      ignoreWhitespace,
    ),
    reader.diffFileText(repo, file.path, file.sourceOid ?? oid, false).catch(() => null),
  ]);
  void logger.perf('commit.prepare-end', {
    path: repo,
    oid,
    file: file.path,
    at_ms: Math.round(performance.now()),
    duration_ms: Math.round(performance.now() - started),
    cancelled: !current(),
  });
  return current() ? diff : null;
}
