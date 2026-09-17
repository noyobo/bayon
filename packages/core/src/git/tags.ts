import type { RefInfo } from './types';

interface LooseSemver {
  major: number;
  minor: number;
  patch: number;
  pre: string | null;
}

export function parseLooseSemver(name: string): LooseSemver | null {
  const match =
    /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i.exec(name);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2] ?? 0),
    patch: Number(match[3] ?? 0),
    pre: match[4] ?? null,
  };
}

function compareLooseSemver(a: LooseSemver, b: LooseSemver): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre === null && b.pre !== null) return 1;
  if (a.pre !== null && b.pre === null) return -1;
  // ponytail: prerelease compared as a string; numeric ids (rc.10 vs rc.2) if it matters
  if (a.pre !== null && b.pre !== null) return a.pre.localeCompare(b.pre);
  return 0;
}

/** Newest semver first; version-like names beat the rest; others A–Z. */
export function compareTagNames(a: string, b: string): number {
  const sa = parseLooseSemver(a);
  const sb = parseLooseSemver(b);
  if (sa && sb) return compareLooseSemver(sb, sa) || a.localeCompare(b);
  if (sa) return -1;
  if (sb) return 1;
  return a.localeCompare(b);
}

export function splitNpmPackageTag(tag: string): { packageName: string; version: string } | null {
  const separator = tag.lastIndexOf('@');
  if (separator < 1) return null;
  const packageName = tag.slice(0, separator);
  const version = tag.slice(separator + 1);
  if (!/^(@[^/@\s]+\/[^/@\s]+|[^/@\s]+)$/.test(packageName) || !parseLooseSemver(version))
    return null;
  return { packageName, version };
}

export function sortCommitTags(refs: readonly RefInfo[]): RefInfo[] {
  return refs
    .filter((ref) => ref.kind === 'tag')
    .sort((a, b) => compareTagNames(a.shorthand, b.shorthand));
}
