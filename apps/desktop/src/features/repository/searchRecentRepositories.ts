import type { RecentRepository } from '@bayon/core';

export function searchRecentRepositories(
  recents: RecentRepository[],
  query: string,
): RecentRepository[] {
  const q = query.trim().toLowerCase();
  if (!q) return recents;

  return recents
    .map((repo) => {
      const name = repo.name.toLowerCase();
      const rank =
        name === q
          ? 0
          : name.startsWith(q)
            ? 1
            : name.includes(q)
              ? 2
              : repo.path.toLowerCase().includes(q)
                ? 3
                : 4;
      return { repo, rank };
    })
    .filter(({ rank }) => rank < 4)
    .sort((a, b) => a.rank - b.rank || b.repo.lastOpenedAt - a.repo.lastOpenedAt)
    .map(({ repo }) => repo);
}
