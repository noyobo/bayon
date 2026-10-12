/** Commit trees are immutable. Share pending reads and retain a bounded recent file list. */
export function createCommitFilesCache<T>(limit = 32) {
  const entries = new Map<string, Promise<T>>();
  return {
    read(path: string, oid: string, load: () => Promise<T>): Promise<T> {
      const key = JSON.stringify([path, oid]);
      const existing = entries.get(key);
      if (existing) {
        entries.delete(key);
        entries.set(key, existing);
        return existing;
      }
      const pending = Promise.resolve().then(load);
      entries.set(key, pending);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
      void pending.catch(() => {
        if (entries.get(key) === pending) entries.delete(key);
      });
      return pending;
    },
  };
}
