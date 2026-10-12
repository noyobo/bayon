import type { CommitFileInfo, FileDiff } from '@bayon/core';
import { startTransition, useEffect, useRef, useState } from 'react';
import { ipc } from '@/core/ipc';

export function listedFileDiff(file: CommitFileInfo): FileDiff {
  return { ...file, hunks: [], oldImage: null, newImage: null, oldBytes: null, newBytes: null };
}

/** Shared IPC resources own caching; this review owns only its current selection and publication. */
export function useCommitReview(repoPath: string, oid: string, ignoreWhitespace: boolean) {
  const identity = JSON.stringify([repoPath, oid, ignoreWhitespace]);
  const current = useRef(identity);
  current.current = identity;
  const [files, setFiles] = useState<CommitFileInfo[]>([]);
  const [documents, setDocuments] = useState<Record<string, FileDiff>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const pending = useRef(new Map<string, Promise<FileDiff>>());
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDocuments({});
    setErrors({});
    void ipc.commitFiles(repoPath, oid).then(
      (next) => {
        if (cancelled) return;
        setFiles(next);
        setLoading(false);
      },
      (failure) => {
        if (cancelled) return;
        setError(String(failure));
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repoPath, oid, ignoreWhitespace, retry]);

  const readFile = (index: number): Promise<FileDiff> => {
    const file = files[index];
    if (!file) return Promise.reject(new Error('File no longer listed'));
    const key = JSON.stringify([identity, file.path]);
    const existing = pending.current.get(key);
    if (existing) return existing;
    const request = ipc
      .commitFileDiff(repoPath, oid, file.path, file.oldPath, undefined, ignoreWhitespace)
      .then(
        (diff) => {
          if (current.current !== identity) throw new Error('Review superseded');
          startTransition(() =>
            setDocuments((previous) =>
              previous[file.path] === diff ? previous : { ...previous, [file.path]: diff },
            ),
          );
          return diff;
        },
        (failure) => {
          if (current.current === identity)
            setErrors((previous) => ({ ...previous, [file.path]: String(failure) }));
          throw failure;
        },
      )
      .finally(() => {
        pending.current.delete(key);
      });
    pending.current.set(key, request);
    return request;
  };
  return {
    files,
    documents,
    errors,
    loading,
    error,
    readFile,
    reload: () => setRetry((value) => value + 1),
    retryFile: (index: number) => {
      const file = files[index];
      if (!file) return;
      setErrors((previous) => {
        const next = { ...previous };
        delete next[file.path];
        return next;
      });
      void readFile(index).catch(() => undefined);
    },
  };
}
