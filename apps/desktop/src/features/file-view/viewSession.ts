/** Each reading-state family has its own bounded, session-only storage. */
export function createViewSession<T>() {
  const entries = new Map<string, T>();
  return {
    get: (key: string) => entries.get(key),
    has: (key: string) => entries.has(key),
    set(key: string, value: T) {
      entries.delete(key);
      entries.set(key, value);
      if (entries.size > 100) entries.delete(entries.keys().next().value!);
    },
  };
}
