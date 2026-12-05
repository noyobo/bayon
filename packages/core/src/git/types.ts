export interface RepositoryInfo {
  path: string;
  name: string;
  headBranch: string | null;
  headOid: string | null;
  isDetached: boolean;
  isBare: boolean;
  state: RepoState;
  isWorktree: boolean;
  mainPath: string | null;
}

export interface WorktreeInfo {
  name: string;
  path: string;
  branch: string | null;
  headOid: string | null;
  isMain: boolean;
  isCurrent: boolean;
  isLocked: boolean;
  isDetached: boolean;
  isMissing: boolean;
  isDirty: boolean | null;
}

export interface WorktreeAddRequest {
  directory: string;
  branch: string;
  createBranch: boolean;
  base?: string | null;
}

export type RepoState = 'clean' | 'merge' | 'rebase' | 'cherrypick' | 'revert' | 'bisect';

export interface RecentRepository {
  path: string;
  name: string;
  lastOpenedAt: number;
}

export interface Signature {
  name: string;
  email: string;
  time: number;
}

export interface CommitInfo {
  oid: string;
  shortOid: string;
  summary: string;
  body: string;
  author: Signature;
  committer: Signature;
  parents: string[];
  refs: RefInfo[];
  isHead: boolean;
}

export type RefKind = 'localBranch' | 'remoteBranch' | 'tag' | 'head' | 'stash';

export interface RefInfo {
  kind: RefKind;
  name: string;
  shorthand: string;
}

export interface BranchInfo {
  name: string;
  isHead: boolean;
  isRemote: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  targetOid: string;
  targetTime: number;
}

export interface TagInfo {
  name: string;
  targetOid: string;
  message: string | null;
  isAnnotated: boolean;
}

export interface StashInfo {
  index: number;
  message: string;
  oid: string;
}

export interface RemoteInfo {
  name: string;
  url: string;
}

export interface SubmoduleInfo {
  name: string;
  path: string;
  url: string | null;
  headOid: string | null;
}

export type FileStatusKind =
  | 'new'
  | 'modified'
  | 'deleted'
  | 'renamed'
  | 'typechange'
  | 'conflicted'
  | 'untracked';

export interface FileStatus {
  path: string;
  origPath: string | null;
  staged: FileStatusKind | null;
  unstaged: FileStatusKind | null;
  isSubmodule?: boolean;
  submodulePointerChanged?: boolean;
  submoduleHasChanges?: boolean;
}

export interface PullPreview {
  source: string;
  ahead: number;
  behind: number;
  rebase: boolean;
  conflicts: string[];
  localChanges: string[];
}

export interface StatusSummary {
  files: FileStatus[];
  branch: string | null;
  ahead: number;
  behind: number;
}

export interface PostHookWarning {
  repoPath: string;
  hook: string;
  message: string;
  output: string;
}

export type DiffLineKind = 'context' | 'addition' | 'deletion';

export interface DiffLine {
  kind: DiffLineKind;
  oldLineNo: number | null;
  newLineNo: number | null;
  content: string;
  /** Paint only. Set by `markMovedLines`. Kind stays addition or deletion. */
  moved?: boolean;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  oldPath: string | null;
  status: 'new' | 'modified' | 'deleted' | 'renamed';
  hunks: DiffHunk[];
  isBinary: boolean;
  isImage: boolean;
  /** PDF preview. Optional so pre-existing fixtures omit it; read via `isPdfDiff`. */
  isPdf?: boolean;
  /** Font preview. Optional so pre-existing fixtures omit it; read via `isFontDiff`. */
  isFont?: boolean;
  /** Audio waveform preview. Optional so pre-existing fixtures omit it. */
  isAudio?: boolean;
  /** Video playback preview. Optional so pre-existing fixtures omit it. */
  isVideo?: boolean;
  /** Base64 media bytes, shared by image/PDF/font previews. */
  oldImage: string | null;
  newImage: string | null;
  additions: number;
  deletions: number;
  /** Bytes on the old side; null when added / unknown. */
  oldBytes: number | null;
  /** Bytes on the new side; null when deleted / unknown. */
  newBytes: number | null;
}

export interface CommitFileInfo {
  path: string;
  oldPath: string | null;
  status: 'new' | 'modified' | 'deleted' | 'renamed';
  isBinary: boolean;
  isImage: boolean;
  additions: number;
  deletions: number;
  sourceOid?: string;
}

export interface ConflictFile {
  path: string;
  content: string;
  hasMarkers: boolean;
}

export interface HistoryQuery {
  skip: number;
  limit: number;
  search?: string;
  author?: string;
  /** Walk tips. Empty walks every ref (heads, remotes, tags, stashes). */
  refs: string[];
}

export interface HistoryPage {
  commits: CommitInfo[];
  hasMore: boolean;
  total: number | null;
}

export interface HistoryPosition {
  index: number;
  oid: string;
}

export interface HistorySearchQuery {
  search: string;
  author?: string;
  /** Walk tips, same meaning as `HistoryQuery.refs`. */
  refs: string[];
}

export interface HistorySearch {
  matches: HistoryPosition[];
  truncated: boolean;
}

export type RebaseTodoAction = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';

export interface RebaseTodoEntry {
  oid: string;
  action: RebaseTodoAction;
  message?: string;
}

export interface BlameHunk {
  oid: string;
  shortOid: string;
  summary: string;
  authorName: string;
  authorEmail: string;
  time: number;
  startLine: number;
  lineCount: number;
  committed: boolean;
}

export interface FileBlame {
  path: string;
  rev: string | null;
  lines: string[];
  hunks: BlameHunk[];
}
