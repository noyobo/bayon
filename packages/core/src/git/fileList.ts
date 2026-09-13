export const FILE_STATUS_ORDER = ['modified', 'new', 'deleted', 'renamed'] as const;
export type FileChangeStatus = (typeof FILE_STATUS_ORDER)[number];

export function sortFilesByPath<T>(items: readonly T[], pathOf: (item: T) => string): T[] {
  return [...items].sort((a, b) => pathOf(a).localeCompare(pathOf(b)));
}

export function groupFilesByStatus<T>(
  items: readonly T[],
  statusOf: (item: T) => FileChangeStatus,
): { status: FileChangeStatus; files: T[] }[] {
  const buckets = new Map<FileChangeStatus, T[]>(FILE_STATUS_ORDER.map((status) => [status, []]));
  for (const item of items) {
    buckets.get(statusOf(item))?.push(item);
  }
  return FILE_STATUS_ORDER.flatMap((status) => {
    const files = buckets.get(status) ?? [];
    return files.length === 0 ? [] : [{ status, files }];
  });
}

export function listFilesByPath<T>(
  items: readonly T[],
  pathOf: (item: T) => string,
  statusOf: (item: T) => FileChangeStatus,
  grouped: boolean,
): T[] {
  const sorted = sortFilesByPath(items, pathOf);
  if (!grouped) return sorted;
  return groupFilesByStatus(sorted, statusOf).flatMap((group) => group.files);
}
