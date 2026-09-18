import { pullRequestUrl } from '@angkorgit/core';

function countWord(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Widest common `compactTime` labels for Graph date alignment.
 * Keep this short — oversized samples steal space from the message column.
 */
export const COMPACT_TIME_WIDTH_SAMPLES = [
  'just now',
  '59 mins',
  '23 hours',
  '29 days',
  '12 months',
  '10 years',
] as const;

/** Relative buckets: `5 mins`, `3 days`. */
export function compactTime(unixSeconds: number, now = Date.now() / 1000): string {
  const diff = Math.max(0, now - unixSeconds);
  if (diff < 60) return 'just now';
  if (diff < 3600) return countWord(Math.floor(diff / 60), 'min');
  if (diff < 86400) return countWord(Math.floor(diff / 3600), 'hour');
  if (diff < 86400 * 30) return countWord(Math.floor(diff / 86400), 'day');
  if (diff < 86400 * 365) return countWord(Math.floor(diff / (86400 * 30)), 'month');
  return countWord(Math.floor(diff / (86400 * 365)), 'year');
}

/** Same buckets as `compactTime`, for sentences: `5 mins ago`. */
export function timeAgo(unixSeconds: number, now = Date.now() / 1000): string {
  const compact = compactTime(unixSeconds, now);
  return compact === 'just now' ? compact : `${compact} ago`;
}

export function autoFetchPeriodLabel(minutes: number): string | null {
  if (minutes <= 0) return null;
  return minutes === 1 ? 'Auto-fetch every minute' : `Auto-fetch every ${minutes} minutes`;
}

export function formatDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function avatarHue(email: string): number {
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = (hash * 31 + email.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export const isMac =
  typeof navigator !== 'undefined' && navigator.platform.toUpperCase().includes('MAC');
export const isWindows =
  typeof navigator !== 'undefined' && navigator.platform.toUpperCase().includes('WIN');

export function modKey(): string {
  return isMac ? '⌘' : 'Ctrl';
}

export function fileManagerLabel(): string {
  if (isMac) return 'Finder';
  if (isWindows) return 'Explorer';
  return 'File Manager';
}

/** OS trash name — matches GitHub Desktop (`Recycle Bin` on Windows, `Trash` elsewhere). */
export function trashLabel(): string {
  return isWindows ? 'Recycle Bin' : 'Trash';
}

export function basename(path: string): string {
  return path.split('/').pop() ?? path;
}

export function dirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx > 0 ? path.slice(0, idx) : '';
}

export function capCount(count: number, max = 99): string {
  return count > max ? `${max}+` : String(count);
}

const DEFAULT_BRANCHES = new Set(['main', 'master']);

export function currentPullRequestUrl(
  repo: { headBranch: string | null; isDetached: boolean } | null,
  remoteUrl: string | undefined,
): string | null {
  if (!repo || repo.isDetached || !repo.headBranch || !remoteUrl) return null;
  if (DEFAULT_BRANCHES.has(repo.headBranch)) return null;
  return pullRequestUrl(remoteUrl, repo.headBranch);
}
