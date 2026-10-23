/** Commit trees are immutable. Share pending reads and retain a bounded recent file list. */
export function createCommitFilesCache<T>(limit = 32) {
  const entries = new Map<string, { promise: Promise<T>; value?: T }>();
  return {
    peek(path: string, oid: string): T | undefined {
      const key = JSON.stringify([path, oid]);
      const entry = entries.get(key);
      if (!entry || entry.value === undefined) return undefined;
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    invalidate(path: string, oid: string): void {
      entries.delete(JSON.stringify([path, oid]));
    },
    read(path: string, oid: string, load: () => Promise<T>): Promise<T> {
      const key = JSON.stringify([path, oid]);
      const existing = entries.get(key);
      if (existing) {
        entries.delete(key);
        entries.set(key, existing);
        return existing.promise;
      }
      const pending = Promise.resolve().then(load);
      const entry: { promise: Promise<T>; value?: T } = { promise: pending };
      entries.set(key, entry);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
      void pending.then(
        (value) => {
          entry.value = value;
        },
        () => {
          if (entries.get(key) === entry) entries.delete(key);
        },
      );
      return pending;
    },
  };
}
