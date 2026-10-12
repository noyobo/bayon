import type { FileDiff } from '@bayon/core';

/** Pending reads are shared; resolved documents are retained by byte budget, not file count. */
export function createReviewCache<T>(budget: number, weight: (value: T) => number) {
  const entries = new Map<string, { promise: Promise<T>; bytes: number; pending: boolean }>();
  let bytes = 0;
  return {
    read(key: string, load: () => Promise<T>): Promise<T> {
      const hit = entries.get(key);
      if (hit) {
        entries.delete(key);
        entries.set(key, hit);
        return hit.promise;
      }
      const entry = { promise: Promise.resolve().then(load), bytes: 0, pending: true };
      entries.set(key, entry);
      void entry.promise.then(
        (value) => {
          entry.pending = false;
          entry.bytes = weight(value);
          bytes += entry.bytes;
          for (const [candidate, cached] of entries) {
            if (bytes <= budget) break;
            if (cached.pending) continue;
            bytes -= cached.bytes;
            entries.delete(candidate);
          }
        },
        () => {
          entries.delete(key);
        },
      );
      return entry.promise;
    },
  };
}

export function commitDiffResourceKey(
  repo: string,
  oid: string,
  file: string,
  oldPath: string | null | undefined,
  contextLines: number | undefined,
  ignoreWhitespace: boolean | undefined,
): string {
  return JSON.stringify([repo, oid, file, oldPath ?? null, contextLines ?? 3, !!ignoreWhitespace]);
}

export function diffResourceBytes(diff: FileDiff): number {
  let bytes = (diff.oldImage?.length ?? 0) * 2 + (diff.newImage?.length ?? 0) * 2;
  for (const hunk of diff.hunks) {
    bytes += 128;
    for (const line of hunk.lines) bytes += line.content.length * 2 + 96;
  }
  return bytes + 512;
}

export const commitDiffResources = createReviewCache<FileDiff>(32 * 1024 * 1024, diffResourceBytes);
export const commitTextResources = createReviewCache<string | null>(
  16 * 1024 * 1024,
  (text) => (text?.length ?? 0) * 2 + 64,
);
