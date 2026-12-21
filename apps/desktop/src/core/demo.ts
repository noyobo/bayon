import type {
  AccountRepositoryResponse,
  BlameHunk,
  BranchInfo,
  CliAgentInfo,
  CliRunResult,
  CommitFileInfo,
  CommitInfo,
  CommitSelectionFile,
  FileBlame,
  FileDiff,
  FileStatus,
  HistoryPage,
  HistoryPosition,
  HistoryQuery,
  HistorySearch,
  HistorySearchQuery,
  HttpRequest,
  HttpResponse,
  PostHookWarning,
  PullPreview,
  RebaseTodoEntry,
  RecentRepository,
  RemoteInfo,
  RepositoryInfo,
  StashInfo,
  StatusSummary,
  TagInfo,
  WorktreeInfo,
} from '@bayon/core';
import {
  appendGitignoreRule,
  commitDiffLines,
  commitDiscardKeys,
  commitLineKey,
  parseConflicts,
  partitionCommitDiff,
  pathMatchesGitignorePattern,
} from '@bayon/core';

const AUTHORS = [
  { name: 'Sokha Chan', email: 'sokha@bayon.dev' },
  { name: 'Dara Kim', email: 'dara@bayon.dev' },
  { name: 'Maly Sok', email: 'maly@bayon.dev' },
];

const SUBJECTS = [
  'feat(graph): virtualize commit rows (#56)',
  'fix(diff): handle renamed files in word diff',
  'refactor(core): extract lane allocator (#64)',
  'perf(history): lazy-load decorations',
  'feat(stash): quick apply from sidebar (#39)',
  'fix(remote): retry ssh agent auth once',
  'docs: update architecture overview (#61)',
  'test(conflicts): cover diff3 markers',
  'style(inspector): tighten spacing rhythm (#58)',
  'feat(ai): provider registry + adapters (#33)',
];

const BODIES = [
  `Unify workspace scripts and the release flow on bun, and add
workspace:* resolutions so leftover packages stop pinning
their own copies.

Closes #67. Fixes #12 and #13.

Yarn Classic and Yarn Berry were both in the tree. The
install path now goes through bun.lock. Scripts that called
yarn workspace now call bun run --filter.

Co-authored-by: Cursor <cursoragent@cursor.com>
Co-authored-by: Maly Sok <maly@bayon.dev>`,
  `Word diff treated a rename as a delete plus an add, so the
minimap painted the whole file red/green and Find skipped
the new path.

Walk the rename header first, then map old-line hits onto
the new file. Binary and copy detections stay unchanged.

Fixes the case where a file moved across two directories
in the same commit and the side-by-side view went blank.`,
  `The lane allocator lived in CommitGraph and ran again on
every scroll tick. Pull it into a pure function so the
virtualizer can ask for a window without rebuilding the
whole graph.

Also drops the unused lane-color cache that grew with
history size and never evicted.`,
];

function demoBody(i: number): string {
  if (i === 1 || i === 3 || i % 6 === 0) return BODIES[i % BODIES.length];
  return '';
}

/** HEAD — first Graph row so `#N` issue links are visible without scrolling. */
export const DEMO_ISSUE_SUMMARY = 'feat: edit remotes and pick a remote (#68)';

/** Fourth Graph row — Inter ss02 I / l / 1 / O / 0 glyph check (#73). */
export const DEMO_GLYPH_INDEX = 3;
export const DEMO_GLYPH_SUMMARY =
  'fix: Illegal vs lIlegal — Ill / lll / 1ll / O0O / 0O0 (I l 1 O 0)';
export const DEMO_GLYPH_BODY = `Glyph check for Inter ss02 (disambiguation + slashed zero).

Pairs: I l 1 O 0  |  Il lI 11  |  Ill lll III 111  |  O0 0O OO 00
Words: Illegal Illinois I'll fill File file
       call caII  lint lInt  Init lnlt
       OAuth 0Auth  LOOP 1000  ID 1D  OID 0ID`;

/** Second commit on the Graph. Click it to open a full-file JS deletion. */
export const DEMO_LARGE_DELETE_INDEX = 1;
export const DEMO_LARGE_DELETE_PATH = 'vendor/yarn-4.12.0.js';
export const DEMO_LARGE_DELETE_SUMMARY = 'test(diff): delete yarn-4.12.0.js (full-file large JS)';
export const DEMO_LARGE_DELETE_BODY = `Demo fixture for File view follow.

This commit removes the Yarn 4.12.0 CLI bundle as one deletion hunk
so walking Files onto a multi-megabyte JS file cannot stall ↑/↓.`;

/** Merge tip with stacked tags — long release body for hover-card scroll. */
export const DEMO_RELEASE_INDEX = 2;
export const DEMO_RELEASE_SUMMARY = 'chore(release): publish';
export const DEMO_RELEASE_BODY = `- /core@0.12.0
- /design-system@0.12.0
- /desktop@0.12.0
- @tuya-miniapp/tyml-compiler@2.0.4
- @tuya-miniapp/tyml-expression@2.0.3
- @tuya-miniapp/tyml-ray-vnode@2.0.4
- @tuya-miniapp/tyml-renderer@2.0.14
- @tuya-miniapp/tyml-runtime@2.0.4
- @tuya-miniapp/tyml-shared@2.0.3
- @tuya-miniapp/tyml-transformer@2.0.5
- @tuya-miniapp/tyml-types@2.0.2
- @tuya-miniapp/tyml-utils@2.0.1`;

/** Near-tip commits so Commit Details can show empty, short, and long bodies. */
export const DEMO_EMPTY_INDEX = 4;
export const DEMO_EMPTY_SUMMARY = 'chore: commit with no description';
export const DEMO_SHORT_INDEX = 5;
/** Main-line commit with no file changes, a few rows under HEAD. */
export const DEMO_NO_FILES_INDEX = 6;
export const DEMO_NO_FILES_SUMMARY = 'chore: empty commit';
export const DEMO_SHORT_SUMMARY = 'docs: one-line commit note';
export const DEMO_SHORT_BODY = 'Inspector hugs this single line instead of a tall empty well.';

const MIN = 60;
const HOUR = 3600;
const DAY = 86400;

/** Seconds behind HEAD. Tight near the tip, then a real-repo stretch. */
function demoCommitAge(i: number): number {
  const recent = [
    11 * MIN,
    47 * MIN,
    2 * HOUR + 15 * MIN,
    5 * HOUR + 40 * MIN,
    9 * HOUR,
    18 * HOUR + 20 * MIN,
    1 * DAY + 4 * HOUR,
    2 * DAY + 6 * HOUR,
    3 * DAY + 2 * HOUR,
    5 * DAY + 8 * HOUR,
    6 * DAY + 19 * HOUR,
  ];
  if (i < recent.length) return recent[i];
  const drift = ((i * 17) % 20) * HOUR;
  if (i < 28) return 8 * DAY + (i - 10) * (2 * DAY + 3 * HOUR) + drift;
  if (i < 90) return 8 * DAY + 17 * (2 * DAY + 3 * HOUR) + (i - 27) * 6 * DAY + drift;
  return 8 * DAY + 17 * (2 * DAY + 3 * HOUR) + 62 * 6 * DAY + (i - 89) * 7 * DAY + drift;
}

function demoOid(count: number, index: number): string {
  return `${(count - index).toString(16).padStart(6, '0')}${'a'.repeat(34)}`;
}

type DemoRef = CommitInfo['refs'][number];

/**
 * Tip topology (newest → older) for a Cursor-like multi-lane Graph in demo:
 *
 * ```
 * 0  main HEAD (#68)            →1     refs: main                         ↑
 * 1  large-file delete          →2                                        ↑
 * 2  release + tags (merge)     →3,8   refs: origin/main + tags         ○
 *     hover card: long package list (scroll)
 * 3  glyph check                →4
 * 4                             →5     refs: upstream/main
 * 5  stash                      →6     refs: stash
 * 6  empty commit (no files)    →11
 * 7  feature/diff-viewer tip    →13    refs: feature/diff-viewer, origin/experiment (stacked; both in hover card)
 * 8  feature/lanes tip          →10    (merge side parent)                ↑ side ● MultiDiff under auto
 * 9  beta tip (ahead)           →12    refs: beta                         ↑
 *     All branches: main, lanes, diff and beta coexist here to expose lane-color separation.
 *10  feature/lanes mid          →11    refs: origin/ui (bright filled chip) ↑ side ● MultiDiff under auto
 *11  join                       →14
 *12–19 beta / feature mid commits with exclusive parents                  ↑
 *12  no ref chip; hover/select shows beta as dashed branch context.
 *13  shared tip refs; hover/select shows Shared history, with both refs in the card.
 *16  origin/develop             →18    refs: origin/develop
 *20  origin/beta + develop tip →21    refs: origin/beta, develop
 *21+ linear filler; occasional merge-into-ancestor for lane density
 * ```
 */
function tipParents(count: number, i: number): string[] {
  const o = (j: number) => demoOid(count, j);
  const tip: Record<number, number[]> = {
    0: [1],
    1: [2],
    2: [3, 8],
    3: [4],
    4: [5],
    5: [6],
    6: [11],
    7: [13],
    8: [10],
    9: [12],
    10: [11],
    11: [14],
    12: [17],
    13: [15],
    14: [15],
    15: [16],
    16: [18],
    17: [19],
    18: [20],
    19: [20],
    20: [21],
    22: [23],
    24: [25],
  };
  if (tip[i]) return tip[i].map(o);
  if (i === count - 1) return [];
  return [o(i + 1)];
}

function tipRefs(i: number): DemoRef[] {
  if (i === 0) return [{ kind: 'localBranch', name: 'refs/heads/main', shorthand: 'main' }];
  if (i === 2) {
    return [
      { kind: 'remoteBranch', name: 'refs/remotes/origin/main', shorthand: 'origin/main' },
      { kind: 'tag', name: 'refs/tags/v0.3.0', shorthand: 'v0.3.0' },
      { kind: 'tag', name: 'refs/tags/v0.4.0', shorthand: 'v0.4.0' },
      {
        kind: 'tag',
        name: 'refs/tags/release-candidate-for-the-big-migration',
        shorthand: 'release-candidate-for-the-big-migration',
      },
    ];
  }
  if (i === 4) {
    return [
      { kind: 'remoteBranch', name: 'refs/remotes/upstream/main', shorthand: 'upstream/main' },
    ];
  }
  if (i === 5) {
    return [
      {
        kind: 'stash',
        name: 'stash@{0}',
        shorthand: 'WIP on main: experiment with lane colors',
      },
    ];
  }
  if (i === 7) {
    return [
      {
        kind: 'localBranch',
        name: 'refs/heads/feature/diff-viewer',
        shorthand: 'feature/diff-viewer',
      },
      {
        kind: 'remoteBranch',
        name: 'refs/remotes/origin/experiment',
        shorthand: 'origin/experiment',
      },
    ];
  }
  if (i === 8) {
    return [{ kind: 'localBranch', name: 'refs/heads/feature/lanes', shorthand: 'feature/lanes' }];
  }
  if (i === 9) return [{ kind: 'localBranch', name: 'refs/heads/beta', shorthand: 'beta' }];
  if (i === 10) {
    return [{ kind: 'remoteBranch', name: 'refs/remotes/origin/ui', shorthand: 'origin/ui' }];
  }
  if (i === 16) {
    return [
      { kind: 'remoteBranch', name: 'refs/remotes/origin/develop', shorthand: 'origin/develop' },
    ];
  }
  if (i === 20) {
    return [
      { kind: 'remoteBranch', name: 'refs/remotes/origin/beta', shorthand: 'origin/beta' },
      { kind: 'localBranch', name: 'refs/heads/develop', shorthand: 'develop' },
    ];
  }
  if (i === 22) {
    return [
      { kind: 'localBranch', name: 'refs/heads/fix/stash-race', shorthand: 'fix/stash-race' },
    ];
  }
  if (i === 30) {
    return [
      { kind: 'localBranch', name: 'refs/heads/old-feature', shorthand: 'old-feature' },
      {
        kind: 'remoteBranch',
        name: 'refs/remotes/origin/old-feature',
        shorthand: 'origin/old-feature',
      },
    ];
  }
  if (i === 32) {
    return [{ kind: 'localBranch', name: 'refs/heads/wip-old', shorthand: 'wip-old' }];
  }
  if (i === 34) {
    return [
      { kind: 'remoteBranch', name: 'refs/remotes/origin/wip-old', shorthand: 'origin/wip-old' },
    ];
  }
  if (i === 40) {
    return [{ kind: 'localBranch', name: 'refs/heads/ai-dev', shorthand: 'ai-dev' }];
  }
  return [];
}

function tipSummary(i: number, isMerge: boolean): string {
  if (i === 0) return DEMO_ISSUE_SUMMARY;
  if (i === DEMO_LARGE_DELETE_INDEX) return DEMO_LARGE_DELETE_SUMMARY;
  if (i === DEMO_RELEASE_INDEX) return DEMO_RELEASE_SUMMARY;
  if (i === DEMO_EMPTY_INDEX) return DEMO_EMPTY_SUMMARY;
  if (i === DEMO_SHORT_INDEX) return DEMO_SHORT_SUMMARY;
  if (i === DEMO_NO_FILES_INDEX) return DEMO_NO_FILES_SUMMARY;
  if (i === DEMO_GLYPH_INDEX) return DEMO_GLYPH_SUMMARY;
  if (i === 8) return 'feat(lanes): side-branch tip for graph dots';
  if (i === 9) return 'feat(beta): local tip ahead of origin/beta';
  if (i === 10) return 'feat(lanes): mid commit on the curve';
  if (i === 7) return 'feat(diff): unpublished feature tip';
  if (i === 12) return 'feat(beta): second exclusive commit';
  if (i === 13) return 'feat(diff): unpublished mid';
  if (i === 16) return 'feat(develop): remote tip ahead of local';
  if (i === 17) return 'feat(beta): third exclusive commit';
  if (i === 19) return 'feat(beta): fourth exclusive commit';
  if (isMerge) return `Merge branch 'feature/lane-${i % 5}'`;
  return SUBJECTS[i % SUBJECTS.length];
}

function makeCommits(count: number, now = Math.floor(Date.now() / 1000)): CommitInfo[] {
  const commits: CommitInfo[] = [];
  for (let i = 0; i < count; i++) {
    const oid = demoOid(count, i);
    const author = AUTHORS[i % AUTHORS.length];
    const parents =
      i < 25
        ? tipParents(count, i)
        : i === count - 1
          ? []
          : (() => {
              const first = [demoOid(count, i + 1)];
              if (i % 9 === 4 && i + 8 < count) first.push(demoOid(count, i + 3));
              return first;
            })();
    const isMerge = parents.length > 1;
    const time = now - demoCommitAge(i);
    commits.push({
      oid,
      shortOid: oid.slice(0, 8),
      summary: tipSummary(i, isMerge),
      body:
        i === DEMO_LARGE_DELETE_INDEX
          ? DEMO_LARGE_DELETE_BODY
          : i === DEMO_RELEASE_INDEX
            ? DEMO_RELEASE_BODY
            : i === DEMO_SHORT_INDEX
              ? DEMO_SHORT_BODY
              : i === DEMO_EMPTY_INDEX
                ? ''
                : i === DEMO_GLYPH_INDEX
                  ? DEMO_GLYPH_BODY
                  : demoBody(i),
      author: { ...author, time },
      committer: { ...author, time },
      parents,
      refs: tipRefs(i),
      isHead: i === 0,
    });
  }
  return commits;
}

/** Mutable tip history for demo rebase / reorder / squash. */
let ALL_COMMITS = makeCommits(400);
const INITIAL_ALL_COMMITS = ALL_COMMITS.map((c) => ({
  ...c,
  author: { ...c.author },
  committer: { ...c.committer },
  parents: [...c.parents],
  refs: c.refs.map((r) => ({ ...r })),
}));
let demoOidSeq = 0x100000;
/** Rewritten history for demo repos other than the main fixture. */
const demoRewritten = new Map<string, CommitInfo[]>();

export const demoRepo: RepositoryInfo = {
  path: '/Users/demo/projects/bayon',
  name: 'bayon',
  headBranch: 'main',
  headOid: ALL_COMMITS[0].oid,
  isDetached: false,
  isBare: false,
  // Seeded conflict files below — Abort / resolve-all clears this back to clean.
  state: 'merge',
  isWorktree: false,
  mainPath: null,
};

/** Openable clean working tree, in sync. Switcher can open this. */
export const DEMO_CLEAN_REPO_PATH = '/Users/demo/projects/notes';
/** Recents "folder missing" row only — no git snapshot. `pathsExist` is false. */
export const DEMO_MISSING_REPO_PATH = '/Users/demo/work/api-gateway';
/** Clean WC on develop — behind only (pull story). */
export const DEMO_BEHIND_REPO_PATH = '/Users/demo/projects/shop-api';
/** Clean WC on main — ahead+behind without conflicts (sync story). */
export const DEMO_DIVERGED_CLEAN_PATH = '/Users/demo/projects/landing';
/** A few untracked docs only — light dirty. */
export const DEMO_LIGHT_DIRTY_PATH = '/Users/demo/projects/handbook';
/** Clean WC on a local-only branch (no upstream). */
export const DEMO_NO_UPSTREAM_PATH = '/Users/demo/projects/spike';
/** Suffix-only Working Copy — syntax-highlight smoke, nothing else. */
export const DEMO_SYNTAX_REPO_PATH = '/Users/demo/projects/syntax-lab';
/** Clean WC. History is the specimen: each subject names the case. */
export const DEMO_COMMIT_LAB_PATH = '/Users/demo/projects/commit-lab';
/** Staged literal-path and partial-failure specimens for Discard. */
export const DEMO_DISCARD_LAB_PATH = '/Users/demo/projects/discard-lab';
const DEMO_BLOCKED_DISCARD_PATH = 'docs/blocked.md';
/** A rebase paused because an untracked file would be overwritten. */
export const DEMO_REBASE_LAB_PATH = '/Users/demo/projects/rebase-lab';
const REBASE_BLOCKER = 'docs/later.md';
/** Openable git repo with no commits, files, branches, remotes, or stashes. */
export const DEMO_EMPTY_REPO_PATH = '/Users/demo/projects/empty';
export const DEMO_PROTECTED_BRANCH_PATH = '/Users/demo/projects/protected-branch';
export const DEMO_PUSH_HOOK_PATH = '/Users/demo/projects/push-hook';
export const DEMO_POST_HOOK_PATH = '/Users/demo/projects/post-hook';

/** Leave time to switch from shop-api to another tab before Fetch completes. */
export function demoFetchDelay(path: string): number {
  return path === DEMO_BEHIND_REPO_PATH ? 8000 : 400;
}

function isDemoMissing(path: string): boolean {
  return path === DEMO_MISSING_REPO_PATH;
}

function isDemoBlank(path: string): boolean {
  return path === DEMO_EMPTY_REPO_PATH;
}

/** No git snapshot to show. Missing is a gone folder; blank is an empty repo. */
function isDemoWithoutGit(path: string): boolean {
  return isDemoMissing(path) || isDemoBlank(path);
}

type DemoStatusKind = 'conflicted' | 'dirty' | 'light' | 'syntax' | 'clean';

type DemoProfile = {
  headBranch: string;
  fetchedAgoSec: number;
  status: DemoStatusKind;
  /** Force ahead/behind 0 (notes) even when HEAD is a diverged branch tip. */
  forceSynced?: boolean;
};

const DEMO_PROFILES: Record<string, DemoProfile> = {
  [DEMO_PROTECTED_BRANCH_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 5 * 60,
    status: 'clean',
  },
  [DEMO_PUSH_HOOK_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 5 * 60,
    status: 'clean',
  },
  [DEMO_POST_HOOK_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 5 * 60,
    status: 'clean',
  },
  '/Users/demo/projects/bayon': {
    headBranch: 'main',
    fetchedAgoSec: 2 * 60,
    status: 'conflicted',
  },
  '/Users/demo/projects/temple-ui': {
    headBranch: 'beta',
    fetchedAgoSec: 12 * 60,
    status: 'dirty',
  },
  [DEMO_CLEAN_REPO_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 6 * 60,
    status: 'clean',
    forceSynced: true,
  },
  [DEMO_BEHIND_REPO_PATH]: {
    headBranch: 'develop',
    fetchedAgoSec: 45 * 60,
    status: 'clean',
  },
  [DEMO_DIVERGED_CLEAN_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 20 * 60,
    status: 'clean',
  },
  [DEMO_LIGHT_DIRTY_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 3 * 60 * 60,
    status: 'light',
    forceSynced: true,
  },
  [DEMO_DISCARD_LAB_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 10 * 60,
    status: 'light',
    forceSynced: true,
  },
  [DEMO_REBASE_LAB_PATH]: {
    headBranch: 'topic',
    fetchedAgoSec: 10 * 60,
    status: 'clean',
    forceSynced: true,
  },
  [DEMO_NO_UPSTREAM_PATH]: {
    headBranch: 'feature/diff-viewer',
    fetchedAgoSec: 90 * 60,
    status: 'clean',
  },
  [DEMO_SYNTAX_REPO_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 15 * 60,
    status: 'syntax',
    forceSynced: true,
  },
  [DEMO_COMMIT_LAB_PATH]: {
    headBranch: 'main',
    fetchedAgoSec: 30 * 60,
    status: 'clean',
    forceSynced: true,
  },
};

const demoHeadByPath: Record<string, string> = {};

function demoName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? demoRepo.name;
}

function demoHead(path: string): string {
  return demoHeadByPath[path] ?? DEMO_PROFILES[path]?.headBranch ?? demoRepo.headBranch;
}

function demoProfile(path: string): DemoProfile | undefined {
  return DEMO_PROFILES[path];
}

/** Which Working Copy seed a repo starts from. Unknown paths look like temple-ui. */
function demoStatusKind(path: string): DemoProfile['status'] {
  return demoProfile(path)?.status ?? (path === demoRepo.path ? 'conflicted' : 'dirty');
}

function isDemoForceSynced(path: string): boolean {
  return demoProfile(path)?.forceSynced === true;
}

const demoPostHookListeners = new Set<(warning: PostHookWarning) => void>();

export function listenDemoPostHookWarnings(
  handler: (warning: PostHookWarning) => void,
): () => void {
  demoPostHookListeners.add(handler);
  return () => {
    demoPostHookListeners.delete(handler);
  };
}

export function demoCheckout(path: string, name: string): void {
  if (isDemoWithoutGit(path)) return;
  const changedBranch = demoHead(path) !== name;
  demoHeadByPath[path] = name;
  if (path === DEMO_POST_HOOK_PATH && changedBranch) {
    const warning: PostHookWarning = {
      repoPath: path,
      hook: 'post-checkout',
      message: 'The hook exited with status 2.',
      output:
        'Checking workspace configuration…\nThe workspace generator could not find its template.',
    };
    for (const report of demoPostHookListeners) report(warning);
  }
  if (path === demoRepo.path) {
    demoRepo.isDetached = false;
    demoRepo.headBranch = name;
  }
}

export function demoCheckoutDetached(path: string, rev: string): void {
  if (path !== demoRepo.path) return;
  const needle = rev.trim().toLowerCase();
  const commit = ALL_COMMITS.find((c) => c.oid.startsWith(needle)) ?? ALL_COMMITS[0];
  demoRepo.isDetached = true;
  demoRepo.headBranch = null;
  demoRepo.headOid = commit.oid;
  demoHeadByPath[path] = commit.oid.slice(0, 7);
}

export function demoRecentBranches(): string[] {
  return ['develop', 'beta', 'feature/diff-viewer'];
}

export function demoRepoAt(path: string): RepositoryInfo {
  const repo = demoRepoAtSeeded(path);
  const rewritten = demoRewritten.get(path);
  return rewritten ? { ...repo, headOid: rewritten[0]?.oid ?? repo.headOid } : repo;
}

function demoRepoAtSeeded(path: string): RepositoryInfo {
  if (isDemoWithoutGit(path)) {
    return {
      path,
      name: demoName(path),
      headBranch: isDemoBlank(path) ? 'master' : null,
      headOid: null,
      isDetached: false,
      isBare: false,
      state: 'clean',
      isWorktree: false,
      mainPath: null,
    };
  }
  const name = demoName(path);
  if (path === DEMO_REBASE_LAB_PATH) {
    const rebase = demoWorld(path).rebaseLab;
    return {
      ...demoRepo,
      path,
      name,
      headBranch: rebase === 'paused' ? null : 'topic',
      headOid: (rebase === 'paused' ? REBASE_LAB_UPSTREAM : rebaseLabHistory(rebase)[0]).oid,
      isDetached: rebase === 'paused',
      state: rebase === 'paused' ? 'rebase' : 'clean',
    };
  }
  const headBranch = demoHead(path);
  const branch = demoBranches.find((b) => !b.isRemote && b.name === headBranch);
  const headOid =
    path === DEMO_COMMIT_LAB_PATH
      ? COMMIT_LAB_COMMITS[0].oid
      : (branch?.targetOid ?? demoRepo.headOid);
  if (path === demoRepo.path) {
    return {
      ...demoRepo,
      headBranch: demoRepo.isDetached ? null : headBranch,
      headOid: demoRepo.isDetached ? demoRepo.headOid : headOid,
    };
  }
  return {
    ...demoRepo,
    path,
    name,
    headBranch,
    headOid,
    isDetached: false,
    state: 'clean',
  };
}

export function demoReword(oid: string, message: string): string {
  const commit = ALL_COMMITS.find((c) => c.oid === oid);
  if (!commit) throw new Error('commit not found');
  const newline = message.indexOf('\n');
  commit.summary = newline === -1 ? message : message.slice(0, newline);
  commit.body = newline === -1 ? '' : message.slice(newline + 1).replace(/^\n/, '');
  return oid;
}

/** Match engine `history_unpushed`: `upstream..HEAD` (or `HEAD --not --remotes`). HEAD first. */
export function demoUnpushedOids(path: string): string[] {
  if (isDemoWithoutGit(path) || isDemoForceSynced(path)) return [];
  const branches = demoBranchesAt(path);
  const head = branches.find((b) => !b.isRemote && b.isHead);
  if (!head) return [];

  const { commits } = demoHistory({ skip: 0, limit: 200, refs: [] }, path);
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  // Lab repos keep their own head; the shared branch list still names main's tip.
  const headOid = demoRepoAt(path).headOid ?? head.targetOid;

  let hideTips: string[];
  if (head.upstream) {
    const upstream = branches.find((b) => b.isRemote && b.name === head.upstream);
    if (!upstream || upstream.targetOid === headOid) return [];
    hideTips = [upstream.targetOid];
  } else {
    hideTips = branches.filter((b) => b.isRemote).map((b) => b.targetOid);
    if (hideTips.length === 0) return [];
  }

  const hidden = new Set<string>();
  const hideStack = [...hideTips];
  while (hideStack.length > 0) {
    const oid = hideStack.pop()!;
    if (hidden.has(oid) || !byOid.has(oid)) continue;
    hidden.add(oid);
    for (const parent of byOid.get(oid)!.parents) hideStack.push(parent);
  }

  const out: string[] = [];
  const seen = new Set<string>();
  const stack = [headOid];
  while (stack.length > 0) {
    const oid = stack.pop()!;
    if (seen.has(oid) || hidden.has(oid)) continue;
    seen.add(oid);
    if (byOid.has(oid)) out.push(oid);
    const commit = byOid.get(oid);
    if (!commit) continue;
    for (let i = commit.parents.length - 1; i >= 0; i--) {
      stack.push(commit.parents[i]!);
    }
  }
  return out;
}

/** Demo: long RC tag is local-only; v0.3/v0.4 are treated as already on origin. */
export function demoUnpushedTags(path: string): string[] {
  if (isDemoWithoutGit(path) || isDemoForceSynced(path)) return [];
  return demoTags.filter((t) => t.name.startsWith('release-candidate')).map((t) => t.name);
}

const DEMO_LIGHT_STATUS_SEED: FileStatus[] = [
  { path: 'README.md', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'docs/onboarding.md', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'docs/glossary.md', origPath: null, staged: 'new', unstaged: null },
];

/** Only extension / basename samples — open this repo to judge highlight, not bayon WIP. */
const DEMO_SYNTAX_STATUS_SEED: FileStatus[] = [
  { path: 'scripts/report', origPath: null, staged: null, unstaged: 'modified' },
  { path: 'scripts/greet', origPath: null, staged: null, unstaged: 'modified' },
  ...[
    'miniapp/pages/home.wxml',
    'miniapp/pages/home.tyml',
    'miniapp/pages/home.wxss',
    'miniapp/pages/home.tyss',
    'miniapp/pages/format.wxs',
    'miniapp/pages/format.sjs',
    'miniapp/pages/home.custom',
  ].map((path): FileStatus => ({ path, origPath: null, staged: null, unstaged: 'modified' })),
  { path: 'styles/theme.less', origPath: null, staged: null, unstaged: 'modified' },
  { path: 'src/components/Counter.vue', origPath: null, staged: null, unstaged: 'modified' },
  { path: 'styles/button.scss', origPath: null, staged: null, unstaged: 'modified' },
  { path: 'Dockerfile', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'Makefile', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'CMakeLists.txt', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'build/tool.cmake', origPath: null, staged: null, unstaged: 'modified' },
  { path: '.gitignore', origPath: null, staged: null, unstaged: 'modified' },
  { path: '.editorconfig', origPath: null, staged: null, unstaged: 'untracked' },
  { path: 'config/app.ini', origPath: null, staged: null, unstaged: 'modified' },
  { path: 'config/messages.properties', origPath: null, staged: null, unstaged: 'modified' },
];

/** Live ahead/behind for a local branch: the Push/Pull overlay, else the fixture. */
export function demoRefState(path: string, name: string): { ahead: number; behind: number } {
  const override = demoWorld(path).divergence.get(name);
  if (override) return override;
  // A force-synced repo is fully in sync with origin. Honor that here — the shared
  // source of truth — so Push / Pull / rewrite-detection agree with demoStatusAt
  // instead of falling back to a branch seed that reads as diverged (a "clean"
  // repo must not reject a push).
  if (isDemoForceSynced(path)) return { ahead: 0, behind: 0 };
  const b = demoBranches.find((x) => !x.isRemote && x.name === name);
  return { ahead: b?.ahead ?? 0, behind: b?.behind ?? 0 };
}

export function demoStatusAt(path: string): StatusSummary {
  if (isDemoWithoutGit(path)) {
    return { files: [], branch: null, ahead: 0, behind: 0 };
  }
  const head = demoHead(path);
  const synced = isDemoForceSynced(path);
  const ref = demoRefState(path, head);
  return {
    ...demoStatus,
    files: demoWorld(path).files,
    branch: head,
    ahead: synced ? 0 : ref.ahead,
    behind: synced ? 0 : ref.behind,
  };
}

export function demoBranchesAt(path: string): BranchInfo[] {
  if (isDemoWithoutGit(path)) return [];
  const head = demoHead(path);
  const world = demoWorld(path);
  if (path === DEMO_REBASE_LAB_PATH) {
    const tip = rebaseLabHistory(world.rebaseLab)[0];
    return [
      {
        name: 'topic',
        isHead: world.rebaseLab !== 'paused',
        isRemote: false,
        upstream: null,
        ahead: 0,
        behind: 0,
        targetOid: tip.oid,
        targetTime: tip.author.time,
      },
      {
        name: 'main',
        isHead: false,
        isRemote: false,
        upstream: null,
        ahead: 0,
        behind: 0,
        targetOid: REBASE_LAB_UPSTREAM.oid,
        targetTime: REBASE_LAB_UPSTREAM.author.time,
      },
    ];
  }
  return demoBranches.map((branch) => {
    const ref = !branch.isRemote ? world.divergence.get(branch.name) : undefined;
    const upstream = !branch.isRemote
      ? (world.publishedUpstream.get(branch.name) ?? branch.upstream)
      : branch.upstream;
    return {
      ...branch,
      upstream,
      isHead: !branch.isRemote && branch.name === head,
      ahead: ref?.ahead ?? branch.ahead,
      behind: ref?.behind ?? branch.behind,
    };
  });
}

type DemoOutcome = { status: 'ok' | 'up_to_date'; message: string };

/** Leave time to switch tabs or close and reopen a repository during Push. */
export function demoPushDelay(path: string): number {
  return path === '/Users/demo/projects/temple-ui' ? 8000 : 400;
}

/** Demo Push: reconcile the mock remote the way libgit2 would.
 *  - No upstream yet → publish `remote/branch` (even at ahead 0) so the branch exists on the remote.
 *  - Diverged (ahead AND behind an upstream) without force → non-fast-forward reject.
 *  - Force push → remote adopts local, so the branch lands at 0/0.
 *  - Fast-forward push (ahead only) → ahead clears, behind untouched. */
export function demoPush(
  path: string,
  remote: string,
  opts: { branch?: string; force?: boolean; setUpstream?: boolean; withTags?: boolean } = {},
): DemoOutcome {
  const head = opts.branch ?? demoHead(path);
  if (
    opts.withTags &&
    remote === 'origin' &&
    head === demoHead(path) &&
    isDemoForceSynced(path) &&
    demoUnpushedTags(path).length === 0
  ) {
    return { status: 'up_to_date', message: 'Everything up-to-date' };
  }
  if (head === 'main') {
    if (path === DEMO_PROTECTED_BRANCH_PATH && remote === 'origin') {
      throw new Error(
        '! [rejected] refs/heads/main (pre-receive hook declined)\n' +
          'Remote response:\nGH013: Repository rule violations found for refs/heads/main.\n' +
          'Changes must be made through a pull request.',
      );
    }
    if (path === DEMO_PUSH_HOOK_PATH && remote === 'upstream') {
      throw new Error(
        '! [rejected] refs/heads/main (pre-receive hook declined)' +
          (opts.withTags
            ? '\n! [rejected] refs/tags/plugin@3.0.5 (pre-receive hook declined)' +
              '\n! [rejected] refs/tags/release-candidate-for-the-big-migration (pre-receive hook declined)'
            : ''),
      );
    }
  }
  const info = demoBranches.find((b) => !b.isRemote && b.name === head);
  const ref = demoRefState(path, head);
  const world = demoWorld(path);
  const tracked = info?.upstream ?? world.publishedUpstream.get(head) ?? null;
  if (!tracked && info) {
    if (opts.setUpstream !== false) world.publishedUpstream.set(head, `${remote}/${head}`);
    if (ref.ahead > 0) {
      world.divergence.set(head, { ahead: 0, behind: opts.force ? 0 : ref.behind });
    }
    return {
      status: 'ok',
      message: `Pushed ${head} to ${remote}${opts.force ? ' (forced)' : ''} (demo)`,
    };
  }
  if (tracked && tracked.split('/')[0] !== remote) {
    // A push to another remote cannot clear divergence against the upstream.
    return {
      status: 'ok',
      message: `Pushed ${head} to ${remote}${opts.force ? ' (forced)' : ''} (demo)`,
    };
  }
  if (info?.upstream && ref.ahead > 0 && ref.behind > 0 && !opts.force) {
    // Mirror libgit2's NotFastForward rejection, including the `code` the real
    // IPC surfaces, so the guided recovery dialog fires in demo mode too.
    const rejected = new Error(
      'Updates were rejected because the remote contains work you do not have locally. ' +
        'Fetch and integrate the remote changes, or use Force push to overwrite.',
    ) as Error & { code: string };
    rejected.code = 'non_fast_forward';
    throw rejected;
  }
  if (ref.ahead === 0 && !opts.force) {
    return { status: 'up_to_date', message: `${head} is already up to date (demo)` };
  }
  demoWorld(path).divergence.set(head, { ahead: 0, behind: opts.force ? 0 : ref.behind });
  return {
    status: 'ok',
    message: `Pushed ${head} to ${remote}${opts.force ? ' (forced)' : ''} (demo)`,
  };
}

/** Demo Pull: integrate the remote — the branch is no longer behind.
 *  ponytail: skips the merge commit a real diverged pull would add (ahead+1);
 *  upgrade by bumping ahead when ref.behind > 0 && ref.ahead > 0 if a test needs it. */
export function demoPull(
  path: string,
  remote: string,
  opts: { rebase?: boolean; explicitRemote?: boolean } = {},
): DemoOutcome {
  const head = demoHead(path);
  const info = demoBranches.find((branch) => !branch.isRemote && branch.name === head);
  const tracked = info?.upstream ?? demoWorld(path).publishedUpstream.get(head) ?? null;
  const trackedRemote = tracked?.split('/')[0] ?? null;
  if ((opts.explicitRemote && tracked !== `${remote}/${head}`) || trackedRemote !== remote) {
    const same = `${remote}/${head}`;
    if (!demoBranches.some((branch) => branch.isRemote && branch.name === same)) {
      throw new Error(`${remote} has no branch ${head}`);
    }
    const how = opts.rebase ? ' (rebase)' : '';
    return { status: 'ok', message: `Pulled ${same}${how} (demo)` };
  }
  const ref = demoRefState(path, head);
  if (ref.behind === 0) {
    return { status: 'up_to_date', message: `${head} is already up to date (demo)` };
  }
  demoWorld(path).divergence.set(head, { ahead: ref.ahead, behind: 0 });
  const how = opts.rebase ? ' (rebase)' : '';
  return { status: 'ok', message: `Pulled ${remote}/${head}${how} (demo)` };
}

/** Demo pull preview: the default pull's source plus a manual conflict/local-edit
 *  scenario (localStorage) for exercising the pull warning in `bun run dev`. */
export function demoPullPreview(
  scenario: 'conflicts' | 'local' | null,
  path: string,
  remote: string,
): PullPreview {
  const head = demoHead(path);
  const ref = demoRefState(path, head);
  const source = `${remote}/${head}`;
  if (scenario === 'conflicts') {
    return {
      source,
      ahead: 2,
      behind: 3,
      rebase: false,
      conflicts: ['src/features/graph/GraphRow.tsx', 'src/features/graph/layout.ts'],
      localChanges: [],
    };
  }
  if (scenario === 'local') {
    const edited = demoWorld(path)
      .files.filter((f) => f.unstaged === 'modified')
      .map((f) => f.path);
    return {
      source,
      ahead: 2,
      behind: 3,
      rebase: false,
      conflicts: [],
      localChanges: edited.slice(0, 2),
    };
  }
  return {
    source,
    ahead: ref.ahead,
    behind: ref.behind,
    rebase: false,
    conflicts: [],
    localChanges: [],
  };
}

/** Demo detection for a rejected push: a diverged branch reads as our own
 *  amend/rebase of already-pushed work, so the recovery dialog leads with Force
 *  push. Mirrors the amend-after-push shape DEMO_DIVERGED_CLEAN_PATH sets up. */
export function demoDivergedIsLocalRewrite(path: string, branch?: string): boolean {
  if (isDemoWithoutGit(path)) return false;
  const head = branch ?? demoHead(path);
  const ref = demoRefState(path, head);
  return ref.ahead > 0 && ref.behind > 0;
}

export function demoFetchedAt(path: string): number | null {
  if (isDemoBlank(path)) return null;
  if (isDemoMissing(path)) return 0;
  const ago = demoProfile(path)?.fetchedAgoSec ?? 10 * 60;
  return Date.now() / 1000 - ago;
}

const DEMO_NOW = Math.floor(Date.now() / 1000);

export interface DemoTerminalInput {
  line: string;
  agent: boolean;
}

export function demoTerminalInput(
  state: DemoTerminalInput,
  data: string,
): {
  state: DemoTerminalInput;
  output: string;
} {
  if (data === '\x03') {
    return { state: { line: '', agent: false }, output: '^C\r\n$ ' };
  }
  if (data === '\x1b' && state.agent) {
    return {
      state: { line: '', agent: true },
      output: '\r\n[request cancelled — agent still running]\r\nagent> ',
    };
  }
  if (data === '\r') {
    const agent = state.agent || state.line.trim() === 'agent-demo';
    return {
      state: { line: '', agent },
      output: agent
        ? '\r\nDemo agent: Esc cancels a request; Ctrl+C exits. Ctrl+` hides the panel.\r\nagent> '
        : '\r\n$ ',
    };
  }
  if (data === '\x7f') {
    return { state: { ...state, line: state.line.slice(0, -1) }, output: '\b \b' };
  }
  return { state: { ...state, line: state.line + data }, output: data };
}

export const demoCloseTabsScenario = {
  repoPaths: ['/Users/demo/projects/bayon', '/Users/demo/projects/temple-ui'],
  terminalTabCount: 2,
};

export const demoRecents: RecentRepository[] = [
  { path: DEMO_PROTECTED_BRANCH_PATH, name: 'protected-branch', lastOpenedAt: DEMO_NOW - 15 * MIN },
  { path: DEMO_PUSH_HOOK_PATH, name: 'push-hook', lastOpenedAt: DEMO_NOW - 20 * MIN },
  { path: DEMO_POST_HOOK_PATH, name: 'post-hook', lastOpenedAt: DEMO_NOW - 25 * MIN },
  {
    path: '/Users/demo/projects/ang/other-project',
    name: 'other-project',
    lastOpenedAt: DEMO_NOW - 10 * MIN,
  },
  { path: '/Users/demo/projects/bayon', name: 'bayon', lastOpenedAt: DEMO_NOW - 40 * MIN },
  { path: '/Users/demo/projects/temple-ui', name: 'temple-ui', lastOpenedAt: DEMO_NOW - 2 * DAY },
  { path: DEMO_BEHIND_REPO_PATH, name: 'shop-api', lastOpenedAt: DEMO_NOW - 3 * DAY },
  { path: DEMO_DIVERGED_CLEAN_PATH, name: 'landing', lastOpenedAt: DEMO_NOW - 4 * DAY },
  { path: DEMO_EMPTY_REPO_PATH, name: 'empty', lastOpenedAt: DEMO_NOW - 1 * DAY },
  { path: DEMO_CLEAN_REPO_PATH, name: 'notes', lastOpenedAt: DEMO_NOW - 5 * DAY },
  { path: DEMO_LIGHT_DIRTY_PATH, name: 'handbook', lastOpenedAt: DEMO_NOW - 8 * DAY },
  { path: DEMO_DISCARD_LAB_PATH, name: 'discard-lab', lastOpenedAt: DEMO_NOW - 8 * DAY - MIN },
  { path: DEMO_REBASE_LAB_PATH, name: 'rebase-lab', lastOpenedAt: DEMO_NOW - 8 * DAY - 2 * MIN },
  { path: DEMO_SYNTAX_REPO_PATH, name: 'syntax-lab', lastOpenedAt: DEMO_NOW - 9 * DAY },
  { path: DEMO_COMMIT_LAB_PATH, name: 'commit-lab', lastOpenedAt: DEMO_NOW - 10 * DAY },
  { path: DEMO_NO_UPSTREAM_PATH, name: 'spike', lastOpenedAt: DEMO_NOW - 12 * DAY },
  { path: DEMO_MISSING_REPO_PATH, name: 'api-gateway', lastOpenedAt: DEMO_NOW - 18 * DAY },
  { path: '/Users/demo/projects/angkorgit', name: 'angkorgit', lastOpenedAt: DEMO_NOW - 20 * DAY },
];

const HISTORY_SCRIPTS: Record<
  string,
  { count: number; start: number; stride?: number; summaries?: string[] }
> = {
  'src/core/ipc.ts': {
    count: 7,
    start: 0,
    summaries: [
      'feat(ipc): blame command + demo stub',
      'fix(ipc): camelCase file_blame args',
      'feat(ipc): file history page',
      'refactor(ipc): thin invoke wrappers',
      'fix(ipc): demo delay for blame',
      'feat(ipc): commitFileDiff',
      'docs(ipc): dual-path comment',
    ],
  },
  'src/data/palette-seed.sql': {
    count: 3,
    start: 11,
    summaries: [
      'feat(data): seed temple dusk palette',
      'fix(data): correct ochre hex',
      'docs(data): palette source notes',
    ],
  },
  'src/features/graph/CommitGraph.tsx': {
    count: 16,
    start: 1,
    stride: 2,
  },
  'src/features/graph/GraphCanvas.tsx': {
    count: 4,
    start: 8,
    summaries: [
      'feat(graph): add GraphView canvas',
      'refactor(graph): rename GraphView → GraphCanvas',
      'fix(graph): keep lane x after rename',
      'style(graph): tighten svg viewBox',
    ],
  },
  'src/old-layout.tsx': {
    count: 1,
    start: 40,
    summaries: ['chore: remove OldLayout after Preview'],
  },
};

function fileHistoryCommits(file: string): CommitInfo[] {
  const wc = demoStatus.files.find((f) => f.path === file);
  if (wc?.unstaged === 'untracked' || wc?.staged === 'new') return [];
  const script = HISTORY_SCRIPTS[file];
  const seed = script?.start ?? hashPath(file) % 40;
  const count = script?.count ?? 3 + (hashPath(file) % 12);
  const stride = script?.stride ?? 1 + (hashPath(file) % 3);
  return Array.from({ length: count }, (_, i) => {
    const base = ALL_COMMITS[(seed + i * stride) % ALL_COMMITS.length];
    const summary = script?.summaries?.[i];
    return summary ? { ...base, summary } : base;
  });
}

export function demoFileHistory(file: string, limit = 25, skip = 0): HistoryPage {
  const commits = fileHistoryCommits(file);
  return {
    commits: commits.slice(skip, skip + limit),
    hasMore: skip + limit < commits.length,
    total: commits.length,
  };
}

/** Tip of a walk ref: `refs/heads/x`, `refs/remotes/origin/x`, `HEAD`, or a picked name. */
function demoRefTip(ref: string): string | null {
  if (ref === 'HEAD') return demoRepo.headOid;
  if (ref.startsWith('refs/heads/')) {
    const name = ref.slice('refs/heads/'.length);
    return demoBranches.find((b) => !b.isRemote && b.name === name)?.targetOid ?? null;
  }
  if (ref.startsWith('refs/remotes/')) {
    const name = ref.slice('refs/remotes/'.length);
    return demoBranches.find((b) => b.isRemote && b.name === name)?.targetOid ?? null;
  }
  return (
    demoBranches.find((b) => !b.isRemote && b.name === ref)?.targetOid ??
    demoBranches.find((b) => b.isRemote && b.name === ref)?.targetOid ??
    demoTags.find((t) => t.name === ref)?.targetOid ??
    null
  );
}

/** Commits reachable from `refs` — the demo mirror of the engine's scoped revwalk. */
function scopedCommits(refs: readonly string[]): CommitInfo[] {
  if (refs.length === 0) return ALL_COMMITS;
  const byOid = new Map(ALL_COMMITS.map((c) => [c.oid, c]));
  const reachable = new Set<string>();
  const stack = refs.map(demoRefTip).filter((oid): oid is string => oid !== null);
  while (stack.length > 0) {
    const oid = stack.pop()!;
    if (reachable.has(oid) || !byOid.has(oid)) continue;
    reachable.add(oid);
    for (const parent of byOid.get(oid)!.parents) stack.push(parent);
  }
  return ALL_COMMITS.filter((c) => reachable.has(c.oid));
}

function historySource(path: string | undefined, refs: readonly string[]): CommitInfo[] {
  const rewritten = path ? demoRewritten.get(path) : undefined;
  if (rewritten) return rewritten;
  if (path === DEMO_COMMIT_LAB_PATH) return COMMIT_LAB_COMMITS;
  if (path === DEMO_REBASE_LAB_PATH) return rebaseLabHistory(demoWorld(path).rebaseLab);
  return scopedCommits(refs);
}

export function demoHistory(query: HistoryQuery, path?: string): HistoryPage {
  if (path && isDemoWithoutGit(path)) {
    return { commits: [], hasMore: false, total: 0 };
  }
  let commits = historySource(path, query.refs);
  if (query.search) {
    const q = query.search.toLowerCase();
    commits = commits.filter((c) => c.summary.toLowerCase().includes(q) || c.oid.startsWith(q));
  }
  if (query.author) {
    const q = query.author.toLowerCase();
    commits = commits.filter((c) => c.author.name.toLowerCase().includes(q));
  }
  // Stamp isHead for the open path — seeded ALL_COMMITS only marks the main tip.
  if (path) {
    const headOid = demoRepoAt(path).headOid;
    if (headOid) {
      commits = commits.map((c) =>
        c.isHead === (c.oid === headOid) ? c : { ...c, isHead: c.oid === headOid },
      );
    }
  }
  const page = commits.slice(query.skip, query.skip + query.limit);
  return {
    commits: page,
    hasMore: query.skip + query.limit < commits.length,
    total: commits.length,
  };
}

function nextDemoOid(): string {
  demoOidSeq += 1;
  return `${demoOidSeq.toString(16).padStart(6, '0')}${'b'.repeat(34)}`;
}

function fullCommitMessage(c: CommitInfo): string {
  return c.body ? `${c.summary}\n\n${c.body}` : c.summary;
}

function splitCommitMessage(message: string): { summary: string; body: string } {
  const trimmed = message.replace(/\n+$/, '');
  const blank = trimmed.indexOf('\n\n');
  if (blank >= 0) {
    const head = trimmed.slice(0, blank);
    return { summary: head.split('\n')[0] ?? head, body: trimmed.slice(blank + 2) };
  }
  const nl = trimmed.indexOf('\n');
  if (nl < 0) return { summary: trimmed, body: '' };
  return { summary: trimmed.slice(0, nl), body: trimmed.slice(nl + 1) };
}

function setDemoHeadOid(oid: string, time: number): void {
  demoRepo.headOid = oid;
  for (const branch of demoBranches) {
    if (!branch.isRemote && branch.name === demoRepo.headBranch) {
      branch.targetOid = oid;
      branch.targetTime = time;
    }
  }
  for (const wt of demoWorktrees) {
    if (wt.isMain) wt.headOid = oid;
  }
}

/** Restore the seeded commit list after demo rebase mutations (tests). */
export function resetDemoHistory(): void {
  demoOidSeq = 0x100000;
  demoRewritten.clear();
  ALL_COMMITS = INITIAL_ALL_COMMITS.map((c) => ({
    ...c,
    author: { ...c.author },
    committer: { ...c.committer },
    parents: [...c.parents],
    refs: c.refs.map((r) => ({ ...r })),
  }));
  setDemoHeadOid(ALL_COMMITS[0].oid, ALL_COMMITS[0].author.time);
}

/**
 * In-memory interactive rebase for demo mode: rewrites the tip above `baseOid`
 * so Graph reload / reorder / squash show a real order change.
 */
function rebaseCommitList(
  source: readonly CommitInfo[],
  baseOid: string,
  todo: readonly RebaseTodoEntry[],
): CommitInfo[] {
  const baseIdx = source.findIndex((c) => c.oid === baseOid);
  if (baseIdx < 0) throw new Error('rebase base commit not found');

  const range = source.slice(0, baseIdx);
  const allowed = new Set(range.map((c) => c.oid));
  const seen = new Set<string>();
  for (const entry of todo) {
    if (!allowed.has(entry.oid)) {
      throw new Error('the rebase plan contains a commit outside the rebase range');
    }
    if (seen.has(entry.oid)) throw new Error('the rebase plan lists a commit twice');
    seen.add(entry.oid);
  }

  const byOid = new Map(source.map((c) => [c.oid, c]));
  const oldTip = source[0];
  const tipBranchRefs = (oldTip?.refs ?? []).filter((r) => r.kind === 'localBranch');

  let parentOid = baseOid;
  let builtAny = false;
  const built: CommitInfo[] = [];

  for (const entry of todo) {
    if (entry.action === 'drop') continue;
    const src = byOid.get(entry.oid);
    if (!src) throw new Error(`missing commit ${entry.oid}`);

    if (entry.action === 'squash' || entry.action === 'fixup') {
      if (!builtAny || built.length === 0) {
        throw new Error(
          'cannot squash the first commit — there is no earlier commit to fold it into',
        );
      }
      const prev = built[built.length - 1]!;
      const message =
        entry.action === 'fixup'
          ? fullCommitMessage(prev)
          : entry.message?.trim()
            ? entry.message
            : `${fullCommitMessage(prev).trimEnd()}\n\n${fullCommitMessage(src)}`;
      const { summary, body } = splitCommitMessage(message);
      const oid = nextDemoOid();
      built[built.length - 1] = {
        ...prev,
        oid,
        shortOid: oid.slice(0, 8),
        summary,
        body,
        parents: [...prev.parents],
        refs: [],
        isHead: false,
      };
      parentOid = oid;
      continue;
    }

    const message =
      entry.action === 'reword' && entry.message?.trim() ? entry.message : fullCommitMessage(src);
    const { summary, body } = splitCommitMessage(message);
    const oid = nextDemoOid();
    built.push({
      ...src,
      oid,
      shortOid: oid.slice(0, 8),
      summary,
      body,
      parents: [parentOid],
      refs: [],
      isHead: false,
    });
    parentOid = oid;
    builtAny = true;
  }

  const rest = source.slice(baseIdx).map((c) => (c.isHead ? { ...c, isHead: false } : c));
  const tipNewestFirst = [...built].reverse();

  if (tipNewestFirst.length > 0) {
    tipNewestFirst[0] = {
      ...tipNewestFirst[0]!,
      isHead: true,
      refs: tipBranchRefs,
    };
    for (let i = 1; i < tipNewestFirst.length; i++) {
      tipNewestFirst[i] = { ...tipNewestFirst[i]!, isHead: false, refs: [] };
    }
    return [...tipNewestFirst, ...rest];
  }
  rest[0] = { ...rest[0]!, isHead: true, refs: tipBranchRefs };
  return rest;
}

/**
 * In-memory interactive rebase for demo mode: rewrites the history above
 * `baseOid` for the repository at `path`, so Graph reload / reorder / squash
 * show a real order change.
 */
export function demoRebaseInteractive(
  path: string,
  baseOid: string,
  todo: RebaseTodoEntry[],
): string {
  if (path === demoRepo.path) {
    ALL_COMMITS = rebaseCommitList(ALL_COMMITS, baseOid, todo);
    const head = ALL_COMMITS[0]!;
    setDemoHeadOid(head.oid, head.author.time);
    return head.oid;
  }
  const next = rebaseCommitList(historySource(path, []), baseOid, todo);
  demoRewritten.set(path, next);
  return next[0]!.oid;
}

export function demoHistorySearch(query: HistorySearchQuery, path?: string): HistorySearch {
  if (path && isDemoWithoutGit(path)) return { matches: [], truncated: false };
  const q = query.search.trim().toLowerCase();
  const author = query.author?.trim().toLowerCase() ?? '';
  const matches: HistoryPosition[] = [];
  if (q || author) {
    historySource(path, query.refs).forEach((c, index) => {
      const textOk = !q || c.summary.toLowerCase().includes(q) || c.oid.includes(q);
      const authorOk =
        !author ||
        c.author.name.toLowerCase().includes(author) ||
        c.author.email.toLowerCase().includes(author);
      if (textOk && authorOk) matches.push({ index, oid: c.oid });
    });
  }
  return { matches, truncated: false };
}

export function demoHistoryCount(refs: readonly string[] = [], path?: string): number {
  if (path && isDemoWithoutGit(path)) return 0;
  return historySource(path, refs).length;
}

export function demoHistoryPosition(
  rev: string,
  refs: readonly string[] = [],
  path?: string,
): { index: number; oid: string } | null {
  if (path && isDemoWithoutGit(path)) return null;
  const needle = rev.trim().toLowerCase();
  const commits = historySource(path, refs);
  const index = commits.findIndex((c) => c.oid.startsWith(needle));
  return index === -1 ? null : { index, oid: commits[index].oid };
}

export function demoCommitInfo(oid: string): CommitInfo {
  const needle = oid.trim().toLowerCase();
  return (
    COMMIT_LAB_COMMITS.find((c) => c.oid.startsWith(needle)) ??
    REBASE_LAB_COMMITS.find((c) => c.oid.startsWith(needle)) ??
    ALL_COMMITS.find((c) => c.oid.startsWith(needle)) ??
    ALL_COMMITS[0]
  );
}

/** Untracked file short enough that the diff is the whole file. */
export const DEMO_SHORT_PATH = 'src/short.ts';
/** Unstaged: 3 deletes vs 5 adds, then one 1-1 edit. */
/** Unequal edits also exercise Auto layout when the diff pane is resized, with wrap and Find. */
export const DEMO_PAIR_PATH = 'src/features/diff/pairing-fixture.ts';
/** Unstaged: indent-only hunk plus one real token change. */
export const DEMO_WS_PATH = 'src/features/diff/whitespace-fixture.ts';
/** Staged indent-only change. Ignore whitespace empties the diff; the file stays staged. */
export const DEMO_WS_STAGED_PATH = 'src/features/diff/whitespace-staged.ts';
/** Unstaged: many replace / 1-1 / add / del blocks for split-connector paint cost. */
export const DEMO_CONNECTOR_STRESS_PATH = 'src/features/diff/connector-stress-fixture.ts';
const CONNECTOR_STRESS_BLOCKS = 80;
/** Working Copy rename (unstaged) — Diff must carry oldPath. */
export const DEMO_RENAME_PATH = 'src/features/graph/GraphCanvas.tsx';
export const DEMO_RENAME_OLD_PATH = 'src/features/graph/GraphView.tsx';
/** Staged rename. */
export const DEMO_STAGED_RENAME_PATH = 'src/shared/formatPath.ts';
export const DEMO_STAGED_RENAME_OLD_PATH = 'src/shared/pathFormat.ts';
/** Unstaged deletion. */
export const DEMO_UNSTAGED_DELETE_PATH = 'docs/legacy-notes.md';
/** The deleted document, as the revision before the deletion still holds it. */
export const DEMO_LEGACY_NOTES_TEXT = [
  '# Legacy notes',
  '',
  'Kept for the 0.9 migration. Safe to delete after v1.',
  '',
  '- temple dusk palette',
  '- old sidebar chrome',
  '',
].join('\n');
/** File → symlink (or mode) typechange. */
export const DEMO_TYPECHANGE_PATH = 'README.md';
/** Submodule row. */
export const DEMO_SUBMODULE_PATH = 'vendor/libfoo';
/** Nested rename with content edit. */
export const DEMO_NESTED_RENAME_PATH = 'packages/design-system/src/components/Badge.tsx';
export const DEMO_NESTED_RENAME_OLD_PATH = 'packages/design-system/src/components/Tag.tsx';
/** Untracked markdown with real prose (not recycled CommitGraph hunks). */
export const DEMO_ARCHITECTURE_PATH = 'docs/Architecture.md';
export const DEMO_MINI_SCRIPT_PATHS = ['miniapp/pages/format.wxs', 'miniapp/pages/format.sjs'];
export const DEMO_SHEBANG_FILES: Record<string, string> = {
  'scripts/report': [
    '#!/usr/bin/env python3',
    '',
    'def report(total):',
    '    return f"Total: {total + 1}"',
    '',
    'print(report(3))',
  ].join('\n'),
  'scripts/greet': [
    '#!/usr/bin/env -S node --no-warnings',
    '',
    'const greet = (name) => `Hello, ${name}!`;',
    'console.log(greet("Bayon"));',
  ].join('\n'),
};
export const DEMO_MINI_SCRIPT_TEXT = [
  'function formatCount(count) {',
  '  return "Count: " + (count + 1);',
  '}',
  'module.exports = { formatCount: formatCount };',
].join('\n');
export const DEMO_WXML_PATH = 'miniapp/pages/home.wxml';
export const DEMO_WXML_TEXT = [
  '<!-- A template expression is not an XML string. -->',
  `<view wx:if="{{ count > 0 }}" class="card {{ active ? 'selected' : '' }}">`,
  '  <button bind:tap="increment">{{ count + 1 }}</button>',
  '  <view wx:for="{{ items }}" wx:key="id">{{ item.label }}</view>',
  '</view>',
  '<wxs module="format">',
  'var suffix = "</wxs> inside a string";',
  'module.exports = { label: function (n) { return n + 1; } };',
  '</wxs>',
].join('\n');

/** Paths under `syntax-lab` — highlight smoke only. */
export const DEMO_LESS_PATH = 'styles/theme.less';
export const DEMO_VUE_PATH = 'src/components/Counter.vue';
/** New-side Vue SFC. Diff hunks sit inside template, script, and style, not on the tags. */
export const DEMO_VUE_TEXT = [
  '<template>',
  '  <section class="counter">',
  '    <button',
  '      type="button"',
  '      v-if="n > 0"',
  '      :class="{ primary: on }"',
  '      @click="step()"',
  '    >',
  '      {{ label }} ({{ n + 1 }})',
  '    </button>',
  '  </section>',
  '</template>',
  '<script lang="ts">',
  "import { computed, ref } from 'vue'",
  'const n = ref<number>(1)',
  'const on = ref(true)',
  "const label = computed(() => (on.value ? 'On' : 'Off'))",
  'function step(): void {',
  '  n.value += 1',
  '}',
  'const snippet = "</script>"',
  '</script>',
  '<style lang="scss">',
  '$accent: #c45c26;',
  '.counter {',
  '  color: $accent;',
  '  button {',
  '    font-weight: 600;',
  '    &:hover { color: darken($accent, 8%); }',
  '  }',
  '}',
  '</style>',
  '',
].join('\n');
/** Untracked Markdown document: the fixture for the rendered preview. */
export const DEMO_MARKDOWN_PATH = 'docs/Architecture.md';
export const DEMO_MARKDOWN_TEXT = [
  '# Architecture',
  '',
  'Bayon is a Tauri app: a Rust Git engine behind a React workspace. This file',
  'is the map, and it is also the fixture for the Markdown preview — rendered',
  'here, source on the other side of the toggle.',
  '',
  '## Layers',
  '',
  '| Layer | Where | Talks to |',
  '| --- | --- | --- |',
  '| Git engine | `apps/desktop/src-tauri` | libgit2 |',
  '| Commands | `commands.rs` | one command per screen |',
  '| IPC | `apps/desktop/src/core/ipc.ts` | invoke, or a demo stub |',
  '| UI | `apps/desktop/src/features` | the IPC seam only |',
  '',
  '## Boot path',
  '',
  'First paint is a host tip: Rust injects `__BAYON_BOOT__` before the bundle',
  'runs, and the native window stays hidden until the shell is in the DOM.',
  '',
  '- [x] Rust injects the tip',
  '- [x] The window reveals on `#boot-shell`',
  '- [ ] React takes over the live graph',
  '',
  '```mermaid',
  'flowchart LR',
  '  Host[Host tip] --> Shell[Boot shell]',
  '  Shell --> Graph[Live graph]',
  '```',
  '',
  'This diagram asks for a hand-drawn style:',
  '',
  '```mermaid',
  '---',
  'config:',
  '  look: handDrawn',
  '---',
  'flowchart LR',
  '  Pick[Select a file] --> Preview[Show preview]',
  '```',
  '',
  '### Reading a file',
  '',
  '> A file is read four ways: diff, history, blame, and preview. The preview is',
  '> a kind of the dock, not a pane of its own.',
  '',
  '```ts',
  'export function previewKindFor(path: string): PreviewKindId | null {',
  '  const ext = extensionOf(path);',
  '  if (!ext) return null;',
  '  return PREVIEW_KINDS.find((kind) => kind.available && kind.extensions.includes(ext))?.id ?? null;',
  '}',
  '```',
  '',
  'Inline code (`previewKindFor`), **bold**, _italic_, and a link to the',
  '[frontend playbook](.cursor/skills/angkorgit-frontend/SKILL.md) all render.',
  '',
  'An invalid diagram keeps its source visible:',
  '',
  '```mermaid',
  'not a Mermaid diagram',
  '```',
  '',
  '---',
  '',
  'The rule under a heading, the block quote above, and this horizontal rule are',
  'the parts a plain text view cannot show.',
  '',
].join('\n');

export const DEMO_SCSS_PATH = 'styles/button.scss';
export const DEMO_DOCKERFILE_PATH = 'Dockerfile';
export const DEMO_MAKEFILE_PATH = 'Makefile';
export const DEMO_CMAKE_LISTS_PATH = 'CMakeLists.txt';
export const DEMO_CMAKE_PATH = 'build/tool.cmake';
export const DEMO_GITIGNORE_PATH = '.gitignore';
export const DEMO_EDITORCONFIG_PATH = '.editorconfig';
export const DEMO_INI_PATH = 'config/app.ini';
export const DEMO_PROPERTIES_PATH = 'config/messages.properties';

export const DEMO_DIFF_SWITCH_PATHS = [
  'src/demo/switch-long.ts',
  'src/demo/switch-short.ts',
] as const;

const DEMO_GRAPH_PATH = 'src/features/graph/CommitGraph.tsx';
/** Working-copy copy of the word-pairing edit, comments included. */
export const DEMO_PAIR_SIDES_PATH = 'packages/core/src/diff/pairSides.ts';
/** First hunk checked, the rest open, so the change bar shows both states. */
const DEMO_GRAPH_STAGED_HUNKS = [0];

const DEMO_STATUS_SEED: FileStatus[] = [
  {
    path: DEMO_GRAPH_PATH,
    origPath: null,
    staged: 'modified',
    unstaged: 'modified',
  },
  {
    path: 'lynx-miniapp/pages/home/index.js',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: DEMO_PAIR_PATH,
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: DEMO_WS_PATH,
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: DEMO_WS_STAGED_PATH,
    origPath: null,
    staged: 'modified',
    unstaged: null,
  },
  {
    path: DEMO_CONNECTOR_STRESS_PATH,
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  { path: 'src/core/ipc.ts', origPath: null, staged: 'modified', unstaged: 'modified' },
  { path: 'src/data/palette-seed.sql', origPath: null, staged: null, unstaged: 'modified' },
  {
    path: 'src/features/graph/GraphCanvas.tsx',
    origPath: 'src/features/graph/GraphView.tsx',
    staged: null,
    unstaged: 'renamed',
  },
  // Staged rename (distinct from unstaged rename above).
  {
    path: 'src/shared/formatPath.ts',
    origPath: 'src/shared/pathFormat.ts',
    staged: 'renamed',
    unstaged: null,
  },
  // Unstaged delete (Working Copy trash without staging).
  {
    path: 'docs/legacy-notes.md',
    origPath: null,
    staged: null,
    unstaged: 'deleted',
  },
  { path: DEMO_MARKDOWN_PATH, origPath: null, staged: null, unstaged: 'untracked' },
  { path: DEMO_SHORT_PATH, origPath: null, staged: null, unstaged: 'untracked' },
  {
    path: 'src/features/repository/components/working-copy/deeply/nested/WorkingCopyFileListItemContainerFactory.tsx',
    origPath: null,
    staged: null,
    unstaged: 'untracked',
  },
  { path: 'src/old-layout.tsx', origPath: null, staged: 'deleted', unstaged: null },
  // Conflict resolver / Continue merge chrome (synced with DEMO_CONFLICT_FILES).
  {
    path: 'src/features/graph/drawGraph.ts',
    origPath: null,
    staged: null,
    unstaged: 'conflicted',
  },
  {
    path: 'src/features/graph/laneColors.ts',
    origPath: null,
    staged: null,
    unstaged: 'conflicted',
  },
  // Conflicted earlier in the same merge, already resolved: staged, no longer in the
  // conflict list, so it renders as an ordinary staged row (see DEMO_RESOLVED_CONFLICT_PATH).
  {
    path: 'src/features/graph/lanePalette.ts',
    origPath: null,
    staged: 'modified',
    unstaged: null,
  },
  // Kind matrix + binary/image Diff gates.
  {
    path: 'src/features/settings/NewThemePanel.tsx',
    origPath: null,
    staged: 'new',
    unstaged: null,
  },
  { path: 'README.md', origPath: null, staged: null, unstaged: 'typechange' },
  {
    path: 'assets/logo.png',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'assets/mark.png',
    origPath: null,
    staged: 'new',
    unstaged: null,
  },
  {
    path: 'assets/wordmark.svg',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'vendor/tool.bin',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'docs/spec.pdf',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'assets/brand.ttf',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'assets/tone.wav',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'assets/demo.mp4',
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  {
    path: 'vendor/libfoo',
    origPath: null,
    staged: null,
    unstaged: 'modified',
    isSubmodule: true,
    submodulePointerChanged: true,
    submoduleHasChanges: true,
  },
  // Copied-style rename with content change in Working Copy (same as rename + edit).
  {
    path: 'packages/design-system/src/components/Badge.tsx',
    origPath: 'packages/design-system/src/components/Tag.tsx',
    staged: null,
    unstaged: 'renamed',
  },
  {
    path: DEMO_PAIR_SIDES_PATH,
    origPath: null,
    staged: null,
    unstaged: 'modified',
  },
  ...DEMO_DIFF_SWITCH_PATHS.map(
    (path): FileStatus => ({
      path,
      origPath: null,
      staged: null,
      unstaged: 'modified',
    }),
  ),
];

/**
 * One demo repository's mutable Working Copy. Every read and write for a repo must
 * land on the same instance — a repo that rebuilds its rows from a seed per call
 * silently swallows stage / discard.
 */
export interface DemoWorld {
  files: FileStatus[];
  rebaseLab: 'paused' | 'complete' | undefined;
  selectionDiffs: Map<string, FileDiff>;
  /** Canonical hunk indexes included in the commit, per file. Absent = whole file.
   *  CommitGraph starts with the first hunk staged. */
  stagedHunks: Map<string, Set<number>>;
  /** Hunk indexes staged on the three-hunk mixed fixture. */
  partialStaged: Set<number>;
  gitignore: string;
  /** Live ahead/behind per local branch, keyed by name. Absent = the static
   *  fixture default. Push/Pull/Sync write here so the mock reconciles like a
   *  real remote (force push → 0/0, pull → behind 0). */
  divergence: Map<string, { ahead: number; behind: number }>;
  /** Upstream ref written by a demo push of a branch that had none. */
  publishedUpstream: Map<string, string>;
  /** `oid\0path` entries taken back out of a commit — the file leaves that
   *  commit's list and reappears as an unstaged Working Copy change. */
  unstagedFromCommit: Set<string>;
}

const demoWorlds = new Map<string, DemoWorld>();

function worldSeed(path: string): FileStatus[] {
  if (path === DEMO_REBASE_LAB_PATH) {
    return [{ path: REBASE_BLOCKER, origPath: null, staged: null, unstaged: 'untracked' }];
  }
  if (path === DEMO_DISCARD_LAB_PATH) {
    return [
      { path: 'docs/[ab].md', origPath: null, staged: 'modified', unstaged: null },
      { path: 'docs/a.md', origPath: null, staged: 'modified', unstaged: 'modified' },
      { path: 'docs/renamed.md', origPath: 'docs/original.md', staged: 'renamed', unstaged: null },
      { path: DEMO_BLOCKED_DISCARD_PATH, origPath: null, staged: 'modified', unstaged: 'deleted' },
    ];
  }
  switch (demoStatusKind(path)) {
    case 'clean':
      return [];
    case 'light':
      return DEMO_LIGHT_STATUS_SEED.map((f) => ({ ...f }));
    case 'syntax':
      return DEMO_SYNTAX_STATUS_SEED.map((f) => ({ ...f }));
    case 'dirty':
      return DEMO_STATUS_SEED.filter((f) => f.unstaged !== 'conflicted').map((f) => ({ ...f }));
    default:
      return DEMO_STATUS_SEED.map((f) => ({ ...f }));
  }
}

/** The live Working Copy for one repo path. Seeded on first touch. */
export function demoWorld(path: string): DemoWorld {
  let world = demoWorlds.get(path);
  if (!world) {
    const files = worldSeed(path);
    world = {
      files,
      rebaseLab: path === DEMO_REBASE_LAB_PATH ? 'paused' : undefined,
      selectionDiffs: new Map(),
      stagedHunks: seedGraphHunks(files),
      partialStaged: new Set(DEMO_PARTIAL_STAGED_START),
      gitignore: '',
      divergence: new Map(),
      publishedUpstream: new Map(),
      unstagedFromCommit: new Set(),
    };
    demoWorlds.set(path, world);
    syncPartialHunkStatus(world);
  }
  return world;
}

/** Live view of the bayon repo — the fixture most of the app and the tests mean. */
export const DEMO_TAB_CHANGE_FILE = 'docs/tab-status-demo.md';

export function demoToggleRepoTabChange(path: string): void {
  const world = demoWorld(path);
  if (world.files.some((file) => file.path === DEMO_TAB_CHANGE_FILE)) {
    world.files = world.files.filter((file) => file.path !== DEMO_TAB_CHANGE_FILE);
  } else {
    world.files = [
      ...world.files,
      { path: DEMO_TAB_CHANGE_FILE, origPath: null, staged: null, unstaged: 'untracked' },
    ];
  }
}

export const demoStatus: StatusSummary = {
  get files() {
    return demoWorld(demoRepo.path).files;
  },
  set files(next: FileStatus[]) {
    demoWorld(demoRepo.path).files = next;
  },
  branch: 'main',
  ahead: 3,
  behind: 2,
};

/** Demo: append one rule and drop untracked files it covers. Tracked files stay. */
export function demoAppendGitignore(repo: string, pattern: string): void {
  const world = demoWorld(repo);
  const next = appendGitignoreRule(world.gitignore, pattern);
  if (next === world.gitignore) return;
  world.gitignore = next;
  world.files = world.files.filter(
    (file) =>
      file.unstaged !== 'untracked' ||
      file.staged != null ||
      !pathMatchesGitignorePattern(file.path, pattern),
  );
  const row = world.files.find((file) => file.path === '.gitignore');
  if (!row) {
    world.files.push({
      path: '.gitignore',
      origPath: null,
      staged: null,
      unstaged: 'untracked',
    });
  } else if (row.staged && !row.unstaged) {
    row.unstaged = 'modified';
  }
}

function seedGraphHunks(files: FileStatus[]): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  const row = files.find((file) => file.path === DEMO_GRAPH_PATH);
  if (row?.staged && row.unstaged) map.set(DEMO_GRAPH_PATH, new Set(DEMO_GRAPH_STAGED_HUNKS));
  return map;
}

export function resetDemoHunkStages(repo: string = demoRepo.path): void {
  const world = demoWorld(repo);
  world.stagedHunks.clear();
  const seeded = seedGraphHunks(world.files);
  for (const [path, hunks] of seeded) world.stagedHunks.set(path, hunks);
}

export function demoStageFile(repo: string, file: string): void {
  const world = demoWorld(repo);
  const row = world.files.find((f) => f.path === file);
  if (!row || row.unstaged === 'conflicted') return;
  if (file === DEMO_PARTIAL_HUNK_PATH) {
    world.partialStaged = new Set(DEMO_PARTIAL_HUNKS.map((_, index) => index));
    syncPartialHunkStatus(world);
    return;
  }
  if (!row.unstaged) return;
  world.stagedHunks.delete(file);
  row.staged = row.unstaged === 'untracked' ? 'new' : row.unstaged;
  row.unstaged = null;
}

export function demoUnstageFile(repo: string, file: string): void {
  const world = demoWorld(repo);
  const row = world.files.find((f) => f.path === file);
  if (!row || !row.staged) return;
  if (file === DEMO_PARTIAL_HUNK_PATH) {
    world.partialStaged = new Set();
    syncPartialHunkStatus(world);
    return;
  }
  world.stagedHunks.delete(file);
  if (row.staged === 'new' && !row.unstaged) {
    row.unstaged = 'untracked';
    row.staged = null;
    return;
  }
  row.unstaged = row.unstaged ?? row.staged;
  row.staged = null;
}

/**
 * Demo: take one file out of a commit. The file leaves that commit's list and
 * reappears as an unstaged Working Copy change. The tip keeps its oid — unlike
 * the engine, which rewrites it — so the open inspector stays reachable.
 */
export function demoUnstageFileFromCommit(repo: string, oid: string, file: string): string {
  const world = demoWorld(repo);
  world.unstagedFromCommit.add(unstagedFromCommitKey(oid, file));
  const row = world.files.find((entry) => entry.path === file);
  if (row) {
    row.staged = null;
    row.unstaged = 'modified';
    return oid;
  }
  world.files = [
    ...world.files,
    { path: file, origPath: null, staged: null, unstaged: 'modified' },
  ];
  return oid;
}

export function demoStageAll(repo: string): void {
  const world = demoWorld(repo);
  world.stagedHunks.clear();
  for (const row of world.files) {
    if (row.path === DEMO_PARTIAL_HUNK_PATH) {
      world.partialStaged = new Set(DEMO_PARTIAL_HUNKS.map((_, index) => index));
      syncPartialHunkStatus(world);
      continue;
    }
    if (row.unstaged && row.unstaged !== 'conflicted') {
      row.staged = row.unstaged === 'untracked' ? 'new' : row.unstaged;
      row.unstaged = null;
    }
  }
}

export function demoUnstageAll(repo: string): void {
  const world = demoWorld(repo);
  world.stagedHunks.clear();
  for (const row of [...world.files]) {
    if (row.staged) demoUnstageFile(repo, row.path);
  }
}

export function demoDiscardFile(repo: string, file: string): boolean {
  const world = demoWorld(repo);
  const index = world.files.findIndex((f) => f.path === file);
  if (index < 0) return false;
  const row = world.files[index];
  if (!row.unstaged || row.unstaged === 'conflicted') return false;
  if (row.staged) {
    row.unstaged = null;
    return true;
  }
  world.files.splice(index, 1);
  return true;
}

export function demoDiscardAll(repo: string): string[] {
  const discarded: string[] = [];
  for (const row of [...demoWorld(repo).files]) {
    if (row.unstaged && row.unstaged !== 'conflicted' && demoDiscardFile(repo, row.path)) {
      discarded.push(row.path);
    }
  }
  return discarded;
}

export function demoDiscardStagedFile(repo: string, file: string): boolean {
  const world = demoWorld(repo);
  const index = world.files.findIndex((f) => f.path === file);
  if (index < 0) return false;
  const row = world.files[index];
  if (!row.staged) return false;
  if (row.unstaged) {
    row.staged = null;
    return true;
  }
  world.files.splice(index, 1);
  return true;
}

export function demoDiscardStagedAll(repo: string): string[] {
  const discarded: string[] = [];
  for (const row of [...demoWorld(repo).files]) {
    if (row.staged && demoDiscardStagedFile(repo, row.path)) discarded.push(row.path);
  }
  return discarded;
}

/** One call for a multi-file discard. Staged wins and also drops the unstaged side. */
export function demoDiscardFiles(
  repo: string,
  files: { file: string; staged: boolean }[],
): string[] {
  const failed: string[] = [];
  const seen = new Set<string>();
  for (const item of files) {
    if (seen.has(item.file)) continue;
    seen.add(item.file);
    if (repo === DEMO_DISCARD_LAB_PATH && item.file === DEMO_BLOCKED_DISCARD_PATH) {
      failed.push(item.file);
      continue;
    }
    const ok = item.staged
      ? demoDiscardStagedFile(repo, item.file)
      : demoDiscardFile(repo, item.file);
    if (item.staged) {
      const row = demoWorld(repo).files.find((entry) => entry.path === item.file);
      if (row?.unstaged && row.unstaged !== 'conflicted') demoDiscardFile(repo, item.file);
    }
    if (!ok) failed.push(item.file);
  }
  return failed;
}

/** Drop every repo's Working Copy back to its seed. */
export function resetDemoStatus(): void {
  demoWorlds.clear();
  seedDemoConflicts();
}

export const demoBranches: BranchInfo[] = [
  {
    name: 'main',
    isHead: true,
    isRemote: false,
    upstream: 'origin/main',
    // Diverged from origin — status bar shows both ahead and behind.
    ahead: 3,
    behind: 2,
    targetOid: ALL_COMMITS[0].oid,
    targetTime: ALL_COMMITS[0].author.time,
  },
  {
    // Behind origin/develop (remote tip is newer at [16]).
    name: 'develop',
    isHead: false,
    isRemote: false,
    upstream: 'origin/develop',
    ahead: 0,
    behind: 4,
    targetOid: ALL_COMMITS[20].oid,
    targetTime: ALL_COMMITS[20].author.time,
  },
  {
    // Four exclusive commits ahead of origin/beta ([20]).
    name: 'beta',
    isHead: false,
    isRemote: false,
    upstream: 'origin/beta',
    ahead: 4,
    behind: 0,
    targetOid: ALL_COMMITS[9].oid,
    targetTime: ALL_COMMITS[9].author.time,
  },
  {
    name: 'feature/diff-viewer',
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[7].oid,
    targetTime: ALL_COMMITS[7].author.time,
  },
  {
    name: 'feature/lanes',
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[8].oid,
    targetTime: ALL_COMMITS[8].author.time,
  },
  {
    name: 'fix/stash-race',
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[22].oid,
    targetTime: ALL_COMMITS[22].author.time,
  },
  {
    name: 'old-feature',
    isHead: false,
    isRemote: false,
    upstream: 'origin/old-feature',
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[30].oid,
    targetTime: ALL_COMMITS[30].author.time,
  },
  {
    name: 'wip-old',
    isHead: false,
    isRemote: false,
    upstream: 'origin/wip-old',
    ahead: 2,
    behind: 0,
    targetOid: ALL_COMMITS[32].oid,
    targetTime: ALL_COMMITS[32].author.time,
  },
  {
    // Soft-delete refuses without force — demo fixture for the Force delete confirm.
    name: 'ai-dev',
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 3,
    behind: 0,
    targetOid: ALL_COMMITS[40].oid,
    targetTime: ALL_COMMITS[40].author.time,
  },
  {
    name: 'origin/main',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[2].oid,
    targetTime: ALL_COMMITS[2].author.time,
  },
  {
    name: 'origin/develop',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[16].oid,
    targetTime: ALL_COMMITS[16].author.time,
  },
  {
    name: 'origin/ui',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[10].oid,
    targetTime: ALL_COMMITS[10].author.time,
  },
  {
    name: 'origin/beta',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[20].oid,
    targetTime: ALL_COMMITS[20].author.time,
  },
  {
    name: 'origin/old-feature',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[30].oid,
    targetTime: ALL_COMMITS[30].author.time,
  },
  {
    name: 'origin/wip-old',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[34].oid,
    targetTime: ALL_COMMITS[34].author.time,
  },
  {
    // Tip is not an ancestor of origin/main — Delete merged remote branches must leave it.
    name: 'origin/experiment',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[7].oid,
    targetTime: ALL_COMMITS[7].author.time,
  },
  {
    name: 'upstream/main',
    isHead: false,
    isRemote: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: ALL_COMMITS[4].oid,
    targetTime: ALL_COMMITS[4].author.time,
  },
];

/** Locals whose tip is not fully merged into HEAD — soft delete refuses (matches engine). */
const DEMO_UNMERGED_LOCALS = new Set(['ai-dev', 'wip-old']);

function ancestorOids(tip: string): Set<string> {
  const byOid = new Map(ALL_COMMITS.map((commit) => [commit.oid, commit]));
  const seen = new Set<string>();
  const stack = [tip];
  while (stack.length > 0) {
    const oid = stack.pop();
    if (!oid || seen.has(oid)) continue;
    seen.add(oid);
    const commit = byOid.get(oid);
    if (commit) stack.push(...commit.parents);
  }
  return seen;
}

/** Short names of `{remote}/*` tips contained in that remote's default branch, including the default. */
export function demoMergedRemoteBranches(remote: string): {
  defaultBranch: string;
  names: string[];
} {
  const prefix = `${remote}/`;
  const remotes = demoBranches.filter(
    (branch) => branch.isRemote && branch.name.startsWith(prefix),
  );
  const base =
    remotes.find((branch) => branch.name === `${prefix}main`) ??
    remotes.find((branch) => branch.name === `${prefix}master`);
  if (!base) return { defaultBranch: '', names: [] };
  const ancestors = ancestorOids(base.targetOid);
  const names = remotes
    .filter((branch) => ancestors.has(branch.targetOid))
    .map((branch) => branch.name.slice(prefix.length))
    .filter((name) => name !== 'HEAD')
    .sort((a, b) => a.localeCompare(b));
  return { defaultBranch: base.name.slice(prefix.length), names };
}

/** Remote branches the demo server refuses to delete — GitLab-style protection. */
const DEMO_PROTECTED_REMOTES = new Set(['origin/old-feature']);

export function demoRemoteHasRef(remote: string, gitRef: string): boolean {
  if (gitRef.startsWith('refs/heads/')) {
    const full = `${remote}/${gitRef.slice('refs/heads/'.length)}`;
    return demoBranches.some((row) => row.isRemote && row.name === full);
  }
  return gitRef === 'refs/tags/v0.4.0';
}

export function demoDeleteRemoteBranch(remote: string, name: string): void {
  const full = `${remote}/${name}`;
  if (DEMO_PROTECTED_REMOTES.has(full)) {
    throw new Error(
      `push failed: ! [remote rejected] refs/heads/${name} (pre-receive hook declined)\nremote: GitLab: You can only delete protected branches using the web interface.`,
    );
  }
  const index = demoBranches.findIndex((row) => row.isRemote && row.name === full);
  if (index >= 0) demoBranches.splice(index, 1);
}

export function demoDeleteRemoteBranches(remote: string, names: string[]): void {
  for (const name of names) demoDeleteRemoteBranch(remote, name);
}

/** Mirrors the engine: remote first (a refusal keeps the local branch), then force-delete locally. */
export function demoDeleteBranchLocalAndRemote(
  name: string,
  remote: string,
  remoteBranch: string,
): void {
  if (demoRemoteHasRef(remote, `refs/heads/${remoteBranch}`)) {
    demoDeleteRemoteBranch(remote, remoteBranch);
  }
  const tracking = demoBranches.findIndex(
    (row) => row.isRemote && row.name === `${remote}/${remoteBranch}`,
  );
  if (tracking >= 0) demoBranches.splice(tracking, 1);
  demoDeleteBranch(name, false, true);
}

export function demoDeleteBranch(name: string, remote: boolean, force: boolean): void {
  if (!remote) {
    const branch = demoBranches.find((row) => !row.isRemote && row.name === name);
    if (!branch) throw new Error(`branch '${name}' not found`);
    if (branch.isHead) {
      throw new Error(`Cannot delete '${name}' while it is checked out`);
    }
    if (!force && DEMO_UNMERGED_LOCALS.has(name)) {
      throw new Error(`branch '${name}' is not fully merged — use force delete if you're sure`);
    }
  }
  const index = demoBranches.findIndex((row) => row.name === name && row.isRemote === remote);
  if (index < 0) throw new Error(`branch '${name}' not found`);
  demoBranches.splice(index, 1);
}

export function demoCreateBranch(
  path: string,
  name: string,
  fromOid: string | null,
  checkout: boolean,
): void {
  if (demoBranches.some((b) => !b.isRemote && b.name === name)) {
    throw new Error(`branch '${name}' already exists`);
  }
  const oid = fromOid ?? demoRepo.headOid ?? ALL_COMMITS[0].oid;
  const tip = ALL_COMMITS.find((c) => c.oid === oid) ?? ALL_COMMITS[0];
  demoBranches.unshift({
    name,
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: tip.oid,
    targetTime: tip.author.time,
  });
  if (checkout) demoCheckout(path, name);
}

export function demoRenameBranch(oldName: string, newName: string): void {
  const branch = demoBranches.find((b) => !b.isRemote && b.name === oldName);
  if (!branch) throw new Error(`branch '${oldName}' not found`);
  if (demoBranches.some((b) => !b.isRemote && b.name === newName)) {
    throw new Error(`branch '${newName}' already exists`);
  }
  branch.name = newName;
  if (demoRepo.headBranch === oldName) demoRepo.headBranch = newName;
  for (const [path, head] of Object.entries(demoHeadByPath)) {
    if (head === oldName) demoHeadByPath[path] = newName;
  }
}

/** origin is HTTPS, upstream is SSH — Edit remotes and Push to / Pull from need both. */
export const demoRemotes: RemoteInfo[] = [
  { name: 'origin', url: 'https://github.com/demo/bayon.git' },
  { name: 'upstream', url: 'git@github.com:cheat2001/angkorgit.git' },
];

export function demoRemoteList(path?: string): RemoteInfo[] {
  if (path && isDemoWithoutGit(path)) return [];
  return demoRemotes.map((remote) => ({ ...remote }));
}

export function demoStashesAt(path: string): StashInfo[] {
  if (isDemoWithoutGit(path)) return [];
  return demoStashes;
}

export function demoRemoteEdit(name: string, newName: string, url: string): void {
  const index = demoRemotes.findIndex((remote) => remote.name === name);
  if (index >= 0) demoRemotes[index] = { name: newName, url };
  else demoRemotes.push({ name: newName, url });
}

export function demoRemoteRemove(name: string): void {
  const index = demoRemotes.findIndex((remote) => remote.name === name);
  if (index >= 0) demoRemotes.splice(index, 1);
}

const COMMIT_LAB_OID = (n: number) => `c1ab${n.toString(16).padStart(4, '0')}${'c'.repeat(32)}`;

const COMMIT_LAB_LONG_SUBJECT =
  'feat: rename the public helper so callers can tell staging from the working tree at a glance';

const COMMIT_LAB_LONG_BODY = `How a release is cut in this lab.

1. Land the rename on main.
2. Tag the release commit.
3. Push the tag, not a second branch.
4. Note the body length here, not the diff.

The subject stays short so the inspector shows a tall note.`;

type LabSpec = {
  summary: string;
  body: string;
  tags?: { name: string; message: string | null; annotated: boolean }[];
};

/** Newest first. Subject is the case name; body only fills in the dimension. */
const COMMIT_LAB_SPECS: LabSpec[] = [
  { summary: 'fix: typo', body: '' },
  { summary: 'fix: rename helper', body: 'Rename formatPath to labelPath in the one call site.' },
  { summary: 'docs: explain the release process', body: COMMIT_LAB_LONG_BODY },
  { summary: COMMIT_LAB_LONG_SUBJECT, body: '' },
  {
    summary: 'release: 1.0.0',
    body: 'First numbered release.',
    tags: [{ name: 'v1.0.0', message: 'Release 1.0.0', annotated: true }],
  },
  {
    summary: 'release: 1.1.0',
    body: '',
    tags: [
      { name: 'v1.1.0', message: null, annotated: false },
      { name: 'stable', message: null, annotated: false },
      { name: 'release-candidate-for-the-big-migration', message: null, annotated: false },
    ],
  },
  {
    summary: 'feat: split theme tokens across files',
    body: 'One hunk in each of three files.',
  },
  {
    summary: 'feat: expand the fixture table',
    body: 'About eighty added lines in a single file.',
  },
  { summary: 'chore: follow the rename', body: '' },
  {
    summary: 'perf: large lockfile update',
    body: 'Select bun.lock and alternate with the small lockfile update to check Diff responsiveness.',
  },
  { summary: 'perf: small lockfile update', body: 'The same file with fewer changed blocks.' },
  {
    summary: 'perf: review many files',
    body: 'Open All files, scroll through the stack and jump to an unloaded file. Includes a large lockfile, images and binary data.',
  },
];

function commitLabCommits(): CommitInfo[] {
  const now = Math.floor(Date.now() / 1000);
  const author = { name: 'Ada Lovelace', email: 'ada@demo.local', time: now };
  return COMMIT_LAB_SPECS.map((spec, i) => {
    const oid = COMMIT_LAB_OID(i + 1);
    const parent = i + 1 < COMMIT_LAB_SPECS.length ? COMMIT_LAB_OID(i + 2) : null;
    const refs: CommitInfo['refs'] = [];
    if (i === 0) refs.push({ kind: 'localBranch', name: 'refs/heads/main', shorthand: 'main' });
    for (const tag of spec.tags ?? []) {
      refs.push({ kind: 'tag', name: `refs/tags/${tag.name}`, shorthand: tag.name });
    }
    return {
      oid,
      shortOid: oid.slice(0, 8),
      summary: spec.summary,
      body: spec.body,
      author: { ...author, time: now - i * 86_400 },
      committer: { ...author, time: now - i * 86_400 },
      parents: parent ? [parent] : [],
      refs,
      isHead: i === 0,
    };
  });
}

const COMMIT_LAB_COMMITS = commitLabCommits();

function rebaseLabCommit(
  id: number,
  summary: string,
  parent?: CommitInfo,
  branch?: string,
): CommitInfo {
  const oid = `b179${id}`.padEnd(40, '0');
  return {
    ...COMMIT_LAB_COMMITS[0],
    oid,
    shortOid: oid.slice(0, 7),
    summary,
    parents: parent ? [parent.oid] : [],
    refs: branch ? [{ kind: 'localBranch', name: `refs/heads/${branch}`, shorthand: branch }] : [],
    isHead: false,
  };
}

const REBASE_LAB_BASE = rebaseLabCommit(1, 'Initial documentation');
const REBASE_LAB_UPSTREAM = rebaseLabCommit(2, 'Update the handbook', REBASE_LAB_BASE, 'main');
const REBASE_LAB_BLOCKED = rebaseLabCommit(3, 'Add release notes', REBASE_LAB_BASE);
const REBASE_LAB_TOPIC = rebaseLabCommit(4, 'Remove release notes', REBASE_LAB_BLOCKED, 'topic');
const REBASE_LAB_REPLAYED = rebaseLabCommit(5, REBASE_LAB_BLOCKED.summary, REBASE_LAB_UPSTREAM);
const REBASE_LAB_TIP = rebaseLabCommit(6, REBASE_LAB_TOPIC.summary, REBASE_LAB_REPLAYED, 'topic');

function rebaseLabHistory(state: DemoWorld['rebaseLab']): CommitInfo[] {
  const topic =
    state === 'complete'
      ? [REBASE_LAB_TIP, REBASE_LAB_REPLAYED]
      : [REBASE_LAB_TOPIC, REBASE_LAB_BLOCKED];
  return [...topic, REBASE_LAB_UPSTREAM, REBASE_LAB_BASE];
}

const REBASE_LAB_COMMITS = [...rebaseLabHistory(undefined), REBASE_LAB_TIP, REBASE_LAB_REPLAYED];

export const COMMIT_LAB_TAGS: TagInfo[] = COMMIT_LAB_SPECS.flatMap((spec, i) =>
  (spec.tags ?? []).map((tag) => ({
    name: tag.name,
    targetOid: COMMIT_LAB_OID(i + 1),
    message: tag.message,
    isAnnotated: tag.annotated,
  })),
);

export function demoTagsAt(path: string): TagInfo[] {
  if (isDemoWithoutGit(path)) return [];
  if (path === DEMO_COMMIT_LAB_PATH) return COMMIT_LAB_TAGS;
  return demoTags;
}

function commitLabDiff(oid: string): FileDiff[] | null {
  const commit = COMMIT_LAB_COMMITS.find((c) => c.oid === oid || c.oid.startsWith(oid));
  if (!commit) return null;
  const one = (path: string, rows: Array<readonly [' ' | '-' | '+', string]>) =>
    demoStatusDiff(path, 'modified', rows);
  switch (commit.summary) {
    case 'perf: review many files':
      return demoManyFileReviewDiff();
    case 'perf: large lockfile update':
      return [demoLockfileDiff(true)];
    case 'perf: small lockfile update':
      return [demoLockfileDiff(false)];
    case 'fix: typo':
      return [
        one('src/label.ts', [
          ['-', 'const title = "Lable";'],
          ['+', 'const title = "Label";'],
        ]),
      ];
    case 'fix: rename helper':
      return [
        one('src/label.ts', [
          [' ', 'export function formatPath(path: string) {'],
          ['-', '  return formatPath(path);'],
          ['+', '  return labelPath(path);'],
          [' ', '}'],
        ]),
      ];
    case 'docs: explain the release process':
      return [
        one('docs/release.md', [
          ['+', '# Release'],
          ['+', ''],
          ['+', 'Tag the commit. Push the tag.'],
        ]),
      ];
    case COMMIT_LAB_LONG_SUBJECT:
      return [
        one('src/label.ts', [
          ['-', 'export function formatPath(path: string) {'],
          ['+', 'export function labelPath(path: string) {'],
        ]),
      ];
    case 'release: 1.0.0':
      return [
        one('package.json', [
          ['-', '  "version": "0.9.0",'],
          ['+', '  "version": "1.0.0",'],
        ]),
      ];
    case 'release: 1.1.0':
      return [
        one('package.json', [
          ['-', '  "version": "1.0.0",'],
          ['+', '  "version": "1.1.0",'],
        ]),
      ];
    case 'feat: split theme tokens across files':
      return [
        one('styles/color.css', [['+', '--accent: #2563eb;']]),
        one('styles/type.css', [['+', '--font: 13px;']]),
        one('styles/space.css', [['+', '--gap: 8px;']]),
      ];
    case 'feat: expand the fixture table': {
      const rows: Array<readonly [' ' | '-' | '+', string]> = [[' ', 'export const rows = [']];
      for (let n = 0; n < 80; n++) rows.push(['+', `  'row ${n}',`]);
      rows.push([' ', '];']);
      return [one('src/fixtures.ts', rows)];
    }
    case 'chore: follow the rename':
      return [
        one('src/label.ts', [
          ['-', 'labelPath(file);'],
          ['+', 'labelPath(path);'],
        ]),
      ];
    default:
      return null;
  }
}

/** Many separate, long replacements exercise moved-block matching, not just line count. */
export function demoLockfileDiff(large: boolean): FileDiff {
  const count = large ? 520 : 20;
  const integrity = '0123456789abcdef'.repeat(32);
  const moved = `  "relocated-package": ["relocated-package@1.0.0", "sha512-${integrity}"],`;
  const rows: Array<readonly [' ' | '-' | '+', string]> = [];
  for (let index = 0; index < count; index++) {
    rows.push(
      [
        '-',
        index === 0
          ? moved
          : `  "package-${index}": ["package-${index}@1.0.0", "sha512-${integrity}"],`,
      ],
      [
        '+',
        index === count - 1
          ? moved
          : `  "package-${index}": ["package-${index}@2.0.0", "sha512-${integrity}"],`,
      ],
      [' ', `  "unchanged-${index}": ["unchanged-${index}@1.0.0"],`],
    );
  }
  const diff = demoStatusDiff('bun.lock', 'modified', rows);
  const lines = diff.hunks[0].lines;
  diff.hunks = [];
  for (let index = 0; index < count; index += 4) {
    const blockCount = Math.min(4, count - index);
    const start = index * 2 + 1;
    diff.hunks.push({
      header: `@@ -${start},${blockCount * 2} +${start},${blockCount * 2} @@`,
      oldStart: start,
      oldLines: blockCount * 2,
      newStart: start,
      newLines: blockCount * 2,
      lines: lines.slice(index * 3, (index + blockCount) * 3),
    });
  }
  return diff;
}

export function demoManyFileReviewDiff(): FileDiff[] {
  return [
    ...Array.from({ length: 32 }, (_, index) => ({
      ...demoLockfileDiff(index === 0),
      path: `packages/package-${String(index).padStart(2, '0')}/bun.lock`,
    })),
    demoImageDiff,
    demoBinaryDiff,
  ];
}

export const demoTags: TagInfo[] = [
  { name: 'v0.4.0', targetOid: ALL_COMMITS[2].oid, message: 'Release 0.4.0', isAnnotated: true },
  { name: 'v0.3.0', targetOid: ALL_COMMITS[2].oid, message: null, isAnnotated: false },
  {
    name: 'release-candidate-for-the-big-migration',
    targetOid: ALL_COMMITS[2].oid,
    message: null,
    isAnnotated: false,
  },
];

export function demoTagCreate(name: string, target: string | null, message: string | null): void {
  if (demoTags.some((t) => t.name === name)) throw new Error(`tag '${name}' already exists`);
  const oid = target ?? demoRepo.headOid ?? ALL_COMMITS[0].oid;
  demoTags.unshift({
    name,
    targetOid: oid,
    message,
    isAnnotated: message != null && message.length > 0,
  });
}

export function demoTagDelete(name: string): void {
  const index = demoTags.findIndex((t) => t.name === name);
  if (index < 0) throw new Error(`tag '${name}' not found`);
  demoTags.splice(index, 1);
}
export const demoWorktrees: WorktreeInfo[] = [
  {
    name: 'bayon',
    path: '/Users/demo/projects/bayon',
    branch: 'main',
    headOid: ALL_COMMITS[0].oid,
    isMain: true,
    isCurrent: true,
    isLocked: false,
    isDetached: false,
    isMissing: false,
    isDirty: null,
  },
  {
    name: 'bayon-feature-diff-viewer',
    path: '/Users/demo/projects/bayon-feature-diff-viewer',
    branch: 'feature/diff-viewer',
    headOid: ALL_COMMITS[7].oid,
    isMain: false,
    isCurrent: false,
    isLocked: false,
    isDetached: false,
    isMissing: false,
    isDirty: true,
  },
  {
    name: 'bayon-fix-stash-race',
    path: '/Users/demo/projects/bayon-fix-stash-race',
    branch: 'fix/stash-race',
    headOid: ALL_COMMITS[22].oid,
    isMain: false,
    isCurrent: false,
    isLocked: false,
    isDetached: false,
    isMissing: true,
    isDirty: null,
  },
];

export function demoWorktreeAdd(directory: string, branch: string | null): string {
  const name = directory.split(/[\\/]/).filter(Boolean).pop() ?? directory;
  demoWorktrees.push({
    name,
    path: directory,
    branch,
    headOid: demoRepo.headOid,
    isMain: false,
    isCurrent: false,
    isLocked: false,
    isDetached: branch == null,
    isMissing: false,
    isDirty: false,
  });
  return directory;
}

export function demoWorktreeRemove(name: string): void {
  const index = demoWorktrees.findIndex((w) => w.name === name);
  if (index < 0) throw new Error(`worktree '${name}' not found`);
  if (demoWorktrees[index].isMain) throw new Error('Cannot remove the main worktree');
  demoWorktrees.splice(index, 1);
}

export function demoWorktreePrune(): string[] {
  const missing = demoWorktrees.filter((w) => w.isMissing).map((w) => w.name);
  for (const name of missing) demoWorktreeRemove(name);
  return missing;
}
export const demoStashes: StashInfo[] = [
  { index: 0, message: 'WIP on main: experiment with lane colors', oid: ALL_COMMITS[5].oid },
  { index: 1, message: 'On develop: conflict-marker experiment', oid: ALL_COMMITS[18].oid },
];

export function demoStashCreate(message: string | null): string {
  const oid = `stash${String(demoStashes.length).padStart(36, '0')}`;
  for (const stash of demoStashes) stash.index += 1;
  demoStashes.unshift({
    index: 0,
    message: message?.trim() || `WIP on ${demoRepo.headBranch ?? 'HEAD'}`,
    oid,
  });
  return oid;
}

export function demoStashDrop(index: number): void {
  const i = demoStashes.findIndex((s) => s.index === index);
  if (i < 0) throw new Error(`stash@{${index}} not found`);
  demoStashes.splice(i, 1);
  demoStashes.forEach((s, n) => {
    s.index = n;
  });
}

export function demoStashFiles(index: number): CommitFileInfo[] {
  if (index === 1) {
    return [
      {
        path: 'src/features/conflicts/ConflictResolver.tsx',
        oldPath: null,
        status: 'modified',
        isBinary: false,
        isImage: false,
        additions: 12,
        deletions: 3,
      },
      {
        path: 'docs/Architecture.md',
        oldPath: null,
        status: 'new',
        isBinary: false,
        isImage: false,
        additions: 40,
        deletions: 0,
      },
    ];
  }
  return demoCommitFiles().slice(0, 4);
}

/**
 * Modified image: transparent 96×40 canvas (content only in the top band) vs a solid 64×48.
 * 2-up shows a checkerboard and two different pixel sizes.
 */
export const DEMO_IMAGE_PATH = 'assets/logo.png';
/** Added image: one side only, so the diff must not offer the four view modes. */
export const DEMO_ADDED_IMAGE_PATH = 'assets/mark.png';
const DEMO_PNG_BEFORE =
  'iVBORw0KGgoAAAANSUhEUgAAAGAAAAAoCAYAAAABk/85AAAAO0lEQVR42u3RAQkAAAgDwcWzfyFtoSB3sAL7dKXtbnGCAAKYAAKYAAKYAALYcgAAAAAAAAAAAAAAgBcGs26G+Y1o8cUAAAAASUVORK5CYII=';
const DEMO_PNG_AFTER =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAQ0lEQVR42u3PQQkAAAgEsAtjLCMZ2gp+hcEKLDX9WgQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQErhZWWJC1IluLkgAAAABJRU5ErkJggg==';

export const demoImageDiff: FileDiff = {
  path: DEMO_IMAGE_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: false,
  isImage: true,
  oldImage: DEMO_PNG_BEFORE,
  newImage: DEMO_PNG_AFTER,
  additions: 0,
  deletions: 0,
  oldBytes: 116,
  newBytes: 124,
  hunks: [],
};

export const demoAddedImageDiff: FileDiff = {
  ...demoImageDiff,
  path: DEMO_ADDED_IMAGE_PATH,
  status: 'new',
  oldImage: null,
  oldBytes: null,
};

/** Modified SVG: 120×80 circle vs 80×96 square, both with a transparent canvas. */
export const DEMO_SVG_PATH = 'assets/wordmark.svg';
const DEMO_SVG_BEFORE =
  'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAiIGhlaWdodD0iODAiIHZpZXdCb3g9IjAgMCAxMjAgODAiPjxjaXJjbGUgY3g9IjM2IiBjeT0iNDAiIHI9IjIyIiBmaWxsPSIjYzI0MTBjIi8+PC9zdmc+';
const DEMO_SVG_AFTER =
  'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4MCIgaGVpZ2h0PSI5NiIgdmlld0JveD0iMCAwIDgwIDk2Ij48cmVjdCB4PSIxOCIgeT0iMjQiIHdpZHRoPSI0NCIgaGVpZ2h0PSI0NCIgZmlsbD0iIzE1ODAzZCIvPjwvc3ZnPg==';

export const demoSvgDiff: FileDiff = {
  path: DEMO_SVG_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: false,
  isImage: true,
  oldImage: DEMO_SVG_BEFORE,
  newImage: DEMO_SVG_AFTER,
  additions: 0,
  deletions: 0,
  oldBytes: 138,
  newBytes: 148,
  hunks: [],
};

/** Opaque binary — Diff shows the binary placeholder, not hunks. */
export const DEMO_BINARY_PATH = 'vendor/tool.bin';

export const demoBinaryDiff: FileDiff = {
  path: DEMO_BINARY_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: true,
  isImage: false,
  oldImage: null,
  newImage: null,
  additions: 0,
  deletions: 0,
  oldBytes: 4096,
  newBytes: 8192,
  hunks: [],
};

/** PDF diff — two minimal one-page documents rendered side by side. */
export const DEMO_PDF_PATH = 'docs/spec.pdf';
const DEMO_PDF_BEFORE =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDI0IFRmIDcyIDcyMCBUZCAoQmVmb3JlKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKMAolJUVPRgo=';
const DEMO_PDF_AFTER =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDI0IFRmIDcyIDcyMCBUZCAoQWZ0ZXIgKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKMAolJUVPRgo=';

export const demoPdfDiff: FileDiff = {
  path: DEMO_PDF_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: true,
  isImage: false,
  isPdf: true,
  isFont: false,
  oldImage: DEMO_PDF_BEFORE,
  newImage: DEMO_PDF_AFTER,
  additions: 0,
  deletions: 0,
  oldBytes: 550,
  newBytes: 552,
  hunks: [],
};

/** Font diff — glyph samples. The placeholder bytes are not a valid font, so
 *  the demo shows the "unavailable" state and exercises the dispatch path. */
export const DEMO_FONT_PATH = 'assets/brand.ttf';

export const demoFontDiff: FileDiff = {
  path: DEMO_FONT_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: true,
  isImage: false,
  isPdf: false,
  isFont: true,
  oldImage: 'AAEAAAALAIAAAwAw',
  newImage: 'AAEAAAALAIAAAwBA',
  additions: 0,
  deletions: 0,
  oldBytes: 240,
  newBytes: 242,
  hunks: [],
};

/** Audio diff — playable preview. Bytes are fetched on demand via
 *  `demoMediaBytes`; this FileDiff only carries the `isAudio` marker. */
export const DEMO_AUDIO_PATH = 'assets/tone.wav';

export const demoAudioDiff: FileDiff = {
  path: DEMO_AUDIO_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: true,
  isImage: false,
  isPdf: false,
  isFont: false,
  isAudio: true,
  isVideo: false,
  oldImage: null,
  newImage: null,
  additions: 0,
  deletions: 0,
  oldBytes: 1_200_000,
  newBytes: 1_400_000,
  hunks: [],
};

/** Video diff — playable preview. Bytes are fetched on demand via
 *  `demoMediaBytes`; this FileDiff only carries the `isVideo` marker. */
export const DEMO_VIDEO_PATH = 'assets/demo.mp4';

export const demoVideoDiff: FileDiff = {
  path: DEMO_VIDEO_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: true,
  isImage: false,
  isPdf: false,
  isFont: false,
  isAudio: false,
  isVideo: true,
  oldImage: null,
  newImage: null,
  additions: 0,
  deletions: 0,
  oldBytes: 8_000_000,
  newBytes: 9_500_000,
  hunks: [],
};

/** A tiny mono 8 kHz WAV of a single tone, so the demo audio player has real
 *  bytes to decode. Built at runtime instead of shipping a base64 blob. */
function demoToneWav(frequency: number): string {
  const rate = 8000;
  const seconds = 0.6;
  const sampleCount = Math.floor(rate * seconds);
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    samples[i] = Math.round(32767 * 0.35 * Math.sin((2 * Math.PI * frequency * i) / rate));
  }
  const data = new Uint8Array(samples.buffer);
  const header = new DataView(new ArrayBuffer(44));
  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) header.setUint8(offset + i, text.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  header.setUint32(4, 36 + data.length, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * 2, true); // byte rate
  header.setUint16(32, 2, true); // block align
  header.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  header.setUint32(40, data.length, true);
  const bytes = new Uint8Array(44 + data.length);
  bytes.set(new Uint8Array(header.buffer), 0);
  bytes.set(data, 44);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

/** Smallest valid MP4 (one red frame) so the demo video player renders a frame.
 *  Generated once with ffmpeg; kept inline to avoid a fixture asset. */
const DEMO_MP4_OLD =
  'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAN2bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAfQAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAqF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAfQAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAUAAAADwAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAH0AAAIAAABAAAAAAIZbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAFABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABxG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAYRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAUAA8ABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAM/+EAGWdkAAys2UFB+wEQAAADABAAAAMBQPFCmWABAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAMzAAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAAUAAAQAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAA4Y3R0cwAAAAAAAAAFAAAAAQAACAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAABxzdHNjAAAAAAAAAAEAAAABAAAABQAAAAEAAAAoc3RzegAAAAAAAAAAAAAABQAAAvgAAAARAAAADgAAAA4AAAAOAAAAFHN0Y28AAAAAAAAAAQAAA6YAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYzLjEuMTAyAAAACGZyZWUAAAM7bWRhdAAAAq4GBf//qtxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjUgcjMyMjIgYjM1NjA1YSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz03IGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0xMCBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAEJliIQAEP/+5sD5llUNV3/9aT0r+M0i5SXikwyt4PpxAMuQ0PLnwACepTr3FxEIsVwtgIsAAAdENiArZTJZvFhJOZ0AAAANQZokbEN//qeEAADegAAAAApBnkJ4h38AADfhAAAACgGeYXRDfwAAUEAAAAAKAZ5jakN/AABQQQ==';

/** Same MP4 with a blue frame, so the two sides are visually distinct. */
const DEMO_MP4_NEW =
  'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAN2bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAfQAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAqF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAfQAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAUAAAADwAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAH0AAAIAAABAAAAAAIZbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAFABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABxG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAYRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAUAA8ABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAM/+EAGWdkAAys2UFB+wEQAAADABAAAAMBQPFCmWABAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAMzAAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAAUAAAQAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAA4Y3R0cwAAAAAAAAAFAAAAAQAACAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAABxzdHNjAAAAAAAAAAEAAAABAAAABQAAAAEAAAAoc3RzegAAAAAAAAAAAAAABQAAAvgAAAARAAAADgAAAA4AAAAOAAAAFHN0Y28AAAAAAAAAAQAAA6YAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYzLjEuMTAyAAAACGZyZWUAAAM7bWRhdAAAAq4GBf//qtxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjUgcjMyMjIgYjM1NjA1YSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz03IGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0xMCBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAEJliIQAEP/+5sD5lloh44BQh2uGTrSLlJeKTDK3g+nEAy5DQ8ufAAJ6lOvcXEQixXC2AiwAAB0Q2ICtlMlm8WEk5nEAAAANQZokbEN//qeEAADegAAAAApBnkJ4h38AADfhAAAACgGeYXRDfwAAUEAAAAAKAZ5jakN/AABQQQ==';

/** Demo media bytes. Audio is a runtime-built WAV tone; video is an inline MP4
 *  frame — so the demo players have real content instead of the empty state. */
export function demoMediaBytes(file: string): { old: string | null; new: string | null } {
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'mp3' || ext === 'wav') {
    return { old: demoToneWav(440), new: demoToneWav(660) };
  }
  if (ext === 'mp4' || ext === 'mov' || ext === 'webm') {
    return { old: DEMO_MP4_OLD, new: DEMO_MP4_NEW };
  }
  return { old: null, new: null };
}

/** Unwrapped graph comment wider than a diff pane, so a selection can run off the right edge. */
export const DEMO_LONG_DIFF_LINE = ` * 横向滚动验证：${Array.from({ length: 60 }, (_, i) => `lane-${i}`).join(' ')} 行尾结束`;

export const demoFileDiff: FileDiff = {
  path: 'src/features/graph/CommitGraph.tsx',
  oldPath: null,
  status: 'modified',
  isBinary: false,
  isImage: false,
  oldImage: null,
  newImage: null,
  additions: 42,
  deletions: 22,
  oldBytes: 4200,
  newBytes: 5100,
  hunks: [
    {
      header: '@@ -1,8 +1,12 @@',
      oldStart: 1,
      oldLines: 8,
      newStart: 1,
      newLines: 12,
      lines: [
        { kind: 'context', oldLineNo: 1, newLineNo: 1, content: "import { memo } from 'react';" },
        {
          kind: 'deletion',
          oldLineNo: 2,
          newLineNo: null,
          content: "import { ROW_HEIGHT } from './constants';",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 2,
          content: "import { useVirtualizer } from '@tanstack/react-virtual';",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 3,
          content: "import { ROW_HEIGHT, OVERSCAN } from './constants';",
        },
        {
          kind: 'context',
          oldLineNo: 3,
          newLineNo: 4,
          content: "import { useGraphRows } from './store';",
        },
        {
          kind: 'context',
          oldLineNo: 4,
          newLineNo: 5,
          content: "import { GraphRow } from './GraphRow';",
        },
        { kind: 'context', oldLineNo: 5, newLineNo: 6, content: '' },
        {
          kind: 'deletion',
          oldLineNo: 6,
          newLineNo: null,
          content: 'const renderRow = (row: Row) => <GraphRow key={row.oid} row={row} />;',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 7, content: '/**' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 8,
          content: DEMO_LONG_DIFF_LINE,
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 9, content: ' */' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 10,
          content: 'const renderRow = (item: VirtualItem, row: Row) => (',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 11,
          content: '\t<GraphRow key={row.oid} row={row} start={item.start} />',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 12, content: ');' },
      ],
    },
    {
      header: '@@ -24,9 +25,12 @@ export function CommitGraph() {',
      oldStart: 24,
      oldLines: 9,
      newStart: 25,
      newLines: 12,
      lines: [
        { kind: 'context', oldLineNo: 24, newLineNo: 25, content: 'const rows = useGraphRows();' },
        {
          kind: 'deletion',
          oldLineNo: 25,
          newLineNo: null,
          content: 'const height = rows.length * ROW_HEIGHT;',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 26,
          content: 'const virtualizer = useVirtualizer({',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 27, content: '  count: rows.length,' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 28,
          content: '\t  estimateSize: () => ROW_HEIGHT,',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 29, content: '  overscan: OVERSCAN,' },
        { kind: 'addition', oldLineNo: null, newLineNo: 30, content: '});' },
        { kind: 'context', oldLineNo: 26, newLineNo: 31, content: 'return (' },
        { kind: 'deletion', oldLineNo: 27, newLineNo: null, content: '  <div style={{ height }}>' },
        { kind: 'deletion', oldLineNo: 28, newLineNo: null, content: '    {rows.map(renderRow)}' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 32,
          content: '  <div style={{ height: virtualizer.getTotalSize() }}>',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 33,
          content:
            '    {virtualizer.getVirtualItems().map((item) => renderRow(item, rows[item.index]))}',
        },
        { kind: 'context', oldLineNo: 29, newLineNo: 34, content: '  </div>' },
      ],
    },
    {
      header: '@@ -41,6 +47,10 @@ export function CommitGraph() {',
      oldStart: 41,
      oldLines: 6,
      newStart: 47,
      newLines: 10,
      lines: [
        {
          kind: 'context',
          oldLineNo: 41,
          newLineNo: 47,
          content: 'export function useGraphKeyboardNav(rows: Row[]) {',
        },
        {
          kind: 'context',
          oldLineNo: 42,
          newLineNo: 48,
          content: '  const select = useGraphStore((s) => s.select);',
        },
        {
          kind: 'deletion',
          oldLineNo: 43,
          newLineNo: null,
          content: "  useShortcut('ArrowDown', () => select(next()));",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 49,
          content: "  useShortcut('ArrowDown', () => select(clamp(next(), rows.length - 1)));",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 50,
          content: "  useShortcut('ArrowUp', () => select(clamp(prev(), 0)));",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 51,
          content: "  useShortcut('Home', () => select(0));",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 52,
          content: "  useShortcut('End', () => select(rows.length - 1));",
        },
        { kind: 'context', oldLineNo: 44, newLineNo: 53, content: '}' },
      ],
    },
    {
      header: '@@ -70,4 +80,4 @@ function laneColor(index: number) {',
      oldStart: 70,
      oldLines: 4,
      newStart: 80,
      newLines: 4,
      lines: [
        {
          kind: 'context',
          oldLineNo: 70,
          newLineNo: 80,
          content: 'function laneColor(index: number) {',
        },
        {
          kind: 'deletion',
          oldLineNo: 71,
          newLineNo: null,
          content: '  return LANES[index % LANES.length];',
        },
        { kind: 'deletion', oldLineNo: 72, newLineNo: null, content: '}' },
        { kind: 'context', oldLineNo: 73, newLineNo: 81, content: '' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 82,
          content: '  return LANES[index % LANES.length];',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 83, content: '}' },
      ],
    },
    {
      header: '@@ -90,4 +100,5 @@ export function useGraphKeyboardNav(rows: Row[]) {',
      oldStart: 90,
      oldLines: 4,
      newStart: 100,
      newLines: 5,
      lines: [
        {
          kind: 'context',
          oldLineNo: 90,
          newLineNo: 100,
          content: 'export function useGraphKeyboardNav(rows: Row[]) {',
        },
        {
          kind: 'deletion',
          oldLineNo: 91,
          newLineNo: null,
          content: 'const count = items.length;',
        },
        { kind: 'deletion', oldLineNo: 92, newLineNo: null, content: 'return count;' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 101,
          content: 'const count = items.length;',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 102, content: 'const extra = true;' },
        { kind: 'addition', oldLineNo: null, newLineNo: 103, content: 'return count;' },
        { kind: 'context', oldLineNo: 93, newLineNo: 104, content: '}' },
      ],
    },
    {
      header: '@@ -110,4 +121,5 @@ function load(id) {',
      oldStart: 110,
      oldLines: 4,
      newStart: 121,
      newLines: 5,
      lines: [
        { kind: 'context', oldLineNo: 110, newLineNo: 121, content: '// cache' },
        { kind: 'deletion', oldLineNo: 111, newLineNo: null, content: 'function load(id) {' },
        { kind: 'deletion', oldLineNo: 112, newLineNo: null, content: '  return db.get(id);' },
        { kind: 'addition', oldLineNo: null, newLineNo: 122, content: 'function load(userId) {' },
        { kind: 'addition', oldLineNo: null, newLineNo: 123, content: '  logger.info(userId);' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 124,
          content: '  return db.get(userId);',
        },
        { kind: 'context', oldLineNo: 113, newLineNo: 125, content: '}' },
      ],
    },
    {
      header: '@@ -140,3 +150,3 @@ function note() {',
      oldStart: 140,
      oldLines: 3,
      newStart: 150,
      newLines: 3,
      lines: [
        { kind: 'context', oldLineNo: 140, newLineNo: 150, content: 'function note() {' },
        {
          kind: 'deletion',
          oldLineNo: 141,
          newLineNo: null,
          content: 'const renderRow = (row: Row) => <GraphRow key={row.oid} row={row} />;',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 151, content: '/**' },
        { kind: 'context', oldLineNo: 142, newLineNo: 152, content: '}' },
      ],
    },
    {
      header: '@@ -160,4 +170,4 @@ function labelFor(row: Row) {',
      oldStart: 160,
      oldLines: 4,
      newStart: 170,
      newLines: 4,
      lines: [
        {
          kind: 'context',
          oldLineNo: 160,
          newLineNo: 170,
          content: 'function labelFor(row: Row) {',
        },
        { kind: 'deletion', oldLineNo: 161, newLineNo: null, content: 'const label = name;' },
        { kind: 'deletion', oldLineNo: 162, newLineNo: null, content: 'const extra = true;' },
        { kind: 'addition', oldLineNo: null, newLineNo: 171, content: 'let title = name;' },
        { kind: 'addition', oldLineNo: null, newLineNo: 172, content: 'let flag = false;' },
        { kind: 'context', oldLineNo: 163, newLineNo: 173, content: '}' },
      ],
    },
    {
      header: '@@ -9998,4 +9998,5 @@ function lineNumberBoundary() {',
      oldStart: 9998,
      oldLines: 4,
      newStart: 9998,
      newLines: 5,
      lines: [
        {
          kind: 'context',
          oldLineNo: 9998,
          newLineNo: 9998,
          content: 'function lineNumberBoundary() {',
        },
        {
          kind: 'context',
          oldLineNo: 9999,
          newLineNo: 9999,
          content: '  const count = rows.length;',
        },
        { kind: 'deletion', oldLineNo: 10000, newLineNo: null, content: '  return count;' },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 10000,
          content: '  const last = Math.max(0, count - 1);',
        },
        { kind: 'addition', oldLineNo: null, newLineNo: 10001, content: '  return last;' },
        { kind: 'context', oldLineNo: 10001, newLineNo: 10002, content: '}' },
      ],
    },
    {
      header: '@@ -11000,5 +11000,6 @@ function wordDiffExamples() {',
      oldStart: 11000,
      oldLines: 5,
      newStart: 11000,
      newLines: 6,
      lines: [
        {
          kind: 'context',
          oldLineNo: 11000,
          newLineNo: 11000,
          content: 'function wordDiffExamples() {',
        },
        {
          kind: 'deletion',
          oldLineNo: 11001,
          newLineNo: null,
          content: '  const getUserName = format(oldLabel);',
        },
        {
          kind: 'deletion',
          oldLineNo: 11002,
          newLineNo: null,
          content: '  const label = "用户名称";',
        },
        {
          kind: 'deletion',
          oldLineNo: 11003,
          newLineNo: null,
          content: `  const userName = "${'unchanged '.repeat(600)}";`,
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 11001,
          content: '  log.trace("an inserted line");',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 11002,
          content: '  const getAccountName = format(newLabel);',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 11003,
          content: '  const label = "用户昵称";',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 11004,
          content: `  const accountName = "${'unchanged '.repeat(600)}";`,
        },
        { kind: 'context', oldLineNo: 11004, newLineNo: 11005, content: '}' },
      ],
    },
    {
      header: '@@ -12000 +12000 @@',
      oldStart: 12000,
      oldLines: 1,
      newStart: 12000,
      newLines: 1,
      lines: [
        {
          kind: 'deletion',
          oldLineNo: 12000,
          newLineNo: null,
          content: "import { logPathText } from './log-path';",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 12000,
          content: "import { logPath, logPathText } from './log-path';",
        },
      ],
    },
    {
      header: '@@ -13000 +13000,4 @@',
      oldStart: 13000,
      oldLines: 1,
      newStart: 13000,
      newLines: 4,
      lines: [
        {
          kind: 'deletion',
          oldLineNo: 13000,
          newLineNo: null,
          content: '        requestRestart: (changed) => requestRestart(changed, closeServer),',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 13000,
          content: '        requestRestart: (changed) => {',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 13001,
          content: '          if (canRestart()) rebuild.beginRestart();',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 13002,
          content: '          requestRestart(changed, closeServer);',
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 13003,
          content: '        },',
        },
      ],
    },
    {
      header: '@@ -14000 +14000 @@',
      oldStart: 14000,
      oldLines: 1,
      newStart: 14000,
      newLines: 1,
      lines: [
        {
          kind: 'deletion',
          oldLineNo: 14000,
          newLineNo: null,
          content: "import { $logPathText } from './log-path';",
        },
        {
          kind: 'addition',
          oldLineNo: null,
          newLineNo: 14000,
          content: "import { $logPath, $logPathText, logFile } from './log-path';",
        },
      ],
    },
  ],
};

function largeDiffRows(): FileDiff['hunks'][number]['lines'] {
  const rows: FileDiff['hunks'][number]['lines'] = [];
  let oldNo = 1;
  let newNo = 1;
  const hex = (n: number) => `#${((n * 48271) % 0xffffff).toString(16).padStart(6, '0')}`;
  const context = (n: number) =>
    rows.push({
      kind: 'context',
      oldLineNo: oldNo++,
      newLineNo: newNo++,
      content: `INSERT INTO palette (id, hex) VALUES (${n}, '${hex(n)}');`,
    });
  for (let n = 1; n <= 480; n += 1) context(n);
  rows.push({
    kind: 'deletion',
    oldLineNo: oldNo++,
    newLineNo: null,
    content: `INSERT INTO palette (id, hex) VALUES (481, '${hex(481)}');`,
  });
  rows.push({
    kind: 'deletion',
    oldLineNo: oldNo++,
    newLineNo: null,
    content: `INSERT INTO palette (id, hex) VALUES (482, '${hex(482)}');`,
  });
  rows.push({
    kind: 'addition',
    oldLineNo: null,
    newLineNo: newNo++,
    content: `INSERT INTO palette (id, hex, label) VALUES (481, '${hex(481)}', 'temple gold');`,
  });
  rows.push({
    kind: 'addition',
    oldLineNo: null,
    newLineNo: newNo++,
    content: `INSERT INTO palette (id, hex, label) VALUES (482, '${hex(482)}', 'angkor dusk');`,
  });
  rows.push({
    kind: 'addition',
    oldLineNo: null,
    newLineNo: newNo++,
    content: `INSERT INTO palette (id, hex, label) VALUES (483, '${hex(483)}', 'lotus pink');`,
  });
  for (let n = 483; n <= 520; n += 1) context(n);
  return rows;
}

const paletteFileRows = largeDiffRows();
const paletteFileText = `${paletteFileRows
  .filter((line) => line.kind !== 'deletion')
  .map((line) => line.content)
  .join('\n')}\n`;

export const demoLargeFileDiff: FileDiff = {
  path: 'src/data/palette-seed.sql',
  oldPath: null,
  status: 'modified',
  isBinary: false,
  isImage: false,
  oldImage: null,
  newImage: null,
  additions: 3,
  deletions: 2,
  oldBytes: 48_000,
  newBytes: 48_200,
  hunks: [
    {
      header: '@@ -478,8 +478,9 @@',
      oldStart: 478,
      oldLines: 8,
      newStart: 478,
      newLines: 9,
      lines: paletteFileRows.slice(477, 488),
    },
  ],
};

export function wholeFileDeletion(path: string, text: string): FileDiff {
  const raw = text.split('\n');
  const lines = raw.at(-1) === '' ? raw.slice(0, -1) : raw;
  const bytes = new TextEncoder().encode(text).length;
  return {
    path,
    oldPath: null,
    status: 'deleted',
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: 0,
    deletions: lines.length,
    oldBytes: bytes,
    newBytes: null,
    hunks: [
      {
        header: `@@ -1,${lines.length} +0,0 @@`,
        oldStart: 1,
        oldLines: lines.length,
        newStart: 0,
        newLines: 0,
        lines: lines.map((content, i) => ({
          kind: 'deletion' as const,
          oldLineNo: i + 1,
          newLineNo: null,
          content,
        })),
      },
    ],
  };
}

let yarnDeletion: FileDiff | null = null;

async function loadYarnFixture(): Promise<string> {
  const res = await fetch('/demo/yarn-4.12.0.js');
  if (!res.ok) throw new Error(`yarn fixture HTTP ${res.status}`);
  return res.text();
}

export async function demoYarnDeletionDiff(): Promise<FileDiff> {
  if (!yarnDeletion)
    yarnDeletion = wholeFileDeletion(DEMO_LARGE_DELETE_PATH, await loadYarnFixture());
  return yarnDeletion;
}

export function isLargeDeleteCommit(oid?: string): boolean {
  return oid === ALL_COMMITS[DEMO_LARGE_DELETE_INDEX].oid;
}

export function demoLargeDeleteCommit() {
  return ALL_COMMITS[DEMO_LARGE_DELETE_INDEX];
}

/** Mixed WIP file: three isolated hunks. The later one starts staged so both Diff sides stay open. */
export const DEMO_PARTIAL_HUNK_PATH = 'src/core/ipc.ts';

function packHunk(
  oldStart: number,
  newStart: number,
  rows: Array<readonly [' ' | '-' | '+', string]>,
  label = '',
): FileDiff['hunks'][number] {
  let oldNo = oldStart;
  let newNo = newStart;
  let oldLines = 0;
  let newLines = 0;
  const lines = rows.map(([mark, content]) => {
    if (mark === '-') {
      oldLines += 1;
      return { kind: 'deletion' as const, oldLineNo: oldNo++, newLineNo: null, content };
    }
    if (mark === '+') {
      newLines += 1;
      return { kind: 'addition' as const, oldLineNo: null, newLineNo: newNo++, content };
    }
    oldLines += 1;
    newLines += 1;
    return { kind: 'context' as const, oldLineNo: oldNo++, newLineNo: newNo++, content };
  });
  return {
    header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@${label ? ` ${label}` : ''}`,
    oldStart,
    oldLines,
    newStart,
    newLines,
    lines,
  };
}

/** Gap > DefaultDiffExpansionStep so middle hunks get Expand Up+Down. */
const CONNECTOR_STRESS_GAP = 24;

function connectorStressBlock(i: number): Array<readonly [' ' | '-' | '+', string]> {
  const n = i + 1;
  const open = [[' ', `export function step${n}() {`] as const];
  const close = [[' ', '}'] as const];
  switch (i % 4) {
    case 0:
      return [
        ...open,
        ['-', `  const a = ${n};`],
        ['-', `  const b = ${n + 1};`],
        ['-', `  const c = ${n + 2};`],
        ['+', `  const a = ${n * 10};`],
        ['+', `  const b = ${n * 10 + 1};`],
        ['+', `  const c = ${n * 10 + 2};`],
        ['+', `  const d = ${n * 10 + 3};`],
        ...close,
      ];
    case 1:
      return [...open, ['-', `  return ${n};`], ['+', `  return ${n} * 2;`], ...close];
    case 2:
      return [
        ...open,
        ['+', `  const extra${n} = true;`],
        ['+', `  const more${n} = false;`],
        ...close,
      ];
    default:
      return [...open, ['-', `  const dead${n} = 0;`], ['-', `  void dead${n};`], ...close];
  }
}

function demoConnectorStressDiff(): FileDiff {
  const hunks: FileDiff['hunks'] = [];
  let oldStart = 1;
  let newStart = 1;
  for (let i = 0; i < CONNECTOR_STRESS_BLOCKS; i++) {
    if (i > 0) {
      oldStart += CONNECTOR_STRESS_GAP;
      newStart += CONNECTOR_STRESS_GAP;
    }
    const hunk = packHunk(oldStart, newStart, connectorStressBlock(i), `step${i + 1}`);
    hunks.push(hunk);
    oldStart += hunk.oldLines;
    newStart += hunk.newLines;
  }
  const { additions, deletions } = hunkLineCounts(hunks);
  return {
    path: DEMO_CONNECTOR_STRESS_PATH,
    oldPath: null,
    status: 'modified',
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions,
    deletions,
    oldBytes: 12_000,
    newBytes: 14_000,
    hunks,
  };
}

function hunkLineCounts(hunks: FileDiff['hunks']): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.kind === 'addition') additions += 1;
      else if (line.kind === 'deletion') deletions += 1;
    }
  }
  return { additions, deletions };
}

function demoPairDiff(): FileDiff {
  const hunks = [
    packHunk(2, 2, [
      [' ', 'export function pairingFixture() {'],
      ['-', '  // apple'],
      ['-', '  // banana'],
      ['-', '  // cherry'],
      ['+', '  const overscan = 8;'],
      ['+', '  const estimateSize = 24;'],
      ['+', '  const paddingStart = 16;'],
      ['+', '  const paddingEnd = 16;'],
      ['+', '  const scrollMargin = 4;'],
      [' ', ''],
    ]),
    packHunk(18, 16, [
      ['-', "  const title = 'Pairing demo';"],
      ['+', "  const title = 'Pairing demo (split)';"],
      [' ', '  return title;'],
      [' ', '}'],
    ]),
  ];
  const { additions, deletions } = hunkLineCounts(hunks);
  return {
    path: DEMO_PAIR_PATH,
    oldPath: null,
    status: 'modified',
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions,
    deletions,
    oldBytes: 640,
    newBytes: 720,
    hunks,
  };
}

/** One hunk, one status. `new` is additions only; `deleted` is deletions only. */
function demoStatusDiff(
  path: string,
  status: FileDiff['status'],
  rows: Array<readonly [' ' | '-' | '+', string]>,
  oldPath: string | null = null,
): FileDiff {
  const hunks = [packHunk(status === 'new' ? 0 : 1, status === 'deleted' ? 0 : 1, rows)];
  const { additions, deletions } = hunkLineCounts(hunks);
  return {
    path,
    oldPath,
    status,
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions,
    deletions,
    oldBytes: status === 'new' ? null : 640,
    newBytes: status === 'deleted' ? null : 720,
    hunks,
  };
}

const DEMO_SPLIT_DIFF_PATH = 'lynx-miniapp/pages/home/index.js';
const DEMO_SPLIT_DIFF_HUNKS: FileDiff['hunks'] = [
  packHunk(8, 8, [
    [' ', '      return;'],
    [' ', '    }'],
    [' ', "    service.on('panel-dialog-button-click', (data) => {"],
    [
      '+',
      "      const action = data?.confirm ? 'confirm' : data?.cancel ? 'cancel' : JSON.stringify(data);",
    ],
    [' ', '      this.setData({'],
    [
      '-',
      "        result: data?.confirm ? 'confirm' : data?.cancel ? 'cancel' : JSON.stringify(data),",
    ],
    ['+', "        result: `${data?.id || 'dialog'}: ${action}`,"],
    [' ', '      });'],
    [' ', '    });'],
    [' ', '  },'],
  ]),
];
const DEMO_SPLIT_FILE_TEXT = `${[
  'Page({',
  '  data: {',
  "    result: '',",
  '  },',
  '  onLoad() {',
  '    const service = getPanelService();',
  '    if (!service?.on) {',
  '      return;',
  '    }',
  "    service.on('panel-dialog-button-click', (data) => {",
  "      const action = data?.confirm ? 'confirm' : data?.cancel ? 'cancel' : JSON.stringify(data);",
  '      this.setData({',
  "        result: `${data?.id || 'dialog'}: ${action}`,",
  '      });',
  '    });',
  '  },',
  '  onShowPanelDialog() {',
  '    const service = getPanelService();',
  '    if (!service?.emit) {',
  "      this.setData({ result: 'no-panel-service' });",
  "      console.error('[home] panelService 不可用');",
  '      return;',
  '    }',
  '',
  '    const mock = {',
  "      title: '发现新的设备升级',",
  "      content: '检测到固件可升级，现在升级？',",
  "      cancelText: '取消',",
  "      confirmText: '确定',",
  '    };',
  '',
  "    this.setData({ result: 'sent' });",
  "    service.emit('show-panel-dialog', mock, (id) => {",
  "      console.log('[home] show-panel-dialog callback', id);",
  '      this.setData({ result: String(id) });',
  '    });',
  '  },',
  '});',
  '',
  'function getPanelService() {',
  "  if (typeof panelService !== 'undefined') {",
  '    return panelService;',
  '  }',
  "  if (typeof window !== 'undefined' && window.panelService) {",
  '    return window.panelService;',
  '  }',
  '  return null;',
  '}',
].join('\n')}\n`;
const DEMO_SPLIT_OLD_FILE_TEXT = DEMO_SPLIT_FILE_TEXT.replace(
  "      const action = data?.confirm ? 'confirm' : data?.cancel ? 'cancel' : JSON.stringify(data);\n",
  '',
).replace(
  "        result: `${data?.id || 'dialog'}: ${action}`,",
  "        result: data?.confirm ? 'confirm' : data?.cancel ? 'cancel' : JSON.stringify(data),",
);
const DEMO_SPLIT_DIFF: FileDiff = {
  path: DEMO_SPLIT_DIFF_PATH,
  oldPath: null,
  status: 'modified',
  isBinary: false,
  isImage: false,
  oldImage: null,
  newImage: null,
  additions: 2,
  deletions: 1,
  oldBytes: new TextEncoder().encode(DEMO_SPLIT_OLD_FILE_TEXT).length,
  newBytes: new TextEncoder().encode(DEMO_SPLIT_FILE_TEXT).length,
  hunks: DEMO_SPLIT_DIFF_HUNKS,
};

const DEMO_PARTIAL_HUNKS: FileDiff['hunks'] = [
  packHunk(128, 128, [
    [' ', "const DEMO_AI_KEYS = 'bayon-demo-ai-keys';"],
    ['-', 'const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));'],
    ['+', 'const delay = (ms = 80) => new Promise((r) => setTimeout(r, ms));'],
    [' ', 'let demoCli: CliToolStatus | null = null;'],
  ]),
  packHunk(
    231,
    231,
    [
      [' ', '  async stageHunk(path: string, file: string, hunkIndex: number): Promise<void> {'],
      ['-', '    if (!isTauri()) return;'],
      ['+', '    if (!isTauri()) {'],
      ['+', '      demo.demoStageHunk(file, hunkIndex);'],
      ['+', '      return;'],
      ['+', '    }'],
      [' ', "    return invoke('stage_hunk', { path, file, hunkIndex });"],
    ],
    'async stageHunk',
  ),
  packHunk(
    633,
    633,
    [
      [' ', '  async diffFile(path: string, file: string, staged: boolean): Promise<FileDiff> {'],
      ['-', '    if (!isTauri()) return demo.demoFileDiffFor(file, staged);'],
      ['+', '    if (!isTauri()) return demo.demoPartialFileDiff(file, staged);'],
      [' ', "    return invoke('diff_file', { path, file, staged });"],
    ],
    'async diffFile',
  ),
];

const DEMO_PARTIAL_STAGED_START = [1];

function syncPartialHunkStatus(world: DemoWorld): void {
  const file = world.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
  if (!file) return;
  file.staged = world.partialStaged.size > 0 ? 'modified' : null;
  file.unstaged = world.partialStaged.size < DEMO_PARTIAL_HUNKS.length ? 'modified' : null;
}

export function resetDemoPartialHunks(repo: string = demoRepo.path): void {
  const world = demoWorld(repo);
  world.partialStaged = new Set(DEMO_PARTIAL_STAGED_START);
  syncPartialHunkStatus(world);
}

export function demoStageHunk(repo: string, file: string, hunkIndex: number): void {
  const world = demoWorld(repo);
  if (file === DEMO_PARTIAL_HUNK_PATH) {
    const open = DEMO_PARTIAL_HUNKS.map((_, i) => i).filter((i) => !world.partialStaged.has(i));
    const original = open[hunkIndex];
    if (original === undefined) return;
    world.partialStaged.add(original);
    syncPartialHunkStatus(world);
    return;
  }
  toggleDemoHunk(world, file, hunkIndex, true);
}

export function demoUnstageHunk(repo: string, file: string, hunkIndex: number): void {
  const world = demoWorld(repo);
  if (file === DEMO_PARTIAL_HUNK_PATH) {
    const held = DEMO_PARTIAL_HUNKS.map((_, i) => i).filter((i) => world.partialStaged.has(i));
    const original = held[hunkIndex];
    if (original === undefined) return;
    world.partialStaged.delete(original);
    syncPartialHunkStatus(world);
    return;
  }
  toggleDemoHunk(world, file, hunkIndex, false);
}

function demoHunkSet(
  world: DemoWorld,
  row: { path: string; staged: string | null; unstaged: string | null },
  total: number,
): Set<number> {
  const picked = world.stagedHunks.get(row.path);
  if (picked) return new Set(picked);
  const set = new Set<number>();
  if (row.staged && !row.unstaged) {
    for (let i = 0; i < total; i++) set.add(i);
  }
  return set;
}

function applyDemoHunkSet(
  world: DemoWorld,
  row: { path: string; staged: string | null; unstaged: string | null },
  set: Set<number>,
  total: number,
): void {
  if (set.size === 0 || set.size >= total) {
    world.stagedHunks.delete(row.path);
    if (set.size === 0) {
      row.staged = null;
      row.unstaged = row.unstaged ?? 'modified';
    } else {
      row.staged =
        row.unstaged === 'untracked' ? 'new' : (row.unstaged ?? row.staged ?? 'modified');
      row.unstaged = null;
    }
    return;
  }
  world.stagedHunks.set(row.path, set);
  row.staged = 'modified';
  row.unstaged = 'modified';
}

/** `hunkIndex` is the index inside the unstaged (stage) or staged (unstage) diff, not the file. */
function toggleDemoHunk(world: DemoWorld, file: string, hunkIndex: number, stage: boolean): void {
  const row = world.files.find((f) => f.path === file);
  if (!row || row.unstaged === 'conflicted') return;
  const total = canonicalWorkingCopyDiff(file).hunks.length;
  if (total === 0) return;
  const set = demoHunkSet(world, row, total);
  const side: number[] = [];
  for (let i = 0; i < total; i++) {
    if (set.has(i) !== stage) side.push(i);
  }
  const canonical = side[hunkIndex];
  if (canonical === undefined) return;
  if (stage) set.add(canonical);
  else set.delete(canonical);
  applyDemoHunkSet(world, row, set, total);
}

const DEMO_SHORT_TEXT = `/** Whole file fits in the diff. */
export function shortNote() {
  return 'eof';
}
`;

/** Drop a side the status row does not own. Not binary/image, so the diff document treats it as absent. */
function blankWorkingCopySide(diff: FileDiff): FileDiff {
  return {
    ...diff,
    additions: 0,
    deletions: 0,
    hunks: [],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
  };
}

/**
 * One canonical change per path. The status row says which side owns it.
 * Both sides set means a hunk set splits that change — never a second copy.
 */
function projectWorkingCopyDiff(
  world: DemoWorld,
  path: string,
  staged: boolean,
  full: FileDiff,
): FileDiff {
  const row = world.files.find((file) => file.path === path);
  if (!row) return full;
  const onStaged = row.staged != null;
  const onUnstaged = row.unstaged != null;
  if (staged ? !onStaged : !onUnstaged) return blankWorkingCopySide(full);
  if (!(onStaged && onUnstaged)) return full;
  const held = path === DEMO_PARTIAL_HUNK_PATH ? world.partialStaged : world.stagedHunks.get(path);
  if (!held) return staged ? blankWorkingCopySide(full) : full;
  const hunks = full.hunks.filter((_, index) => (staged ? held.has(index) : !held.has(index)));
  return { ...full, hunks, ...hunkLineCounts(hunks) };
}

/** The pairSides.ts edit: comment lines change next to the code they describe. */
function demoPairSidesDiff(): FileDiff {
  const hunks = [
    packHunk(
      41,
      41,
      [
        [' ', '}'],
        [' ', ''],
        [' ', '/**'],
        ['-', ' * Token Dice distance. 0 is the same bag of tokens, 1 shares nothing.'],
        ['+', ' * Unique-word Dice similarity. Punctuation and repeated tokens do not count.'],
        [' ', ' * A single replaced line still pairs (see `alignGap`), so this only decides'],
        [' ', ' * among several candidates.'],
        [' ', ' */'],
        ['-', 'const MAX_LINE_DISTANCE = 0.4;'],
        ['+', 'const PAIR_SIMILARITY = 0.6;'],
        ['+', ''],
        ['+', 'const WORD = /[\\p{L}\\p{N}_]+/gu;'],
        [' ', ''],
        [' ', '/**'],
        [' ', ' * ponytail: past this many candidate pairs the gap zips by position.'],
      ],
      'export function tokenizeLine(line: string): string[] {',
    ),
    packHunk(
      59,
      61,
      [
        [' ', '  return out;'],
        [' ', '}'],
        [' ', ''],
        ['-', 'function tokenDistance(a: readonly string[], b: readonly string[]): number {'],
        ['-', '  const total = a.length + b.length;'],
        ['-', '  if (total === 0) return 0;'],
        ['-', '  const counts = new Map<string, number>();'],
        ['-', '  for (const token of a) counts.set(token, (counts.get(token) ?? 0) + 1);'],
        ['+', 'function wordsOf(text: string): Set<string> {'],
        ['+', '  WORD.lastIndex = 0;'],
        ['+', '  return new Set(text.match(WORD) ?? []);'],
        ['+', '}'],
        ['+', ''],
        ['+', 'function lineSimilarity(a: string, b: string): number {'],
        ['+', '  const left = wordsOf(a);'],
        ['+', '  const right = wordsOf(b);'],
        ['+', '  if (left.size === 0 && right.size === 0) return a.trim() === b.trim() ? 1 : 0;'],
        ['+', '  if (left.size === 0 || right.size === 0) return 0;'],
        [' ', '  let shared = 0;'],
        ['-', '  for (const token of b) {'],
        ['-', '    const n = counts.get(token) ?? 0;'],
        ['-', '    if (n === 0) continue;'],
        ['-', '    shared += 1;'],
        ['-', '    counts.set(token, n - 1);'],
        ['-', '  }'],
        ['-', '  return 1 - (2 * shared) / total;'],
        ['+', '  for (const word of left) if (right.has(word)) shared += 1;'],
        ['+', '  return (2 * shared) / (left.size + right.size);'],
        [' ', '}'],
        [' ', ''],
        [' ', '/**'],
        [' ', ' * Pair a run that had no identical line. One replacement stays one row.'],
        ['-', ' * Otherwise the first later line under {@link MAX_LINE_DISTANCE} wins, and'],
        ['+', ' * Otherwise the first later line at {@link PAIR_SIMILARITY} or above wins, and'],
        [' ', ' * the lines skipped to reach it stay unpaired.'],
        [' ', ' *'],
        [' ', ' * ponytail: first hit, not the best hit. Two similar lines that swapped order'],
      ],
      'function zipSides(m: number, n: number): AlignedPair[] {',
    ),
    packHunk(
      95,
      97,
      [
        [
          ' ',
          '    for (let i = 0; i < n; i++) out.push({ a: idxA[i] ?? null, b: idxB[i] ?? null });',
        ],
        [' ', '    return out;'],
        [' ', '  }'],
        ['-', '  const tokA = idxA.map((i) => tokenizeLine(linesA[i]));'],
        ['-', '  const tokB = idxB.map((i) => tokenizeLine(linesB[i]));'],
        [' ', '  const out: AlignedPair[] = [];'],
        [' ', '  let j = 0;'],
        [' ', '  for (let i = 0; i < idxA.length; i++) {'],
        [' ', '    let match = -1;'],
        [' ', '    for (let k = j; k < idxB.length; k++) {'],
        ['-', '      if (tokenDistance(tokA[i], tokB[k]) <= MAX_LINE_DISTANCE) {'],
        ['+', '      if (lineSimilarity(linesA[idxA[i]], linesB[idxB[k]]) >= PAIR_SIMILARITY) {'],
        [' ', '        match = k;'],
        [' ', '        break;'],
        [' ', '      }'],
      ],
      'function alignGap(',
    ),
    packHunk(
      121,
      121,
      [
        [' ', ''],
        [' ', '/**'],
        [' ', ' * Line up two sides of a conflict or a diff hunk. Identical lines anchor.'],
        ['-', ' * Between anchors, a line pairs with a later line only when the token distance'],
        ['-', ' * is small; a dissimilar line stays on its own row. One replaced line still'],
        ['+', ' * Between anchors, a line pairs with a later line only when the words still'],
        ['+', ' * match; a dissimilar line stays on its own row. One replaced line still'],
        [' ', ' * shares a row. Past the cell cap the whole pairing degrades to a plain zip.'],
        [' ', ' */'],
        [' ', 'export function pairSides(a: string[], b: string[]): AlignedPair[] {'],
      ],
      'function alignGap(',
    ),
  ];
  const { additions, deletions } = hunkLineCounts(hunks);
  return {
    path: DEMO_PAIR_SIDES_PATH,
    oldPath: null,
    status: 'modified',
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions,
    deletions,
    oldBytes: 4200,
    newBytes: 4300,
    hunks,
  };
}

/** The whole working-copy change for `path`, ignoring which side is staged. */
function canonicalWorkingCopyDiff(path: string): FileDiff {
  if (Object.hasOwn(DEMO_SHEBANG_FILES, path)) {
    const rows = DEMO_SHEBANG_FILES[path].split('\n').slice(2);
    const hunk = packHunk(
      3,
      3,
      rows.flatMap(
        (line): Array<readonly [' ' | '-' | '+', string]> =>
          line.includes('total + 1')
            ? [
                ['-', line.replace('total + 1', 'total')],
                ['+', line],
              ]
            : line.includes('Hello,')
              ? [
                  ['-', line.replace('Hello,', 'Hi,')],
                  ['+', line],
                ]
              : [[' ', line]],
      ),
    );
    const diff = demoStatusDiff(path, 'modified', []);
    return { ...diff, ...hunkLineCounts([hunk]), hunks: [hunk] };
  }
  if (DEMO_MINI_SCRIPT_PATHS.includes(path)) {
    return demoStatusDiff(
      path,
      'modified',
      DEMO_MINI_SCRIPT_TEXT.split('\n').flatMap(
        (line): Array<readonly [' ' | '-' | '+', string]> =>
          line.includes('count + 1')
            ? [
                ['-', line.replace('(count + 1)', 'count')],
                ['+', line],
              ]
            : [[' ', line]],
      ),
    );
  }
  if (
    path === DEMO_WXML_PATH ||
    path === 'miniapp/pages/home.tyml' ||
    path === 'miniapp/pages/home.custom'
  ) {
    return demoStatusDiff(
      path,
      'modified',
      DEMO_WXML_TEXT.split('\n').flatMap(
        (line): Array<readonly [' ' | '-' | '+', string]> =>
          line.includes('count + 1')
            ? [
                ['-', line.replace('count + 1', 'count')],
                ['+', line],
              ]
            : [[' ', line]],
      ),
    );
  }
  if (path === 'miniapp/pages/home.wxss' || path === 'miniapp/pages/home.tyss') {
    return demoStatusDiff(path, 'modified', [
      [' ', '.card {'],
      ['-', '  padding: 12rpx;'],
      ['+', '  padding: 24rpx;'],
      [' ', '  color: var(--foreground);'],
      [' ', '}'],
    ]);
  }
  if (DEMO_DIFF_SWITCH_PATHS.some((file) => file === path)) {
    const count = path === DEMO_DIFF_SWITCH_PATHS[0] ? 360 : 6;
    return demoStatusDiff(path, 'modified', [
      [' ', "export const switchLabel = 'shared row';"],
      ...Array.from({ length: count }, (_, index): ['+', string] => [
        '+',
        `export const switchRow${index} = '${path}: ${'switching keeps the painter mounted '.repeat(6)}';`,
      ]),
    ]);
  }
  if (path === DEMO_PAIR_SIDES_PATH) return demoPairSidesDiff();
  if (path === demoLargeFileDiff.path) return demoLargeFileDiff;
  if (path === DEMO_SPLIT_DIFF_PATH) return DEMO_SPLIT_DIFF;
  if (path === DEMO_PAIR_PATH) return demoPairDiff();
  if (path === DEMO_CONNECTOR_STRESS_PATH) return demoConnectorStressDiff();
  if (path === DEMO_WS_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', 'export function whitespaceFixture(ready: boolean) {'],
      ['-', '    if (ready) {'],
      ['+', '  if (ready) {'],
      ['-', '        return ready;'],
      ['+', '    return ready;'],
      ['-', '    }'],
      ['+', '  }'],
      [' ', ''],
      ['-', '  const result = format(ready, true);'],
      ['+', '  const result = format(ready,true);'],
      ['-', '  log(result);   '],
      ['+', '  log(result);'],
      ['-', "  return 'pending';"],
      ['+', "  return 'ready';"],
      [' ', '}'],
    ]);
  }
  if (path === DEMO_WS_STAGED_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', 'export function whitespaceStaged(ready: boolean) {'],
      ['-', '    return ready;'],
      ['+', '  return ready;'],
      [' ', '}'],
    ]);
  }
  if (path === DEMO_RESOLVED_CONFLICT_PATH) {
    // The resolution git staged for us: both sides kept, Current's guard first.
    return demoStatusDiff(path, 'modified', [
      [' ', "import { paletteFor } from './palette';"],
      [' ', ''],
      [' ', 'export function lanePalette(name: string): string[] {'],
      ['-', '  return paletteFor(name);'],
      ['+', '  const base = paletteFor(name);'],
      ['+', '  const unique = [...new Set(base)];'],
      ['+', '  if (unique.length === 0) return [FALLBACK];'],
      ['+', '  return unique;'],
      [' ', '}'],
    ]);
  }
  if (path === DEMO_PARTIAL_HUNK_PATH) {
    return {
      path,
      oldPath: null,
      status: 'modified',
      isBinary: false,
      isImage: false,
      oldImage: null,
      newImage: null,
      oldBytes: 2800,
      newBytes: 2950,
      ...hunkLineCounts(DEMO_PARTIAL_HUNKS),
      hunks: DEMO_PARTIAL_HUNKS,
    };
  }
  if (path === DEMO_SHORT_PATH) {
    return demoStatusDiff(
      path,
      'new',
      DEMO_SHORT_TEXT.replace(/\n$/, '')
        .split('\n')
        .map((content) => ['+', content] as const),
    );
  }
  if (path === DEMO_IMAGE_PATH) return demoImageDiff;
  if (path === DEMO_ADDED_IMAGE_PATH) return demoAddedImageDiff;
  if (path === DEMO_SVG_PATH) return demoSvgDiff;
  if (path === DEMO_BINARY_PATH) return demoBinaryDiff;
  if (path === DEMO_PDF_PATH) return demoPdfDiff;
  if (path === DEMO_FONT_PATH) return demoFontDiff;
  if (path === DEMO_AUDIO_PATH) return demoAudioDiff;
  if (path === DEMO_VIDEO_PATH) return demoVideoDiff;
  if (path === DEMO_RENAME_PATH) {
    return demoStatusDiff(
      DEMO_RENAME_PATH,
      'renamed',
      [
        [' ', "import { GraphRow } from './GraphRow';"],
        ['-', 'export function GraphView() {'],
        ['+', 'export function GraphCanvas() {'],
        ['+', '  // Preserve the visible graph rows.'],
        [' ', '  return <VirtualList />;'],
        [' ', '}'],
      ],
      DEMO_RENAME_OLD_PATH,
    );
  }
  if (path === DEMO_STAGED_RENAME_PATH) {
    return demoStatusDiff(
      DEMO_STAGED_RENAME_PATH,
      'renamed',
      [
        ['-', 'export function pathFormat(path: string) {'],
        ['+', 'export function formatPath(path: string) {'],
        [' ', "  return path.split('/').pop() ?? path;"],
        [' ', '}'],
      ],
      DEMO_STAGED_RENAME_OLD_PATH,
    );
  }
  if (path === DEMO_NESTED_RENAME_PATH) {
    return demoStatusDiff(
      DEMO_NESTED_RENAME_PATH,
      'renamed',
      [
        ['-', 'export function Tag({ children }: { children: React.ReactNode }) {'],
        ['+', 'export function Badge({ children }: { children: React.ReactNode }) {'],
        ['-', "  return <span className='tag'>{children}</span>;"],
        ['+', "  return <span className='badge'>{children}</span>;"],
        [' ', '}'],
      ],
      DEMO_NESTED_RENAME_OLD_PATH,
    );
  }
  if (path === DEMO_UNSTAGED_DELETE_PATH) {
    // One source for the hunk and for the text an earlier revision still reads.
    const rows = DEMO_LEGACY_NOTES_TEXT.split('\n')
      .slice(0, -1)
      .map((line) => ['-', line] as const);
    return demoStatusDiff(path, 'deleted', rows);
  }
  if (path === DEMO_TYPECHANGE_PATH) {
    // The engine folds Delta::Typechange into "modified"; the T mark rides on
    // FileStatus, not on the diff.
    return demoStatusDiff(path, 'modified', [
      ['-', '# Bayon'],
      ['-', ''],
      ['-', 'Desktop Git client.'],
      ['+', '#!/usr/bin/env bash'],
      ['+', '# README.md is now a symlink to docs/README.md in this demo fixture.'],
      ['+', 'exec cat "$(dirname "$0")/docs/README.md"'],
    ]);
  }
  if (path === DEMO_SUBMODULE_PATH) {
    return demoStatusDiff(path, 'modified', [
      ['-', 'Subproject commit a1b2c3d4e5f60718293a4b5c6d7e8f901234abcd'],
      ['+', 'Subproject commit f0e1d2c3b4a5968778695a4b3c2d1e0f98765432'],
      ['+', '# (dirty) uncommitted changes inside vendor/libfoo'],
    ]);
  }
  if (path === DEMO_ARCHITECTURE_PATH) {
    return demoStatusDiff(path, 'new', [
      ['+', '# Architecture'],
      ['+', ''],
      ['+', 'Bayon is an IDE companion: write code in your editor, manage Git here.'],
      ['+', ''],
      ['+', '## Layers'],
      ['+', ''],
      ['+', '- React UI → IPC → Rust + libgit2'],
      ['+', '- Preview layout: Working Copy + Diff (daily)'],
      ['+', '- History: graph on demand'],
    ]);
  }
  if (path === DEMO_VUE_PATH) {
    const hunks = [
      packHunk(5, 5, [
        [' ', '      v-if="n > 0"'],
        [' ', '      :class="{ primary: on }"'],
        ['-', '      @click="bump()"'],
        ['+', '      @click="step()"'],
        [' ', '    >'],
        ['-', '      {{ label }}'],
        ['+', '      {{ label }} ({{ n + 1 }})'],
      ]),
      packHunk(15, 15, [
        [' ', 'const n = ref<number>(1)'],
        ['-', 'const on = ref(false)'],
        ['+', 'const on = ref(true)'],
        [' ', "const label = computed(() => (on.value ? 'On' : 'Off'))"],
        [' ', 'function step(): void {'],
        [' ', '  n.value += 1'],
        [' ', '}'],
        [' ', 'const snippet = "</script>"'],
      ]),
      packHunk(24, 24, [
        [' ', '$accent: #c45c26;'],
        [' ', '.counter {'],
        ['-', '  color: #fff;'],
        ['+', '  color: $accent;'],
        [' ', '  button {'],
        ['-', '    font-weight: 400;'],
        ['+', '    font-weight: 600;'],
        [' ', '    &:hover { color: darken($accent, 8%); }'],
      ]),
    ];
    const { additions, deletions } = hunkLineCounts(hunks);
    return { ...demoStatusDiff(path, 'modified', []), hunks, additions, deletions };
  }
  if (path === DEMO_LESS_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', '@accent: #2563eb;'],
      ['-', '.btn { color: #111; }'],
      ['+', '.btn {'],
      ['+', '  color: @accent;'],
      ['+', '  &:hover { color: darken(@accent, 8%); }'],
      ['+', '}'],
    ]);
  }
  if (path === DEMO_SCSS_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', '$radius: 8px;'],
      ['-', '.chip { border-radius: 4px; }'],
      ['+', '.chip {'],
      ['+', '  border-radius: $radius;'],
      ['+', '  &--active { font-weight: 600; }'],
      ['+', '}'],
    ]);
  }
  if (path === DEMO_DOCKERFILE_PATH) {
    return demoStatusDiff(path, 'new', [
      ['+', 'FROM node:20-alpine'],
      ['+', 'WORKDIR /app'],
      ['+', 'COPY package.json bun.lock ./'],
      ['+', 'RUN bun install --frozen-lockfile'],
      ['+', 'COPY . .'],
      ['+', 'CMD ["bun", "run", "dev"]'],
    ]);
  }
  if (path === DEMO_MAKEFILE_PATH) {
    return demoStatusDiff(path, 'new', [
      ['+', '.PHONY: build test'],
      ['+', ''],
      ['+', 'build:'],
      ['+', '\tbun run build'],
      ['+', ''],
      ['+', 'test:'],
      ['+', '\tbun test'],
    ]);
  }
  if (path === DEMO_CMAKE_LISTS_PATH) {
    return demoStatusDiff(path, 'new', [
      ['+', 'cmake_minimum_required(VERSION 3.20)'],
      ['+', 'project(syntax_lab LANGUAGES CXX)'],
      ['+', 'add_executable(app main.cpp)'],
    ]);
  }
  if (path === DEMO_CMAKE_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', 'option(SYNTAX_LAB_TESTS "Build tests" ON)'],
      ['-', 'set(SYNTAX_LAB_WARNINGS OFF)'],
      ['+', 'set(SYNTAX_LAB_WARNINGS ON)'],
    ]);
  }
  if (path === DEMO_GITIGNORE_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', 'node_modules/'],
      [' ', 'dist/'],
      ['-', '.env'],
      ['+', '.env'],
      ['+', '.env.local'],
      ['+', '*.log'],
    ]);
  }
  if (path === DEMO_EDITORCONFIG_PATH) {
    return demoStatusDiff(path, 'new', [
      ['+', 'root = true'],
      ['+', ''],
      ['+', '[*]'],
      ['+', 'indent_style = space'],
      ['+', 'indent_size = 2'],
    ]);
  }
  if (path === DEMO_INI_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', '[app]'],
      ['-', 'theme = dark'],
      ['+', 'theme = system'],
      ['+', 'locale = en'],
    ]);
  }
  if (path === DEMO_PROPERTIES_PATH) {
    return demoStatusDiff(path, 'modified', [
      [' ', 'app.name=Bayon'],
      ['-', 'app.tagline=Git client'],
      ['+', 'app.tagline=Fast Git client'],
    ]);
  }
  if (path === 'src/old-layout.tsx') {
    return demoStatusDiff(path, 'deleted', [
      ['-', 'export function OldLayout() {'],
      ['-', '  return <ThreeColumnShell />;'],
      ['-', '}'],
    ]);
  }
  if (path === 'src/features/settings/NewThemePanel.tsx') {
    return demoStatusDiff(path, 'new', [
      ['+', "import { ThemeDots } from './ThemeDots';"],
      ['+', ''],
      ['+', 'export function NewThemePanel() {'],
      ['+', '  return <ThemeDots />;'],
      ['+', '}'],
    ]);
  }
  return { ...demoFileDiff, path };
}

/** `world` defaults to the bayon Working Copy — pass the viewing repo's world for the rest. */
export function demoFileDiffFor(
  path: string,
  staged = false,
  oid?: string,
  world: DemoWorld = demoWorld(demoRepo.path),
): FileDiff {
  if (path === DEMO_LARGE_DELETE_PATH) {
    return (
      yarnDeletion ?? {
        path,
        oldPath: null,
        status: 'deleted',
        isBinary: false,
        isImage: false,
        oldImage: null,
        newImage: null,
        additions: 0,
        deletions: 0,
        oldBytes: 512_000,
        newBytes: null,
        hunks: [],
      }
    );
  }
  if (oid) return generatedHistoryDiff(path, oid);
  return projectWorkingCopyDiff(world, path, staged, canonicalWorkingCopyDiff(path));
}

export function demoCommitSelectionDiff(repo: string, file: string): FileDiff {
  const world = demoWorld(repo);
  return world.selectionDiffs.get(file) ?? canonicalWorkingCopyDiff(file);
}

export function demoCommitSelectionPatch(repo: string, files: CommitSelectionFile[]): string {
  return files
    .map((file) => {
      const diff = demoCommitSelectionDiff(repo, file.file);
      if (
        !file.all &&
        JSON.stringify(commitDiffLines(diff)) !== JSON.stringify(file.expectedLines)
      ) {
        throw new Error(`${file.file} changed; select its changes again`);
      }
      const { selected } = partitionCommitDiff(diff, file);
      return [
        `diff --git a/${file.file} b/${file.file}`,
        `--- a/${file.file}`,
        `+++ b/${file.file}`,
        ...selected.hunks.flatMap((hunk) => [
          hunk.header,
          ...hunk.lines.map(
            (line) =>
              `${line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' '}${line.content}`,
          ),
        ]),
        '',
      ].join('\n');
    })
    .join('\n');
}

export function demoCommitSelected(repo: string, files: CommitSelectionFile[]): string {
  demoCommitSelectionPatch(repo, files);
  const world = demoWorld(repo);
  // Desktop rebuilds the index at commit time, so excluded files return to unstaged.
  demoUnstageAll(repo);
  for (const file of files) {
    const row = world.files.find((entry) => entry.path === file.file);
    if (!row) continue;
    if (file.all) {
      world.files = world.files.filter((entry) => entry.path !== file.file);
      world.selectionDiffs.delete(file.file);
    } else {
      const { remaining } = partitionCommitDiff(demoCommitSelectionDiff(repo, file.file), file);
      world.selectionDiffs.set(file.file, remaining);
      row.staged = null;
      row.unstaged = 'modified';
    }
  }
  if (repo === demoRepo.path) demoCompleteOperation();
  return 'demo-selected-commit-oid';
}

export function demoDiscardCommitLine(
  repo: string,
  file: string,
  kind: string,
  lineNo: number,
  expectedKey: string,
): void {
  const diff = demoCommitSelectionDiff(repo, file);
  const selectedLines = diff.hunks
    .flatMap((hunk) => hunk.lines)
    .filter(
      (line) =>
        line.kind === kind && (kind === 'addition' ? line.newLineNo : line.oldLineNo) === lineNo,
    )
    .map((line) => `${line.kind}:${lineNo}:${line.content}`);
  if (!selectedLines.includes(expectedKey))
    throw new Error('The line changed; select it again before discarding');
  const discarded = new Set(commitDiscardKeys(diff, expectedKey));
  let correction = 0;
  const hunks = diff.hunks.flatMap((hunk) => {
    const newStart = hunk.newStart + correction;
    let number = Math.max(1, newStart);
    const lines = hunk.lines.flatMap((line): typeof hunk.lines => {
      const drop = discarded.has(commitLineKey(line));
      if (line.kind === 'addition' && drop) {
        correction--;
        return [];
      }
      if (line.kind === 'deletion' && drop) {
        correction++;
        return [{ ...line, kind: 'context', newLineNo: number++ }];
      }
      return [{ ...line, newLineNo: line.kind === 'deletion' ? null : number++ }];
    });
    if (!lines.some((line) => line.kind !== 'context')) return [];
    const newLines = lines.filter((line) => line.kind !== 'deletion').length;
    return [{ ...hunk, newStart: newLines ? Math.max(1, newStart) : newStart, newLines, lines }];
  });
  const world = demoWorld(repo);
  if (!hunks.length) world.files = world.files.filter((row) => row.path !== file);
  world.selectionDiffs.set(file, { ...diff, hunks, ...hunkLineCounts(hunks) });
}

const demoContinuousReviewDiff = demoStatusDiff('src/shared/reviewRows.ts', 'modified', [
  ...Array.from({ length: 80 }, (_, index): [' ', string] => [
    ' ',
    `export const reviewRow${index} = 'Continuous review row ${index}';`,
  ]),
  ['-', "export const reviewMode = 'nested';"],
  ['+', "export const reviewMode = 'continuous';"],
  ...Array.from({ length: 40 }, (_, index): [' ', string] => [
    ' ',
    `export const reviewTail${index} = 'Review context after the change ${index}';`,
  ]),
  ['-', "export const reviewFooter = 'old';"],
  ['+', "export const reviewFooter = 'new';"],
  ...Array.from({ length: 10 }, (_, index): [' ', string] => [
    ' ',
    `export const footerRow${index} = ${index};`,
  ]),
]);

const DEMO_COMPARE_PATH = 'docs/compare-direction.md';
const DEMO_COMPARE_LINE = 'This file was added in the newer commit.';

export function demoFileText(
  path: string,
  staged = false,
  world: DemoWorld = demoWorld(demoRepo.path),
  selection = false,
  rev?: string | null,
): string | null {
  if (path === DEMO_COMPARE_PATH && rev) {
    return rev === ALL_COMMITS[0].oid ? `${DEMO_COMPARE_LINE}\n` : null;
  }
  if ((path === 'bun.lock' || path.endsWith('/bun.lock')) && rev) {
    const diff = commitLabDiff(rev)?.find((entry) => entry.path === path);
    if (diff) {
      return `${diff.hunks
        .flatMap((hunk) =>
          hunk.lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
        )
        .join('\n')}\n`;
    }
  }
  if (path === demoContinuousReviewDiff.path) {
    return `${demoContinuousReviewDiff.hunks
      .flatMap((hunk) =>
        hunk.lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
      )
      .join('\n')}\n`;
  }
  if (path === DEMO_LARGE_DELETE_PATH) return null;
  // The deleted document, as the revision before the deletion holds it. The demo
  // world has no per-revision file table, so any rev reads the last version.
  if (path === DEMO_UNSTAGED_DELETE_PATH && rev) return DEMO_LEGACY_NOTES_TEXT;
  const row = world.files.find((file) => file.path === path);
  const side = staged ? row?.staged : row?.unstaged;
  if (!selection && row && (side == null || side === 'deleted')) return null;
  if (
    path === DEMO_WXML_PATH ||
    path === 'miniapp/pages/home.tyml' ||
    path === 'miniapp/pages/home.custom'
  )
    return DEMO_WXML_TEXT;
  if (DEMO_MINI_SCRIPT_PATHS.includes(path)) return DEMO_MINI_SCRIPT_TEXT;
  if (Object.hasOwn(DEMO_SHEBANG_FILES, path)) return DEMO_SHEBANG_FILES[path];
  if (path === DEMO_MARKDOWN_PATH) return DEMO_MARKDOWN_TEXT;
  if (path === DEMO_VUE_PATH) return DEMO_VUE_TEXT;
  if (path === DEMO_SPLIT_DIFF_PATH) return DEMO_SPLIT_FILE_TEXT;
  if (path === DEMO_SHORT_PATH) return DEMO_SHORT_TEXT;
  if (path === demoLargeFileDiff.path) return paletteFileText;
  const diff = canonicalWorkingCopyDiff(path);
  let max = 0;
  for (const hunk of diff.hunks) max = Math.max(max, hunk.newStart + hunk.newLines - 1);
  max += 40;
  const lines = Array.from({ length: max }, (_, i) => `// line ${i + 1}`);
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      if (line.newLineNo != null) lines[line.newLineNo - 1] = line.content;
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Preview presence for the demo world: text or nothing, never "too large". */
export function demoFileState(
  path: string,
  staged = false,
  world: DemoWorld = demoWorld(demoRepo.path),
  rev?: string | null,
): 'present' | 'missing' {
  return demoFileText(path, staged, world, false, rev) == null ? 'missing' : 'present';
}

function isDemoEmptyCommit(oid: string): boolean {
  const commit = ALL_COMMITS[DEMO_NO_FILES_INDEX];
  return oid === commit.oid || oid === commit.shortOid;
}

export function demoCommitDiff(oid?: string): FileDiff[] {
  if (oid && isDemoEmptyCommit(oid)) return [];
  if (oid) {
    const lab = commitLabDiff(oid);
    if (lab) return lab;
  }
  if (isLargeDeleteCommit(oid)) {
    return [yarnDeletion ?? demoFileDiffFor(DEMO_LARGE_DELETE_PATH)].filter(Boolean) as FileDiff[];
  }
  // Side-lane commits open MultiDiff — seed a stacked set so the File dock is non-empty.
  if (isDemoMultiDiffCommit(oid)) {
    return [
      demoContinuousReviewDiff,
      demoFileDiff,
      demoStatusDiff('src/features/diff/MultiDiffPanel.tsx', 'new', [
        ['+', "import type { FileDiff } from '@bayon/core';"],
        ['+', ''],
        ['+', 'export function MultiDiffPanel({ oid }: { oid: string }) {'],
        ['+', '  return null;'],
        ['+', '}'],
      ]),
      demoStatusDiff('src/features/graph/drawGraph.ts', 'deleted', [
        ['-', 'export function drawGraph(ctx: CanvasRenderingContext2D) {'],
        ['-', '  ctx.clearRect(0, 0, width, height);'],
        ['-', '  paintLanes(ctx, rows);'],
        ['-', '}'],
      ]),
      demoStatusDiff('src/features/graph/store.ts', 'modified', [
        [' ', 'export function selectCommit(oid: string) {'],
        ['-', '  openInspector(oid);'],
        ['-', '  prefetchCommitFiles(oid);'],
        [' ', '  set({ selectedOid: oid });'],
        [' ', '}'],
      ]),
      demoStatusDiff('packages/core/src/graph/sideLane.ts', 'modified', [
        [' ', 'export function isSideLaneOid(lane: number, headLane: number) {'],
        ['+', '  if (headLane == null) return lane !== 0;'],
        ['+', '  return lane !== headLane;'],
        [' ', '}'],
      ]),
      demoStatusDiff(
        'src/features/inspector/Inspector.tsx',
        'renamed',
        [
          [' ', 'export function Inspector() {'],
          ['-', '  return <CommitDetails />;'],
          ['+', '  return <FileList />;'],
          [' ', '}'],
        ],
        'src/features/inspector/CommitDetails.tsx',
      ),
      demoImageDiff,
      demoBinaryDiff,
    ];
  }
  return [
    demoFileDiff,
    { ...demoFileDiff, path: 'src/features/graph/store.ts', additions: 8, deletions: 2 },
    {
      ...demoFileDiff,
      path: 'src/features/inspector/CommitDetails.tsx',
      additions: 22,
      deletions: 5,
    },
    demoImageDiff,
    demoBinaryDiff,
  ];
}

function reverseDemoDiff(diff: FileDiff): FileDiff {
  return {
    ...diff,
    path: diff.oldPath ?? diff.path,
    oldPath: diff.oldPath ? diff.path : null,
    status: diff.status === 'new' ? 'deleted' : diff.status === 'deleted' ? 'new' : diff.status,
    oldImage: diff.newImage,
    newImage: diff.oldImage,
    oldBytes: diff.newBytes,
    newBytes: diff.oldBytes,
    additions: diff.deletions,
    deletions: diff.additions,
    hunks: diff.hunks.map((hunk) => ({
      header: `@@ -${hunk.newStart},${hunk.newLines} +${hunk.oldStart},${hunk.oldLines} @@`,
      oldStart: hunk.newStart,
      oldLines: hunk.newLines,
      newStart: hunk.oldStart,
      newLines: hunk.oldLines,
      lines: hunk.lines.map((line) => ({
        ...line,
        kind:
          line.kind === 'addition' ? 'deletion' : line.kind === 'deletion' ? 'addition' : 'context',
        oldLineNo: line.newLineNo,
        newLineNo: line.oldLineNo,
      })),
    })),
  };
}

export function demoRangeDiff(fromOid: string, toOid: string): FileDiff[] {
  if (fromOid === toOid) return [];
  const commits = [...ALL_COMMITS, ...COMMIT_LAB_COMMITS];
  const fromIndex = commits.findIndex(
    (commit) => commit.oid === fromOid || commit.shortOid === fromOid,
  );
  const toIndex = commits.findIndex((commit) => commit.oid === toOid || commit.shortOid === toOid);
  if (fromIndex >= 0 && fromIndex === toIndex) return [];

  const reversed = fromIndex >= 0 && toIndex >= 0 ? fromIndex < toIndex : fromOid > toOid;
  const firstPair = Math.min(fromIndex, toIndex) === 0 && Math.max(fromIndex, toIndex) === 1;
  const diffs = firstPair
    ? [
        demoStatusDiff(DEMO_COMPARE_PATH, 'new', [['+', DEMO_COMPARE_LINE]]),
        canonicalWorkingCopyDiff(DEMO_RENAME_PATH),
      ]
    : demoCommitDiff(reversed ? fromOid : toOid);
  return reversed ? diffs.map(reverseDemoDiff) : diffs;
}

/** feature/lanes tip — side lane under main HEAD; Graph click opens MultiDiff in demo. */
export function demoSideLaneMultiDiffOid(): string {
  const tip = ALL_COMMITS.find((c) => c.refs.some((r) => r.shorthand === 'feature/lanes'));
  if (!tip) throw new Error('demo fixture missing feature/lanes tip');
  return tip.oid;
}

function isDemoMultiDiffCommit(oid?: string): boolean {
  if (!oid) return false;
  const commit =
    ALL_COMMITS.find((c) => c.oid === oid) ?? ALL_COMMITS.find((c) => c.oid.startsWith(oid));
  if (!commit) return false;
  return (
    commit.refs.some(
      (r) => r.shorthand === 'feature/lanes' || r.shorthand === 'feature/diff-viewer',
    ) ||
    commit.summary.includes('mid commit on the curve') ||
    commit.summary.includes('side-branch tip')
  );
}

const DEMO_COMMIT_FILE_PATHS = [
  'src/features/graph/GraphRow.tsx',
  'src/features/graph/store.ts',
  'src/features/graph/laneColors.ts',
  'src/features/inspector/CommitDetails.tsx',
  'src/features/inspector/Inspector.tsx',
  'src/features/diff/DiffPanel.tsx',
  'src/features/diff/diffCopy.tsx',
  'src/features/commit/WorkingCopyPanel.tsx',
  'src/features/conflicts/ConflictResolver.tsx',
  'src/features/sidebar/Sidebar.tsx',
  'src/features/ui/WorkspaceLayout.tsx',
  'src/features/settings/SettingsDialog.tsx',
  'src/core/ipc.ts',
  'src/core/demo.ts',
  'src/components/StatusBar.tsx',
  'packages/core/src/git/types.ts',
  'packages/core/src/git/blame.ts',
  'packages/core/src/ai/reachability.ts',
  'packages/design-system/src/tokens.css',
  'apps/desktop/src-tauri/src/core/blame.rs',
  'apps/desktop/src-tauri/src/lib.rs',
  'docs/Architecture.md',
  'docs/Testing-Guide.md',
  'tests/unit/graphLayout.test.ts',
  'tests/unit/accessibility.test.ts',
  'tests/e2e/smoke.test.ts',
  'CHANGELOG.md',
];

/** Demo: take one file out of a commit — see `demoUnstageFileFromCommit`. */
function unstagedFromCommitKey(oid: string, path: string): string {
  return `${oid}\0${path}`;
}

export function demoCommitFiles(oid?: string, path?: string): CommitFileInfo[] {
  if (!oid) return commitFilesFor(oid);
  // Read the world that owns the commit: a rewrite on another demo repo must not
  // consult bayon's set.
  const removed = demoWorld(path ?? demoRepo.path).unstagedFromCommit;
  if (removed.size === 0) return commitFilesFor(oid);
  return commitFilesFor(oid).filter((file) => !removed.has(unstagedFromCommitKey(oid, file.path)));
}

function commitFilesFor(oid?: string): CommitFileInfo[] {
  if (oid && isDemoEmptyCommit(oid)) return [];
  const lab = oid ? commitLabDiff(oid) : null;
  if (lab)
    return lab.map(({ path, oldPath, status, isBinary, isImage, additions, deletions }) => ({
      path,
      oldPath,
      status,
      isBinary,
      isImage,
      additions,
      deletions,
    }));
  const statuses = ['modified', 'new', 'deleted', 'modified'] as const;
  const extra = DEMO_COMMIT_FILE_PATHS.map((path, i) => ({
    path,
    oldPath: null,
    status: statuses[i % statuses.length],
    isBinary: false,
    isImage: false,
    additions: i % 5 === 3 ? 0 : (i % 7) * 6 + 4,
    deletions: i % 4 === 1 ? 0 : (i % 5) + 1,
  }));
  const largeDelete = isLargeDeleteCommit(oid);
  // One commit cannot touch a path twice, so the generated filler yields to a real
  // diff on the same path — otherwise blame reads the wrong status for it.
  const files = [
    ...demoCommitDiff(oid)
      .filter((diff) => !largeDelete || diff.path !== DEMO_LARGE_DELETE_PATH)
      .map((diff) => ({
        path: diff.path,
        oldPath: diff.oldPath,
        status: diff.status,
        isBinary: diff.isBinary,
        isImage: diff.isImage,
        additions: diff.additions,
        deletions: diff.deletions,
      })),
    ...extra,
  ].filter((file, i, all) => all.findIndex((other) => other.path === file.path) === i);
  if (largeDelete) {
    files.unshift({
      path: DEMO_LARGE_DELETE_PATH,
      oldPath: null,
      status: 'deleted',
      isBinary: false,
      isImage: false,
      additions: 0,
      deletions: yarnDeletion?.deletions ?? 942,
    });
  }
  return files;
}

const demoLaneColorsConflict = `import type { Lane } from './types';
import { paletteFor } from './palette';

const FALLBACK = '#888888';

export function laneColor(lane: Lane, palette: string[]): string {
<<<<<<< HEAD
  if (palette.length === 0) return FALLBACK;
  return palette[lane.index % palette.length];
||||||| parent
  return palette[lane.index % palette.length];
=======
  const index = lane.index % Math.max(palette.length, 1);
  return palette[index] ?? FALLBACK;
>>>>>>> feature/lane-colors
}

export function laneWidth(count: number): number {
  const base = 20;
<<<<<<< HEAD
  const min = 11;
  const max = 190;
  return Math.max(min, Math.min(base, Math.floor(max / Math.max(count, 1))));
=======
  return Math.max(11, Math.min(base, Math.floor(190 / Math.max(count, 1))));
>>>>>>> feature/lane-colors
}

export function laneLabel(lane: Lane): string {
<<<<<<< HEAD
  return \`lane \${lane.index + 1}\`;
=======
>>>>>>> feature/lane-colors
}

export function lanePalette(name: string): string[] {
  const base = paletteFor(name);
<<<<<<< HEAD
  const unique = [...new Set(base)];
  if (unique.length === 0) return [FALLBACK];
  return unique;
=======
  const unique = [...new Set(base)];
  return unique;
>>>>>>> feature/lane-colors
}

export const defaultPalette = paletteFor('angkor-dusk');
`;

const DEMO_CONFLICT_FILES = new Map<string, string>();
const DEMO_CONFLICT_DISK = new Map<string, string>();

/**
 * Conflicted earlier in this merge and already resolved. Git stages the resolution and drops
 * the file from the conflict list, so Working Copy shows it as a plain staged modification —
 * seeded here so demo mode reaches that state without resolving one by hand first.
 */
const DEMO_RESOLVED_CONFLICT_PATH = 'src/features/graph/lanePalette.ts';

const DEMO_CONFLICT_PATHS = [
  'src/features/graph/drawGraph.ts',
  'src/features/graph/laneColors.ts',
  DEMO_RESOLVED_CONFLICT_PATH,
] as const;

/** In-progress op independent of remaining conflict files (real git stays in merge after resolve). */
let demoInProgress: 'clean' | 'merge' | 'rebase' | 'cherrypick' | 'revert' = 'merge';

function syncDemoRepoState(): void {
  demoRepo.state = demoInProgress === 'clean' ? 'clean' : demoInProgress;
}

function removeConflictPathRows(): void {
  for (const path of DEMO_CONFLICT_PATHS) {
    demoStatus.files = demoStatus.files.filter((f) => f.path !== path);
  }
}

function syncConflictStatusRows(): void {
  for (const path of DEMO_CONFLICT_PATHS) {
    const existing = demoStatus.files.find((f) => f.path === path);
    if (DEMO_CONFLICT_FILES.has(path)) {
      if (existing) {
        existing.unstaged = 'conflicted';
        existing.staged = null;
      } else {
        demoStatus.files.push({
          path,
          origPath: null,
          staged: null,
          unstaged: 'conflicted',
        });
      }
    }
  }
  syncDemoRepoState();
}

export function seedDemoConflicts(): void {
  DEMO_CONFLICT_FILES.clear();
  DEMO_CONFLICT_DISK.clear();
  DEMO_CONFLICT_FILES.set('src/features/graph/drawGraph.ts', demoConflictContent);
  DEMO_CONFLICT_FILES.set('src/features/graph/laneColors.ts', demoLaneColorsConflict);
  demoInProgress = 'merge';
  syncConflictStatusRows();
  resolveDemoConflict(DEMO_RESOLVED_CONFLICT_PATH);
}

export function demoConflicts(path?: string): string[] {
  if (path && path !== demoRepo.path) return [];
  return [...DEMO_CONFLICT_FILES.keys()];
}

export function demoConflictFile(file: string): string {
  return DEMO_CONFLICT_DISK.get(file) ?? DEMO_CONFLICT_FILES.get(file) ?? '';
}

export function demoExternalConflictChange(
  file: string,
  action: 'edit' | 'clear' | 'resolve',
): void {
  if (!DEMO_CONFLICT_FILES.has(file)) return;
  const original = demoConflictFile(file);
  const content =
    action === 'edit'
      ? `// Updated in an external editor\n${original}`
      : parseConflicts(original)
          .flatMap((block) => (block.kind === 'text' ? block.lines : block.current))
          .join('\n');
  DEMO_CONFLICT_DISK.set(file, content);
  if (action === 'resolve') resolveDemoConflict(file, content);
}

export function demoResolveConflictChecked(
  file: string,
  content: string,
  expectedContent: string,
): void {
  if (!DEMO_CONFLICT_FILES.has(file)) {
    throw Object.assign(
      new Error('This file is no longer conflicted. Refresh before continuing.'),
      {
        code: 'conflict',
      },
    );
  }
  if (demoConflictFile(file) !== expectedContent) {
    throw Object.assign(
      new Error('This file changed outside Bayon. Reload it before marking it resolved.'),
      {
        code: 'conflict',
      },
    );
  }
  resolveDemoConflict(file, content);
}

/** Mark one conflict resolved (staged). Keeps merge/cherry-pick/… in progress until Abort or commit. */
export function resolveDemoConflict(file: string, content?: string): void {
  if (content != null) {
    DEMO_CONFLICT_DISK.set(file, content);
  }
  DEMO_CONFLICT_FILES.delete(file);
  const existing = demoStatus.files.find((f) => f.path === file);
  if (existing) {
    existing.unstaged = null;
    existing.staged = 'modified';
  } else {
    demoStatus.files.push({
      path: file,
      origPath: null,
      staged: 'modified',
      unstaged: null,
    });
  }
  syncDemoRepoState();
}

export function demoClearOperation(): void {
  DEMO_CONFLICT_FILES.clear();
  demoInProgress = 'clean';
  removeConflictPathRows();
  syncDemoRepoState();
}

/** Finish merge/cherry-pick after a successful commit (demo). */
export function demoCompleteOperation(): void {
  DEMO_CONFLICT_FILES.clear();
  demoInProgress = 'clean';
  removeConflictPathRows();
  syncDemoRepoState();
}

export function demoMergeMessage(): string | null {
  if (demoRepo.state !== 'merge') return null;
  const paths = DEMO_CONFLICT_PATHS.filter(
    (p) =>
      DEMO_CONFLICT_FILES.has(p) ||
      demoStatus.files.some((f) => f.path === p && f.staged === 'modified'),
  );
  const conflictLines =
    paths.length > 0 ? `\n\n# Conflicts:\n${paths.map((p) => `#\t${p}`).join('\n')}` : '';
  return `Merge branch 'feature/lane-colors' into main${conflictLines}\n`;
}

/** Merge `feature/lanes` (or any *lane*) re-seeds conflicts; other names succeed. */
export function demoMerge(name: string): {
  status: 'ok' | 'conflicts' | 'fast_forward';
  message: string;
} {
  if (/lane/i.test(name)) {
    seedDemoConflicts();
    return {
      status: 'conflicts',
      message: `Merged ${name} with conflicts (demo)`,
    };
  }
  const head = demoBranches.find((b) => b.isHead && !b.isRemote)?.name;
  if (head && demoMergeCanFastForward(head, name)) {
    return { status: 'fast_forward', message: `Fast-forwarded to ${name} (demo)` };
  }
  return { status: 'ok', message: `Merged ${name} (demo)` };
}

function demoTipOid(name: string): string | null {
  if (name === 'HEAD') return demoHeadOid();
  return demoBranches.find((branch) => branch.name === name)?.targetOid ?? null;
}

function demoHeadOid(): string | null {
  if (!demoRepo.isDetached && demoRepo.headBranch) {
    const branch = demoBranches.find((item) => !item.isRemote && item.name === demoRepo.headBranch);
    if (branch) return branch.targetOid;
  }
  return demoRepo.headOid;
}

function demoReachable(tip: string): Set<string> {
  const byOid = new Map(ALL_COMMITS.map((commit) => [commit.oid, commit]));
  const seen = new Set<string>();
  const stack = [tip];
  while (stack.length > 0) {
    const oid = stack.pop();
    if (!oid || seen.has(oid)) continue;
    seen.add(oid);
    const commit = byOid.get(oid);
    if (commit) for (const parent of commit.parents) stack.push(parent);
  }
  return seen;
}

/** Unique commits on each side. `headUnique` is commits on `target` not in `source`. */
export function demoBranchAheadBehind(
  target: string,
  source: string,
): { headUnique: number; sourceUnique: number } {
  const targetOid = demoTipOid(target);
  const sourceOid = demoTipOid(source);
  if (!targetOid || !sourceOid) return { headUnique: 0, sourceUnique: 0 };
  if (targetOid === sourceOid) return { headUnique: 0, sourceUnique: 0 };
  const fromTarget = demoReachable(targetOid);
  const fromSource = demoReachable(sourceOid);
  let headUnique = 0;
  let sourceUnique = 0;
  for (const oid of fromTarget) if (!fromSource.has(oid)) headUnique += 1;
  for (const oid of fromSource) if (!fromTarget.has(oid)) sourceUnique += 1;
  return { headUnique, sourceUnique };
}

/** True when `target` (usually HEAD) is a strict ancestor of `source`. */
export function demoMergeCanFastForward(target: string, source: string): boolean {
  const { headUnique, sourceUnique } = demoBranchAheadBehind(target, source);
  return headUnique === 0 && sourceUnique > 0;
}

/** HEAD and its ancestors, matching `commits_contained`. */
export function demoContainedInHead(oids: string[]): boolean[] {
  const head = demoHeadOid();
  if (!head) return oids.map(() => false);
  const contained = demoReachable(head);
  return oids.map((oid) => contained.has(oid));
}

/** Strict first-parent ancestor, stopping at a merge. Matches `rebase_base_ok`. */
export function demoRebaseBaseOk(base: string): boolean {
  const head = demoHeadOid();
  if (!head || head === base) return false;
  const byOid = new Map(ALL_COMMITS.map((commit) => [commit.oid, commit]));
  let oid: string | undefined = head;
  for (let step = 0; step < 500 && oid; step += 1) {
    const commit = byOid.get(oid);
    if (!commit || commit.parents.length !== 1) return false;
    const parent = commit.parents[0];
    if (!parent) return false;
    if (parent === base) return true;
    oid = parent;
  }
  return false;
}

export function demoRebaseContinue(path: string): ReturnType<typeof demoOperationContinue> {
  if (path !== DEMO_REBASE_LAB_PATH) return demoOperationContinue();
  const world = demoWorld(path);
  if (world.rebaseLab !== 'paused') throw new Error('No rebase in progress');
  if (world.files.some((file) => file.path === REBASE_BLOCKER)) {
    throw new Error(
      `Rebase stopped at ${REBASE_LAB_BLOCKED.shortOid} ${REBASE_LAB_BLOCKED.summary}. Move ${REBASE_BLOCKER} out of the working copy, then continue.`,
    );
  }
  world.rebaseLab = 'complete';
  return { status: 'ok', message: 'Rebase complete (demo)' };
}

export function demoRebaseAbort(path: string): void {
  if (path === DEMO_REBASE_LAB_PATH) {
    demoWorld(path).rebaseLab = undefined;
    return;
  }
  demoClearOperation();
}

export function demoOperationContinue(): { status: 'ok' | 'conflicts'; message: string } {
  if (DEMO_CONFLICT_FILES.size > 0) {
    return {
      status: 'conflicts',
      message: 'Resolve remaining conflicts before continuing (demo)',
    };
  }
  demoCompleteOperation();
  return { status: 'ok', message: 'Operation complete (demo)' };
}

export const demoConflictContent = `import { render } from './renderer';

export function drawGraph(rows: Row[]) {
<<<<<<< HEAD
  const palette = useThemePalette();
  return render(rows, { palette, animate: true });
=======
  const colors = legacyColors();
  return render(rows, { colors });
>>>>>>> feature/lane-colors
}
`;

// Seed after demoConflictContent is defined (drawGraph + laneColors bodies above).
seedDemoConflicts();

const demoPullRequest = (
  number: number,
  title: string,
  branch: string,
  author: string,
  draft: boolean,
  fork: boolean,
) => ({
  number,
  title,
  html_url: `https://github.com/demo/bayon/pull/${number}`,
  state: 'open',
  draft,
  merged_at: null,
  created_at: '2026-08-18T09:00:00Z',
  updated_at: '2026-08-21T14:00:00Z',
  user: { login: author, avatar_url: null },
  head: {
    ref: branch,
    sha: ALL_COMMITS[7].oid,
    repo: { full_name: fork ? `${author}/bayon` : 'demo/bayon' },
  },
  base: { ref: 'main' },
});

export const demoHostingAccounts = [
  {
    host: 'github.com',
    username: 'demo-user',
    provider: 'github',
    verified: true,
    isDefault: true,
  },
  {
    host: 'gitlab.com',
    username: 'demo-user',
    provider: 'gitlab',
    verified: true,
    isDefault: true,
  },
  {
    host: 'bitbucket.org',
    username: 'demo-user',
    provider: 'bitbucket',
    email: 'demo@example.com',
    verified: true,
    isDefault: true,
  },
];

export function demoAccountRepositoryResponse(rawUrl: string): AccountRepositoryResponse {
  const url = new URL(rawUrl);
  const later = url.searchParams.get('page') === '2';
  const next = new URL(url);
  next.searchParams.set('page', '2');
  const names = later
    ? ['demo/archived-handbook', 'demo/legacy-landing']
    : ['demo/shop-api', 'demo/design-system', 'demo/bayon'];
  switch (url.hostname) {
    case 'api.github.com':
      return {
        status: 200,
        body: JSON.stringify(names.map((name) => ({ full_name: name }))),
        link: later ? undefined : `<${next}>; rel="next"`,
      };
    case 'gitlab.com':
      return {
        status: 200,
        body: JSON.stringify(names.map((name) => ({ path_with_namespace: name }))),
        nextPage: later ? undefined : '2',
      };
    case 'api.bitbucket.org':
      if (url.pathname === '/2.0/user/workspaces') {
        return { status: 200, body: JSON.stringify({ values: [{ workspace: { slug: 'demo' } }] }) };
      }
      return {
        status: 200,
        body: JSON.stringify({
          values: names.map((name) => ({ repository: { full_name: name } })),
          next: later ? undefined : next.toString(),
        }),
      };
    default:
      return { status: 404, body: '' };
  }
}

export function demoForgeResponse(request: HttpRequest): HttpResponse {
  const url = request.url;
  if (request.method === 'POST' && url.includes('/pulls')) {
    const payload = JSON.parse(request.body ?? '{}') as {
      title?: string;
      head?: string;
      draft?: boolean;
    };
    return {
      status: 201,
      body: JSON.stringify(
        demoPullRequest(
          99,
          payload.title ?? 'New pull request',
          payload.head ?? 'feature/demo',
          'demo-user',
          payload.draft === true,
          false,
        ),
      ),
    };
  }
  if (url.includes('/collaborators')) {
    return {
      status: 200,
      body: JSON.stringify([
        { login: 'sokha', name: 'Sokha Chan', avatar_url: null },
        { login: 'dara', name: 'Dara Kim', avatar_url: null },
        { login: 'maly', name: 'Maly Sok', avatar_url: null },
      ]),
    };
  }
  if (url.includes('/issues')) {
    return {
      status: 200,
      body: JSON.stringify([
        {
          number: 68,
          title: 'Remotes panel: add/remove without leaving Cmd+K',
          html_url: 'https://github.com/demo/bayon/issues/68',
          state: 'open',
          user: { login: 'dara' },
        },
        {
          number: 113,
          title: 'Graph: Cursor-like multi-lane history',
          html_url: 'https://github.com/demo/bayon/issues/113',
          state: 'open',
          user: { login: 'sokha' },
        },
      ]),
    };
  }
  if (url.includes('/pulls')) {
    return {
      status: 200,
      body: JSON.stringify([
        demoPullRequest(
          12,
          'feat(diff): side-by-side word diff polish',
          'feature/diff-viewer',
          'dara',
          false,
          false,
        ),
        demoPullRequest(
          11,
          'fix(stash): apply race on fast repos',
          'fix/stash-race',
          'maly',
          true,
          false,
        ),
        demoPullRequest(
          9,
          'docs: translate first-launch guide',
          'docs/khmer-guide',
          'sokha',
          false,
          true,
        ),
      ]),
    };
  }
  return { status: 200, body: JSON.stringify({ default_branch: 'main' }) };
}

export const demoCliAgents: CliAgentInfo[] = [
  { id: 'claude', label: 'Claude Code', path: '/usr/local/bin/claude', version: '2.0.0 (demo)' },
  { id: 'codex', label: 'Codex CLI', path: '/usr/local/bin/codex', version: '0.4.0 (demo)' },
  { id: 'cursor', label: 'Cursor CLI', path: '/usr/local/bin/agent', version: '1.0.0 (demo)' },
];

export const DEMO_UNAVAILABLE_AI_MODEL = 'demo-unavailable';

export function demoCliRun(prompt?: string, args: string[] = []): CliRunResult {
  if (args.includes(DEMO_UNAVAILABLE_AI_MODEL)) {
    return {
      status: 1,
      stdout: '',
      stderr: 'Demo AI is unavailable. Clear the model override and test the connection again.',
      output: null,
    };
  }
  const text = (prompt ?? '').toLowerCase();
  if (text.includes('review')) {
    return {
      status: 0,
      stdout:
        '## Review\n- Prefer path-aware demo fixtures over global stubs\n- Stage/unstage should mutate Working Copy in browser demo\n- Conflict chrome needs status rows + repo.state',
      stderr: '',
      output: null,
    };
  }
  if (text.includes('commit') || text.includes('message')) {
    return {
      status: 0,
      stdout: 'feat: align demo fixtures with Working Copy and Diff gates (#114)',
      stderr: '',
      output: null,
    };
  }
  return {
    status: 0,
    stdout: 'feat: demo response — connect a real AI CLI in the desktop app',
    stderr: '',
    output: null,
  };
}

export function demoPrCheckout(path: string, branch: string, sourceRef: string): void {
  if (!demoBranches.some((b) => !b.isRemote && b.name === branch)) {
    demoCreateBranch(path, branch, ALL_COMMITS[7].oid, false);
  }
  const local = demoBranches.find((b) => !b.isRemote && b.name === branch);
  if (local) {
    local.upstream = sourceRef.includes('/') ? sourceRef : `origin/${sourceRef}`;
    local.targetOid = ALL_COMMITS[7].oid;
  }
  demoCheckout(path, branch);
}
const BLAME_SCRIPTS: Record<string, { text: string; sizes: number[]; seed: number }> = {
  'src/core/ipc.ts': {
    seed: 0,
    sizes: [2, 3, 2, 1],
    text: `import { invoke } from '@tauri-apps/api/core';

export async function fileBlame(path: string, file: string, rev?: string | null) {
  if (!isTauri()) return demo.demoFileBlame(file, rev ?? null);
  return invoke('file_blame', { path, file, rev });
}

export async function commitFiles(path: string, oid: string) {
  return invoke('commit_files', { path, oid });
}`,
  },
  'src/data/palette-seed.sql': {
    seed: 1,
    sizes: [8, 8, 8],
    text: `-- temple dusk palette
INSERT INTO palette (id, hex) VALUES (1, '#1a1510');
INSERT INTO palette (id, hex) VALUES (2, '#c45c26');
INSERT INTO palette (id, hex) VALUES (3, '#e8d5b5');
INSERT INTO palette (id, hex) VALUES (4, '#3d6b4f');
INSERT INTO palette (id, hex) VALUES (5, '#8b4513');
INSERT INTO palette (id, hex) VALUES (6, '#2c1810');
INSERT INTO palette (id, hex) VALUES (7, '#d4a574');
INSERT INTO palette (id, hex) VALUES (8, '#5c4033');
INSERT INTO palette (id, hex) VALUES (9, '#f4e4c1');
INSERT INTO palette (id, hex) VALUES (10, '#1f3a2e');
INSERT INTO palette (id, hex) VALUES (11, '#b8956a');
INSERT INTO palette (id, hex) VALUES (12, '#4a3728');
INSERT INTO palette (id, hex) VALUES (13, '#c9a227');
INSERT INTO palette (id, hex) VALUES (14, '#2a241c');
INSERT INTO palette (id, hex) VALUES (15, '#7a9e7e');
INSERT INTO palette (id, hex) VALUES (16, '#e07a3d');
INSERT INTO palette (id, hex) VALUES (17, '#3f2a1e');
INSERT INTO palette (id, hex) VALUES (18, '#f2efe6');
INSERT INTO palette (id, hex) VALUES (19, '#6b2d1a');
INSERT INTO palette (id, hex) VALUES (20, '#9caf88');
INSERT INTO palette (id, hex) VALUES (21, '#d9c4a0');
INSERT INTO palette (id, hex) VALUES (22, '#2e4057');
INSERT INTO palette (id, hex) VALUES (23, '#c73e1d');`,
  },
  'src/features/graph/CommitGraph.tsx': {
    seed: 2,
    sizes: [4, 5, 3],
    text: `export function CommitGraph() {
  const rows = useGraph((s) => s.rows);
  const virtualizer = useVirtualizer({
    count: rows.length,
\t  estimateSize: () => 36,
    overscan: 12,
  });

  return (
    <div ref={scrollRef} className="h-full overflow-auto">
      {virtualizer.getVirtualItems().map((item) => (
        <GraphRow key={rows[item.index].oid} row={rows[item.index]} />
      ))}
    </div>
  );
}`,
  },
  'src/old-layout.tsx': {
    seed: 3,
    sizes: [6],
    text: `// last revision that still had this file
export function OldLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr_280px] h-full">
      {children}
    </div>
  );
}`,
  },
  'src/features/graph/GraphCanvas.tsx': {
    seed: 4,
    sizes: [3, 4],
    text: `// moved from src/features/graph/GraphView.tsx
export function GraphCanvas({ rows }: { rows: GraphRow[] }) {
  return (
    <svg viewBox="0 0 240 800" className="h-full">
      {rows.map((row) => (
        <lane key={row.oid} x={row.lane * 16} y={row.index * 36} />
      ))}
    </svg>
  );
}`,
  },
};

function generatedHistoryDiff(path: string, oid: string): FileDiff {
  const name = path.split('/').pop() ?? path;
  const n = hashPath(`${path}:${oid}`);
  const add = 1 + (n % 4);
  const commit = fileHistoryCommits(path).find((c) => c.oid === oid);
  const renamed = path === DEMO_RENAME_PATH;
  if (renamed && commit?.summary.startsWith('refactor(graph): rename')) {
    return canonicalWorkingCopyDiff(path);
  }
  const deleted = path === 'src/old-layout.tsx';
  const lines: FileDiff['hunks'][number]['lines'] = [
    { kind: 'context', oldLineNo: 1, newLineNo: 1, content: `// ${path}` },
    {
      kind: 'deletion',
      oldLineNo: 2,
      newLineNo: null,
      content: deleted
        ? `export function OldLayout() { return null; }`
        : `// before ${oid.slice(0, 7)}`,
    },
    ...Array.from({ length: deleted ? 0 : add }, (_, i) => ({
      kind: 'addition' as const,
      oldLineNo: null,
      newLineNo: 2 + i,
      content:
        i === 0 ? `// ${commit?.summary ?? name} @ ${oid.slice(0, 7)}` : `  ${name} change ${i}`,
    })),
  ];
  return {
    path,
    oldPath: renamed ? 'src/features/graph/GraphView.tsx' : null,
    status: deleted ? 'deleted' : renamed ? 'renamed' : 'modified',
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: deleted ? 0 : add,
    deletions: 1,
    oldBytes: 1200 + (n % 800),
    newBytes: deleted ? null : 1300 + (n % 900),
    hunks: [
      {
        header: `@@ -1,2 +1,${deleted ? 1 : 1 + add} @@`,
        oldStart: 1,
        oldLines: 2,
        newStart: 1,
        newLines: deleted ? 1 : 1 + add,
        lines,
      },
    ],
  };
}

function hashPath(file: string): number {
  let n = 0;
  for (const ch of file) n = (n * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(n);
}

function generatedBlameLines(file: string): string[] {
  const name = file.split('/').pop() ?? file;
  const n = 8 + (hashPath(file) % 16);
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return `${ext === '.md' ? '#' : '//'} ${name} — ${n} demo lines`;
    if (ext === '.sql') return `INSERT INTO t VALUES (${i}, '${name}');`;
    if (ext === '.md') return `${i === 1 ? '##' : '-'} ${name} ${i}`;
    if (ext === '.css')
      return i === 1 ? `.${name.replace(/\W/g, '')} {` : `  --step-${i}: ${i * 8}%;`;
    if (ext === '.rs') return `    // ${name} arm ${i}`;
    return `  ${name} line ${i + 1}`;
  });
}

function paintBlameHunks(
  lines: string[],
  sizes: number[],
  seed: number,
  uncommittedLast: boolean,
): BlameHunk[] {
  const hunks: BlameHunk[] = [];
  let line = 1;
  let i = 0;
  while (line <= lines.length) {
    const count = Math.min(lines.length - line + 1, sizes[i % sizes.length]);
    const commit = ALL_COMMITS[(seed + i * 5) % 21];
    hunks.push({
      oid: commit.oid,
      shortOid: commit.shortOid,
      summary: commit.summary,
      authorName: commit.author.name,
      authorEmail: commit.author.email,
      time: commit.author.time,
      startLine: line,
      lineCount: count,
      committed: true,
    });
    line += count;
    i += 1;
  }
  if (uncommittedLast && hunks.length > 0) {
    const last = hunks[hunks.length - 1];
    hunks[hunks.length - 1] = {
      ...last,
      oid: '0'.repeat(40),
      shortOid: '0000000',
      summary: 'Uncommitted changes',
      authorName: 'Not committed yet',
      authorEmail: '',
      time: Date.now() / 1000,
      committed: false,
    };
  }
  return hunks;
}

export function demoEditors(): Array<{
  id: string;
  label: string;
  path: string;
  launch: string;
}> {
  return [
    {
      id: 'cursor',
      label: 'Cursor',
      path: '/Applications/Cursor.app',
      launch: 'app',
    },
    {
      id: 'vscode',
      label: 'Visual Studio Code',
      path: '/usr/local/bin/code',
      launch: 'binary',
    },
  ];
}

export function demoTerminals(): Array<{
  id: string;
  label: string;
  path: string;
  launch: string;
}> {
  return [
    {
      id: 'terminal',
      label: 'Terminal',
      path: '/Applications/Utilities/Terminal.app',
      launch: 'app',
    },
    {
      id: 'iterm2',
      label: 'iTerm2',
      path: '/Applications/iTerm.app',
      launch: 'app',
    },
  ];
}

export function demoFileBlame(file: string, rev?: string | null): FileBlame {
  if (file === DEMO_LARGE_DELETE_PATH) {
    const lines = [`/*! yarn 4.12.0 ${'x'.repeat(5001)} */`];
    return {
      path: file,
      rev: rev ?? null,
      lines,
      hunks: paintBlameHunks(lines, [1], 0, false),
    };
  }
  const wc = demoStatus.files.find((f) => f.path === file);
  const atCommit = demoCommitFiles().find((f) => f.path === file);
  const script = BLAME_SCRIPTS[file];
  const lines =
    file === DEMO_WXML_PATH ||
    file === 'miniapp/pages/home.tyml' ||
    file === 'miniapp/pages/home.custom'
      ? DEMO_WXML_TEXT.split('\n')
      : Object.hasOwn(DEMO_SHEBANG_FILES, file)
        ? DEMO_SHEBANG_FILES[file].split('\n')
        : DEMO_MINI_SCRIPT_PATHS.includes(file)
          ? DEMO_MINI_SCRIPT_TEXT.split('\n')
          : (script?.text.split('\n') ?? generatedBlameLines(file));
  const deleted =
    wc?.staged === 'deleted' || wc?.unstaged === 'deleted' || atCommit?.status === 'deleted';
  const addedAtCommit = !!rev && atCommit?.status === 'new';
  const sizes = addedAtCommit ? [lines.length] : (script?.sizes ?? [2 + (hashPath(file) % 5)]);
  const seed = script?.seed ?? hashPath(file);
  const uncommittedLast = !rev && !deleted && wc?.unstaged !== 'untracked' && wc?.staged !== 'new';
  return {
    path: file,
    rev: rev ?? null,
    lines,
    hunks: paintBlameHunks(lines, sizes, seed, uncommittedLast),
  };
}

/** Satisfied probe so Settings → Git paints a usable install in `bun run dev`. */
export function demoGitInstall(mode: string | null = null) {
  const missing = mode === 'missing';
  const old = mode === 'old';
  return {
    path: missing ? null : '/usr/bin/git',
    version: missing ? null : old ? 'git version 2.35.0' : 'git version 2.39.5',
    message: missing || old ? 'Install Git 2.36 or newer to run repository hooks.' : null,
    lfsPath: missing ? null : '/opt/homebrew/bin/git-lfs',
    sshPath: '/usr/bin/ssh',
    cliPath: missing ? null : '/usr/local/bin/bayon',
  };
}
