import { countChangedFiles } from './repoTabStatus';

export function createRepoTabStatusMonitor(adapters: {
  activePath: () => string | null;
  readStatus: (path: string) => Promise<{ files: readonly { path: string }[] }>;
  publish: (path: string, count: number | null) => void;
}) {
  let paths = new Map<string, number>();
  let epoch = 0;
  let disposed = false;
  let running: Promise<void> | null = null;
  let queued = false;

  const current = (path: string, version: number) =>
    !disposed && paths.get(path) === version && adapters.activePath() !== path;

  const scan = async () => {
    do {
      queued = false;
      for (const [path, version] of [...paths]) {
        if (!current(path, version)) continue;
        try {
          const status = await adapters.readStatus(path);
          if (current(path, version)) adapters.publish(path, countChangedFiles(status.files));
        } catch {
          if (current(path, version)) adapters.publish(path, null);
        }
      }
    } while (queued && !disposed);
  };

  return {
    setPaths(next: readonly string[]) {
      paths = new Map(next.map((path) => [path, paths.get(path) ?? ++epoch]));
    },
    invalidate(path: string) {
      if (paths.has(path)) paths.set(path, ++epoch);
    },
    refresh(): Promise<void> {
      if (disposed) return Promise.resolve();
      if (running) {
        queued = true;
        return running;
      }
      running = scan().finally(() => {
        running = null;
      });
      return running;
    },
    dispose() {
      disposed = true;
      paths.clear();
    },
  };
}
