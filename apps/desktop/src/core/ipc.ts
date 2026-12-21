import type {
  AccountRepositoryResponse,
  AheadBehind,
  BranchInfo,
  CliAgentInfo,
  CliRunRequest,
  CliRunResult,
  CommitFileInfo,
  CommitInfo,
  CommitSelectionFile,
  ConflictFile,
  FileBlame,
  FileDiff,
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
  SavedAccountRef,
  StashInfo,
  StatusSummary,
  SubmoduleInfo,
  TagInfo,
  WorktreeAddRequest,
  WorktreeInfo,
} from '@bayon/core';
import { ignoreWhitespaceDiff } from '@bayon/core/diff/ignoreWhitespace';
import { appendGitignoreRule } from '@bayon/core/git/gitignore';
// Static: a dynamic import here costs the first command of the session a chunk fetch.
import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { createCommitFilesCache } from './commitFilesCache';
import {
  commitDiffResourceKey,
  commitDiffResources,
  commitTextResources,
} from './commitReviewResources';
import { cmdLogMeta, logger, setFileLoggingEnabled, stringifyLogValue } from './logger';

let demo = null as unknown as typeof import('./demo');
let pushAttemptCounter = 0;
const commitFilesCache = createCommitFilesCache<CommitFileInfo[]>();

export interface OpOutcome {
  status: 'ok' | 'conflicts' | 'up_to_date' | 'fast_forward';
  message: string;
}

export interface MediaBytes {
  old: string | null;
  new: string | null;
}

export interface IpcError {
  code: string;
  message: string;
}

export interface GeneratedKey {
  path: string;
  publicKey: string;
}

export interface HostingAccount {
  host: string;
  username: string;
  provider: string;
  verified: boolean;
  email?: string | null;
  verifiedAt?: number | null;
  expiresAt?: string | null;
  isDefault?: boolean;
}

export interface CliToolStatus {
  path: string;
}

/** The git that runs repository hooks. `message` is set when it is missing or older than 2.36. */
export interface GitInstall {
  lfsPath: string | null;
  sshPath: string | null;
  cliPath: string | null;
  path: string | null;
  version: string | null;
  message: string | null;
}

export interface EditorInfo {
  id: string;
  label: string;
  path: string;
  launch: string;
}

export type TerminalInfo = EditorInfo;

export type CliRequest =
  | { kind: 'open'; path: string }
  | { kind: 'clone'; url: string; into: string; branch?: string };

export type AccountCheckStatus = 'ok' | 'unauthorized' | 'unreachable' | 'unsupported' | 'no_token';

/**
 * What a revision holds at a path, as far as a preview cares. `too_large` is the
 * expand cap the diff already refuses to read past.
 */
export type PreviewFileState = 'present' | 'missing' | 'too_large';

export interface AccountCheckResult {
  status: AccountCheckStatus;
  expiresAt: string | null;
  accounts: HostingAccount[];
}

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

let windowApi: typeof import('@tauri-apps/api/window') | null = null;
if (isTauri()) {
  void import('@tauri-apps/api/window').then((mod) => {
    windowApi = mod;
  });
}

export async function hideMainWindow(): Promise<void> {
  if (!isTauri()) return;
  const api = windowApi ?? (await import('@tauri-apps/api/window'));
  await api.getCurrentWindow().hide();
}

export function startWindowDrag(event: { button: number; target: EventTarget | null }): void {
  if (event.button !== 0 || !windowApi) return;
  if (event.target instanceof Element && event.target.closest('.no-drag')) return;
  void windowApi.getCurrentWindow().startDragging();
}

/**
 * Fresh OS appearance. macOS is `NSApp.effectiveAppearance`. Other desktops
 * return null; the caller uses `prefers-color-scheme` after the window pin
 * is cleared.
 */
export async function systemTheme(): Promise<boolean | null> {
  if (!isTauri()) return null;
  return invoke<boolean | null>('system_theme');
}

/** Raise + focus the main window (tip shell or React first paint). */
export async function showMainWindow(): Promise<void> {
  if (!isTauri()) return;
  await invoke('reveal_main_window');
}

/** Persist the theme canvas so the next cold start opens in that color. */
export async function saveWindowChrome(chrome: {
  background: string;
  island: string;
  scheme: 'dark' | 'light';
  followSystem: boolean;
  light: string | null;
  dark: string | null;
  islandLight: string | null;
  islandDark: string | null;
}): Promise<void> {
  if (!isTauri()) return;
  await invoke('window_chrome_set', chrome);
}

/** Persist workspace island geometry for the next cold-start shell. */
export async function saveWindowLayout(layout: {
  mode: 'preview';
  preview?: { left: number; right: number; historyInspector: number; historyDiff: number };
  terminal?: { open: boolean; main: number; terminal: number };
}): Promise<void> {
  if (!isTauri()) return;
  await invoke('window_layout_set', { layout });
}

/** Persist workspace tabs so the next Tip Frame stamps the same repository. */
export async function saveBootTabs(tabs: string[]): Promise<void> {
  if (!isTauri()) return;
  await invoke('boot_tabs_set', { tabs });
}

export async function syntaxLanguages(): Promise<
  import('@bayon/core/fileAssociations').SyntaxLanguage[]
> {
  if (!isTauri()) return (await import('@/shared/highlight')).demoSyntaxLanguages();
  const [languages, { withFileTypeAliases }] = await Promise.all([
    invoke<import('@bayon/core/fileAssociations').SyntaxLanguage[]>('syntax_languages'),
    import('@/shared/fileTypeRegistry'),
  ]);
  return withFileTypeAliases(languages);
}

export interface HighlightInput {
  text: string;
  language: string | null;
  kind: string;
  fresh?: boolean;
  tail?: string;
}

export interface HighlightResult {
  lines: { start: number; end: number; className: string }[][];
  cancelled: boolean;
  parsedLines?: number;
  reusedLines?: number;
}

export async function highlightLines(
  token: number,
  generation: number,
  lines: HighlightInput[],
): Promise<HighlightResult | null> {
  if (!isTauri()) return null;
  const started = performance.now();
  const result = await invoke<HighlightResult>('highlight_lines', { token, generation, lines });
  if (result.parsedLines != null) {
    void logger.perf('syntax-highlight', {
      jobId: token,
      generation,
      duration_ms: Math.round(performance.now() - started),
      inputLines: lines.length,
      parsedLines: result.parsedLines,
      reusedLines: result.reusedLines,
      cancelled: result.cancelled,
    });
  }
  return result;
}

if (!isTauri()) {
  demo = await import('./demo');
}

let nextInvokeId = 0;

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const start = performance.now();
  const requestId = ++nextInvokeId;
  try {
    const result = await tauriInvoke<T>(command, args);
    const duration = Math.round(performance.now() - start);
    void logger.cmd(command, {
      ...cmdLogMeta(args, { status: 'ok', duration }),
      requestId,
      started_ms: Math.round(start),
    });
    return result;
  } catch (error) {
    const duration = Math.round(performance.now() - start);
    void logger.cmd(command, {
      ...cmdLogMeta(args, { status: 'error', duration, error: stringifyLogValue(error) }),
      requestId,
      started_ms: Math.round(start),
    });
    throw error;
  }
}

export async function listen(
  event: string,
  handler: (payload: unknown) => void,
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen(event, (e) => handler(e.payload));
  // Tauri's unlisten throws if called twice (`listeners[eventId]` already gone).
  // Effect cleanups + "already cancelled" paths often hit the same fn twice.
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    void unlisten();
  };
}

export async function listenPostHookWarnings(
  handler: (warning: PostHookWarning) => void,
): Promise<() => void> {
  if (!isTauri()) return demo.listenDemoPostHookWarnings(handler);
  return listen('post-hook-warning', (payload) => handler(payload as PostHookWarning));
}

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));

function noteFetched(path: string) {
  void import('@/features/repository/store').then(({ useRepo }) => {
    useRepo.getState().markFetched(path);
  });
}

function seedDemoFetched(path: string) {
  void import('@/features/repository/store').then(({ useRepo }) => {
    const repo = useRepo.getState();
    if (repo.lastFetchedAt[path] != null) return;
    const at = demo.demoFetchedAt(path);
    if (at == null) return;
    repo.markFetched(path, at);
  });
}

const DEMO_AI_KEYS = 'bayon-demo-ai-keys';
let demoCli: CliToolStatus | null = null;

const DEMO_PULL_PREVIEW = 'bayon-demo-pull-preview';

function demoPullScenario(): 'conflicts' | 'local' | null {
  try {
    const value = localStorage.getItem(DEMO_PULL_PREVIEW);
    return value === 'conflicts' || value === 'local' ? value : null;
  } catch {
    return null;
  }
}

function demoAiKeys(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_AI_KEYS) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function demoAiKeysSave(keys: Record<string, string>): void {
  localStorage.setItem(DEMO_AI_KEYS, JSON.stringify(keys));
}

const cancelledDemoClones = new Set<string>();

export const ipc = {
  async openRepository(path: string): Promise<RepositoryInfo> {
    if (!isTauri()) {
      await delay();
      seedDemoFetched(path);
      return demo.demoRepoAt(path);
    }
    return invoke('repo_open', { path });
  },
  async repoInfo(path: string): Promise<RepositoryInfo> {
    if (!isTauri()) return demo.demoRepoAt(path);
    return invoke('repo_info', { path });
  },
  async refFingerprint(path: string): Promise<string> {
    if (!isTauri()) return 'demo';
    return invoke('repo_ref_fingerprint', { path });
  },
  async initRepository(path: string): Promise<RepositoryInfo> {
    if (!isTauri()) return demo.demoRepo;
    return invoke('repo_init', { path });
  },
  async cloneRepository(
    url: string,
    into: string,
    branch: string | null,
    operationId: string,
    account?: SavedAccountRef,
  ): Promise<string> {
    if (!isTauri()) {
      await delay(600);
      if (cancelledDemoClones.delete(operationId)) throw new Error('clone cancelled');
      return demo.demoRepo.path;
    }
    return invoke('repo_clone', { url, into, branch, operationId, account });
  },
  async cancelClone(operationId: string): Promise<void> {
    if (!isTauri()) {
      cancelledDemoClones.add(operationId);
      return;
    }
    return invoke('repo_clone_cancel', { operationId });
  },
  async status(path: string): Promise<StatusSummary> {
    if (!isTauri()) return demo.demoStatusAt(path);
    return invoke('repo_status', { path });
  },
  async stateCleanup(path: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('state_cleanup', { path });
  },
  async recentRepositories(): Promise<RecentRepository[]> {
    if (!isTauri()) return demo.demoRecents;
    return invoke('recent_repositories');
  },
  async removeRecent(path: string): Promise<RecentRepository[]> {
    if (!isTauri()) return demo.demoRecents.filter((r) => r.path !== path);
    return invoke('recent_remove', { path });
  },

  async configGet(path: string | null, key: string, local = false): Promise<string | null> {
    if (!isTauri())
      return key === 'user.name' ? 'Demo User' : key === 'user.email' ? 'demo@bayon.dev' : null;
    return invoke('config_get', { path, key, local });
  },
  async configSet(path: string | null, key: string, value: string, global: boolean): Promise<void> {
    if (!isTauri()) return;
    return invoke('config_set', { path, key, value, global });
  },

  async stageFile(path: string, file: string): Promise<void> {
    if (!isTauri()) {
      demo.demoStageFile(path, file);
      return;
    }
    return invoke('stage_file', { path, file });
  },
  async unstageFile(path: string, file: string): Promise<void> {
    if (!isTauri()) {
      demo.demoUnstageFile(path, file);
      return;
    }
    return invoke('unstage_file', { path, file });
  },
  async stageAll(path: string): Promise<void> {
    if (!isTauri()) {
      demo.demoStageAll(path);
      return;
    }
    return invoke('stage_all', { path });
  },
  async unstageAll(path: string): Promise<void> {
    if (!isTauri()) {
      demo.demoUnstageAll(path);
      return;
    }
    return invoke('unstage_all', { path });
  },
  async discardFile(path: string, file: string): Promise<boolean> {
    if (!isTauri()) return demo.demoDiscardFile(path, file);
    return invoke('discard_file', { path, file });
  },
  async discardAll(path: string): Promise<string[]> {
    if (!isTauri()) return demo.demoDiscardAll(path);
    return invoke('discard_all', { path });
  },
  async discardStagedFile(path: string, file: string): Promise<boolean> {
    if (!isTauri()) return demo.demoDiscardStagedFile(path, file);
    return invoke('discard_staged_file', { path, file });
  },
  async discardStagedAll(path: string): Promise<string[]> {
    if (!isTauri()) return demo.demoDiscardStagedAll(path);
    return invoke('discard_staged_all', { path });
  },
  async discardFiles(path: string, files: { file: string; staged: boolean }[]): Promise<string[]> {
    if (!isTauri()) return demo.demoDiscardFiles(path, files);
    return invoke('discard_files', { path, files });
  },
  async stageHunk(path: string, file: string, hunkIndex: number): Promise<void> {
    if (!isTauri()) {
      demo.demoStageHunk(path, file, hunkIndex);
      return;
    }
    return invoke('stage_hunk', { path, file, hunkIndex });
  },
  async unstageHunk(path: string, file: string, hunkIndex: number): Promise<void> {
    if (!isTauri()) {
      demo.demoUnstageHunk(path, file, hunkIndex);
      return;
    }
    return invoke('unstage_hunk', { path, file, hunkIndex });
  },
  async stageLine(path: string, file: string, kind: string, lineNo: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('stage_line', { path, file, kind, lineNo });
  },
  async unstageLine(path: string, file: string, kind: string, lineNo: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('unstage_line', { path, file, kind, lineNo });
  },
  async discardLine(path: string, file: string, kind: string, lineNo: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('discard_line', { path, file, kind, lineNo });
  },
  async readFile(path: string, file: string): Promise<string> {
    if (!isTauri()) return '// demo mode — editing is available in the desktop app\n';
    return invoke('read_file', { path, file });
  },
  async writeFile(path: string, file: string, content: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('write_file', { path, file, content });
  },
  async appendGitignore(path: string, pattern: string): Promise<void> {
    if (!isTauri()) {
      demo.demoAppendGitignore(path, pattern);
      return;
    }
    let current = '';
    try {
      current = await invoke<string>('read_file', { path, file: '.gitignore' });
    } catch (error) {
      if ((error as { code?: string }).code !== 'not_found') throw error;
    }
    const next = appendGitignoreRule(current, pattern);
    if (next === current) return;
    await invoke('write_file', { path, file: '.gitignore', content: next });
  },
  async openPath(target: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('open_path', { path: target });
  },
  async openInEditor(target: string, editor: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('open_in_editor', { path: target, editor });
  },
  async editorsDetect(): Promise<EditorInfo[]> {
    if (!isTauri()) {
      await delay(80);
      return demo.demoEditors();
    }
    return invoke('editors_detect');
  },
  async openInTerminal(target: string, terminal: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('open_in_terminal', { path: target, terminal });
  },
  async terminalsDetect(): Promise<TerminalInfo[]> {
    if (!isTauri()) {
      await delay(80);
      return demo.demoTerminals();
    }
    return invoke('terminals_detect');
  },
  async pathsExist(paths: string[]): Promise<boolean[]> {
    if (!isTauri()) return paths.map((p) => p !== demo.DEMO_MISSING_REPO_PATH);
    return invoke('paths_exist', { paths });
  },
  async revealPath(target: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('reveal_path', { path: target });
  },
  async deleteFile(path: string, file: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('delete_file', { path, file });
  },
  async commit(path: string, message: string): Promise<string> {
    if (!isTauri()) {
      await delay(200);
      demo.demoCompleteOperation();
      return 'demo-commit-oid';
    }
    return invoke('commit_create', { path, message });
  },
  async commitSelectionDiff(
    path: string,
    file: string,
    ignoreWhitespace: boolean = false,
  ): Promise<FileDiff> {
    if (!isTauri()) {
      const diff = demo.demoCommitSelectionDiff(path, file);
      return ignoreWhitespace ? ignoreWhitespaceDiff(diff, ignoreWhitespace) : diff;
    }
    const diff = await invoke<FileDiff>('commit_selection_diff', {
      path,
      file,
      ignoreWhitespace: ignoreWhitespace === true,
    });
    return diff;
  },
  async commitSelectionText(path: string, file: string): Promise<string | null> {
    if (!isTauri()) return demo.demoFileText(file, false, demo.demoWorld(path), true);
    return invoke('diff_file_text', { path, file, rev: null, staged: false });
  },
  async discardCommitLine(
    path: string,
    file: string,
    kind: string,
    lineNo: number,
    expectedKey: string,
  ): Promise<void> {
    if (!isTauri()) {
      demo.demoDiscardCommitLine(path, file, kind, lineNo, expectedKey);
      return;
    }
    return invoke('commit_selection_discard_line', { path, file, kind, lineNo, expectedKey });
  },
  async commitSelectionPatch(path: string, files: CommitSelectionFile[]): Promise<string> {
    if (!isTauri()) return demo.demoCommitSelectionPatch(path, files);
    return invoke('commit_selection_patch', { path, files });
  },
  async commitSelected(
    path: string,
    message: string | null,
    amend: boolean,
    files: CommitSelectionFile[],
    allowEmpty = false,
  ): Promise<string> {
    if (!isTauri()) {
      await delay(200);
      return demo.demoCommitSelected(path, files);
    }
    return invoke('commit_selected', { path, message, amend, files, allowEmpty });
  },
  async amend(path: string, message: string | null): Promise<string> {
    if (!isTauri()) return 'demo-amend-oid';
    return invoke('commit_amend', { path, message });
  },
  async reword(path: string, oid: string, message: string): Promise<string> {
    if (!isTauri()) {
      await delay(80);
      return demo.demoReword(oid, message);
    }
    return invoke('commit_reword', { path, oid, message });
  },
  /**
   * Take one file out of an unpushed HEAD commit. Returns the new tip oid.
   * The old oid no longer exists, so its cached file list is dropped.
   */
  async unstageFileFromCommit(path: string, oid: string, file: string): Promise<string> {
    if (!isTauri()) {
      await delay(120);
      return demo.demoUnstageFileFromCommit(path, oid, file);
    }
    const newOid = await invoke<string>('commit_unstage_file', { path, oid, file });
    commitFilesCache.invalidate(path, oid);
    return newOid;
  },
  async revert(path: string, oid: string): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: 'Reverted (demo)' };
    return invoke('commit_revert', { path, oid });
  },

  async history(path: string, query: HistoryQuery): Promise<HistoryPage> {
    if (!isTauri()) {
      await delay(60);
      return demo.demoHistory(query, path);
    }
    return invoke('history_list', { path, query });
  },
  async historyCount(path: string, refs: string[]): Promise<number> {
    if (!isTauri()) return demo.demoHistoryCount(refs, path);
    return invoke('history_count', { path, refs });
  },
  /** SHAs ahead of upstream — GitHub Desktop `localCommitSHAs` (`upstream..HEAD`). */
  async unpushedOids(path: string): Promise<string[]> {
    if (!isTauri()) return demo.demoUnpushedOids(path);
    return invoke('history_unpushed', { path });
  },
  /** Local tags missing on remote — Desktop tags-to-push inventory (one ls-remote). */
  async unpushedTags(path: string, remote: string): Promise<string[]> {
    if (!isTauri()) return demo.demoUnpushedTags(path);
    return invoke('remote_unpushed_tags', { path, remote });
  },
  /** Row index of `rev` in the walk `history` builds — pass the same `refs`. */
  async historyPosition(
    path: string,
    rev: string,
    refs: string[],
  ): Promise<HistoryPosition | null> {
    if (!isTauri()) return demo.demoHistoryPosition(rev, refs, path);
    return invoke('history_position', { path, rev, refs });
  },
  async historySearch(path: string, query: HistorySearchQuery): Promise<HistorySearch> {
    if (!isTauri()) {
      await delay(40);
      return demo.demoHistorySearch(query, path);
    }
    return invoke('history_search', { path, query });
  },
  async commitInfo(path: string, oid: string): Promise<CommitInfo> {
    if (!isTauri()) return demo.demoCommitInfo(oid);
    return invoke('history_commit', { path, oid });
  },
  async fileHistory(
    path: string,
    file: string,
    limit?: number,
    skip?: number,
  ): Promise<HistoryPage> {
    if (!isTauri()) {
      await delay(60);
      return demo.demoFileHistory(file, limit ?? 25, skip ?? 0);
    }
    return invoke('history_file', { path, file, limit, skip });
  },
  async repoFiles(path: string): Promise<string[]> {
    if (!isTauri()) {
      return ['src/main.ts', 'src/app/App.tsx', 'src/graph/layout.ts', 'README.md', 'package.json'];
    }
    return invoke('repo_files', { path });
  },

  async branches(path: string): Promise<BranchInfo[]> {
    if (!isTauri()) return demo.demoBranchesAt(path);
    return invoke('branch_list', { path });
  },
  async recentBranches(path: string, limit = 3): Promise<string[]> {
    if (!isTauri()) return demo.demoRecentBranches().slice(0, limit);
    return invoke('branch_recent', { path, limit });
  },
  async createBranch(
    path: string,
    name: string,
    fromOid: string | null,
    checkout: boolean,
  ): Promise<void> {
    if (!isTauri()) {
      demo.demoCreateBranch(path, name, fromOid, checkout);
      return;
    }
    return invoke('branch_create', { path, name, fromOid, checkout });
  },
  async deleteBranch(path: string, name: string, remote: boolean, force = false): Promise<void> {
    if (!isTauri()) {
      demo.demoDeleteBranch(name, remote, force);
      return;
    }
    return invoke('branch_delete', { path, name, remote, force });
  },
  async deleteBranchLocalAndRemote(
    path: string,
    name: string,
    remote: string,
    remoteBranch: string,
  ): Promise<OpOutcome> {
    if (!isTauri()) {
      demo.demoDeleteBranchLocalAndRemote(name, remote, remoteBranch);
      return { status: 'ok', message: `Deleted ${name} and ${remote}/${remoteBranch}` };
    }
    return invoke('branch_delete_local_and_remote', { path, name, remote, remoteBranch });
  },
  async mergedRemoteBranches(
    path: string,
    remote: string,
  ): Promise<{ defaultBranch: string; names: string[] }> {
    if (!isTauri()) {
      await delay(150);
      return demo.demoMergedRemoteBranches(remote);
    }
    return invoke('branch_merged_remotes', { path, remote });
  },
  async deleteRemoteBranches(path: string, remote: string, names: string[]): Promise<OpOutcome> {
    if (!isTauri()) {
      await delay(150);
      demo.demoDeleteRemoteBranches(remote, names);
      return {
        status: 'ok',
        message:
          names.length === 1
            ? `Deleted ${names[0]} from ${remote}`
            : `Deleted ${names.length} branches from ${remote}`,
      };
    }
    return invoke('branch_delete_remote_branches', { path, remote, names });
  },
  async remoteHasRef(path: string, remote: string, gitRef: string): Promise<boolean> {
    if (!isTauri()) return demo.demoRemoteHasRef(remote, gitRef);
    return invoke('remote_has_ref', { path, remote, gitRef });
  },
  async renameBranch(path: string, oldName: string, newName: string): Promise<void> {
    if (!isTauri()) {
      demo.demoRenameBranch(oldName, newName);
      return;
    }
    return invoke('branch_rename', { path, oldName, newName });
  },
  async checkout(path: string, name: string): Promise<void> {
    if (!isTauri()) {
      demo.demoCheckout(path, name);
      return;
    }
    return invoke('branch_checkout', { path, name });
  },
  async checkoutDetached(path: string, rev: string): Promise<void> {
    if (!isTauri()) {
      demo.demoCheckoutDetached(path, rev);
      return;
    }
    return invoke('checkout_detached', { path, rev });
  },
  async merge(path: string, name: string, noFf = false): Promise<OpOutcome> {
    if (!isTauri()) return demo.demoMerge(name);
    return invoke('branch_merge', { path, name, noFf });
  },
  async squashMerge(path: string, name: string): Promise<OpOutcome> {
    if (!isTauri()) return demo.demoMerge(name);
    return invoke('branch_squash_merge', { path, name });
  },
  async mergeAbort(path: string): Promise<void> {
    if (!isTauri()) {
      demo.demoClearOperation();
      return;
    }
    return invoke('merge_abort', { path });
  },
  async mergeMessage(path: string): Promise<string | null> {
    if (!isTauri()) return demo.demoMergeMessage();
    return invoke('merge_message', { path });
  },
  async branchAheadBehind(path: string, target: string, source: string): Promise<AheadBehind> {
    if (!isTauri()) return demo.demoBranchAheadBehind(target, source);
    return invoke('branch_ahead_behind', { path, target, source });
  },
  async commitsContained(path: string, oids: string[]): Promise<boolean[]> {
    if (!isTauri()) return demo.demoContainedInHead(oids);
    return invoke('commits_contained', { path, oids });
  },
  async rebaseBaseOk(path: string, baseOid: string): Promise<boolean> {
    if (!isTauri()) return demo.demoRebaseBaseOk(baseOid);
    return invoke('rebase_base_ok', { path, baseOid });
  },
  async divergedIsLocalRewrite(path: string, branch: string): Promise<boolean> {
    if (!isTauri()) return demo.demoDivergedIsLocalRewrite(path, branch);
    return invoke('branch_diverged_is_local_rewrite', { path, branch });
  },
  async rebase(path: string, upstream: string): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: `Rebased onto ${upstream} (demo)` };
    return invoke('branch_rebase', { path, upstream });
  },
  async rebaseContinue(path: string): Promise<OpOutcome> {
    if (!isTauri()) return demo.demoRebaseContinue(path);
    return invoke('rebase_continue', { path });
  },
  async rebaseAbort(path: string): Promise<void> {
    if (!isTauri()) return demo.demoRebaseAbort(path);
    return invoke('rebase_abort', { path });
  },
  async rebaseCommits(path: string, baseOid: string): Promise<CommitInfo[]> {
    if (!isTauri()) {
      await delay(60);
      const all = demo.demoHistory({ skip: 0, limit: 200, refs: [] }, path).commits;
      const end = all.findIndex((c) => c.oid === baseOid);
      if (end < 0) throw new Error('rebase base commit not found');
      return all.slice(0, end).filter((c) => c.parents.length <= 1);
    }
    return invoke('rebase_commits', { path, baseOid });
  },
  async rebaseInteractive(path: string, baseOid: string, todo: RebaseTodoEntry[]): Promise<string> {
    if (!isTauri()) {
      await delay(200);
      return demo.demoRebaseInteractive(path, baseOid, todo);
    }
    return invoke('rebase_interactive', { path, baseOid, todo });
  },
  async cherryPick(path: string, oid: string, recordOrigin: boolean): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: 'Cherry-picked (demo)' };
    return invoke('cherry_pick', { path, oid, recordOrigin });
  },
  async cherryPickMany(path: string, oids: string[], recordOrigin: boolean): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: `Cherry-picked ${oids.length} commits (demo)` };
    return invoke('cherry_pick_many', { path, oids, recordOrigin });
  },
  async operationContinue(path: string): Promise<OpOutcome> {
    if (!isTauri()) return demo.demoOperationContinue();
    return invoke('operation_continue', { path });
  },
  async operationAbort(path: string): Promise<void> {
    if (!isTauri()) {
      demo.demoClearOperation();
      return;
    }
    return invoke('operation_abort', { path });
  },
  async reset(path: string, oid: string, mode: 'soft' | 'mixed' | 'hard'): Promise<void> {
    if (!isTauri()) return;
    return invoke('reset_to', { path, oid, mode });
  },

  async remotes(path: string): Promise<RemoteInfo[]> {
    if (!isTauri()) return demo.demoRemoteList(path);
    return invoke('remote_list', { path });
  },
  async remoteEdit(path: string, name: string, newName: string, url: string): Promise<void> {
    if (!isTauri()) {
      demo.demoRemoteEdit(name, newName, url);
      return;
    }
    return invoke('remote_edit', { path, name, newName, url });
  },
  async remoteRemove(path: string, name: string): Promise<void> {
    if (!isTauri()) {
      demo.demoRemoteRemove(name);
      return;
    }
    return invoke('remote_remove', { path, name });
  },
  async fetch(path: string, remote: string, tags: boolean, prune: boolean): Promise<OpOutcome> {
    let result: OpOutcome;
    if (!isTauri()) {
      await delay(demo.demoFetchDelay(path));
      result = { status: 'ok', message: `Fetched ${remote} (demo)` };
    } else {
      result = await invoke<OpOutcome>('remote_fetch', { path, remote, tags, prune });
    }
    noteFetched(path);
    return result;
  },
  async pullPreview(path: string, remote: string): Promise<PullPreview | null> {
    if (!isTauri()) return demo.demoPullPreview(demoPullScenario(), path, remote);
    return invoke('pull_preview', { path, remote });
  },
  async pull(
    path: string,
    remote: string,
    rebase = false,
    explicitRemote = false,
  ): Promise<OpOutcome> {
    let result: OpOutcome;
    if (!isTauri()) {
      await delay(400);
      result = demo.demoPull(path, remote, { rebase, explicitRemote });
    } else {
      result = await invoke<OpOutcome>('remote_pull', { path, remote, rebase, explicitRemote });
    }
    noteFetched(path);
    return result;
  },
  async push(
    path: string,
    remote: string,
    force: boolean,
    withTags: boolean,
    setUpstream: boolean,
    branch?: string,
    source?: string,
  ): Promise<OpOutcome> {
    const attemptId = ++pushAttemptCounter;
    const meta = {
      path: path.split('/').pop(),
      remote,
      branch: branch ?? 'HEAD',
      force,
      withTags,
      setUpstream,
    };

    await logger.push(attemptId, source ?? 'unknown', meta);

    if (!isTauri()) {
      await delay(demo.demoPushDelay(path));
      let result: OpOutcome;
      try {
        // The mock repo reconciles ahead/behind; diverged non-force throws (reject).
        result = demo.demoPush(path, remote, { branch, force, setUpstream, withTags });
      } catch (error) {
        await logger.push(attemptId, source ?? 'unknown', {
          ...meta,
          status: 'rejected',
          result: 'rejected-demo',
        });
        throw error;
      }
      await logger.push(attemptId, source ?? 'unknown', {
        ...meta,
        status: result.status,
        result: 'completed-demo',
      });
      return result;
    }

    try {
      const result = await invoke<OpOutcome>('remote_push', {
        path,
        remote,
        branch: branch ?? null,
        force,
        withTags,
        setUpstream,
      });
      await logger.push(attemptId, source ?? 'unknown', {
        ...meta,
        status: result.status,
        result: 'completed',
      });
      return result;
    } catch (error) {
      await logger.push(attemptId, source ?? 'unknown', {
        ...meta,
        error: stringifyLogValue(error),
        result: 'failed',
      });
      throw error;
    }
  },
  async pullBranch(path: string, branch: string): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: `Pulled ${branch} (demo)` };
    return invoke('remote_pull_branch', { path, branch });
  },
  async pushTag(path: string, remote: string, tag: string): Promise<OpOutcome> {
    if (!isTauri()) return { status: 'ok', message: `Pushed tag ${tag} (demo)` };
    return invoke('remote_push_tag', { path, remote, tag });
  },

  async stashes(path: string): Promise<StashInfo[]> {
    if (!isTauri()) return demo.demoStashesAt(path);
    return invoke('stash_list', { path });
  },
  async stashCreate(
    path: string,
    message: string | null,
    includeUntracked: boolean,
    paths: string[] = [],
  ): Promise<string> {
    if (!isTauri()) return demo.demoStashCreate(message);
    return invoke('stash_create', { path, message, includeUntracked, paths });
  },
  async stashApply(path: string, index: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('stash_apply', { path, index });
  },
  async stashPop(path: string, index: number): Promise<void> {
    if (!isTauri()) {
      demo.demoStashDrop(index);
      return;
    }
    return invoke('stash_pop', { path, index });
  },
  async stashPopOid(path: string, oid: string): Promise<void> {
    if (!isTauri()) {
      const stash = demo.demoStashes.find((s) => s.oid === oid);
      if (stash) demo.demoStashDrop(stash.index);
      return;
    }
    return invoke('stash_pop_oid', { path, oid });
  },
  async stashDrop(path: string, index: number): Promise<void> {
    if (!isTauri()) {
      demo.demoStashDrop(index);
      return;
    }
    return invoke('stash_drop', { path, index });
  },
  async stashFiles(path: string, index: number): Promise<CommitFileInfo[]> {
    if (!isTauri()) return demo.demoStashFiles(index);
    return invoke('stash_files', { path, index });
  },
  async stashRestoreFiles(path: string, index: number, paths: string[]): Promise<string[]> {
    if (!isTauri()) return paths;
    return invoke('stash_restore_files', { path, index, paths });
  },

  async tags(path: string): Promise<TagInfo[]> {
    if (!isTauri()) return demo.demoTagsAt(path);
    return invoke('tag_list', { path });
  },
  async tagCreate(
    path: string,
    name: string,
    target: string | null,
    message: string | null,
  ): Promise<void> {
    if (!isTauri()) {
      demo.demoTagCreate(name, target, message);
      return;
    }
    return invoke('tag_create', { path, name, target, message });
  },
  async tagDelete(path: string, name: string): Promise<void> {
    if (!isTauri()) {
      demo.demoTagDelete(name);
      return;
    }
    return invoke('tag_delete', { path, name });
  },
  async deleteTagLocalAndRemote(path: string, name: string, remote: string): Promise<OpOutcome> {
    if (!isTauri()) {
      demo.demoTagDelete(name);
      return { status: 'ok', message: `Deleted ${name} and ${remote}/${name} (demo)` };
    }
    return invoke('tag_delete_local_and_remote', { path, name, remote });
  },

  async submodules(path: string): Promise<SubmoduleInfo[]> {
    if (!isTauri())
      return [
        {
          name: 'vendor/libfoo',
          path: 'vendor/libfoo',
          url: 'https://github.com/demo/libfoo',
          headOid: 'abc123',
        },
      ];
    return invoke('submodule_list', { path });
  },
  async submoduleUpdate(path: string, name: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('submodule_update', { path, name });
  },

  async worktrees(path: string): Promise<WorktreeInfo[]> {
    if (!isTauri()) return demo.demoWorktrees;
    return invoke('worktree_list', { path });
  },
  async worktreeAdd(path: string, request: WorktreeAddRequest): Promise<string> {
    if (!isTauri()) {
      await delay(300);
      return demo.demoWorktreeAdd(request.directory, request.branch);
    }
    return invoke('worktree_add', { path, request });
  },
  async worktreeRemove(path: string, name: string, force: boolean): Promise<void> {
    if (!isTauri()) {
      demo.demoWorktreeRemove(name);
      return;
    }
    return invoke('worktree_remove', { path, name, force });
  },
  async worktreePrune(path: string): Promise<string[]> {
    if (!isTauri()) return demo.demoWorktreePrune();
    return invoke('worktree_prune', { path });
  },

  async diffFile(
    path: string,
    file: string,
    staged: boolean,
    contextLines?: number,
    ignoreWhitespace?: boolean,
  ): Promise<FileDiff> {
    if (!isTauri()) {
      const diff = demo.demoFileDiffFor(file, staged, undefined, demo.demoWorld(path));
      return ignoreWhitespace ? ignoreWhitespaceDiff(diff, ignoreWhitespace) : diff;
    }
    const diff = await invoke<FileDiff>('diff_file', {
      path,
      file,
      staged,
      contextLines: contextLines ?? null,
      ignoreWhitespace: ignoreWhitespace === true,
    });
    return diff;
  },
  async diffCommit(
    path: string,
    oid: string,
    contextLines?: number,
    ignoreWhitespace?: boolean,
  ): Promise<FileDiff[]> {
    if (!isTauri()) {
      const seeded = demo.demoCommitDiff(oid);
      const diffs = demo
        .demoCommitFiles(oid, path)
        .map(
          (file) =>
            seeded.find((diff) => diff.path === file.path) ??
            demo.demoFileDiffFor(file.path, false, oid),
        );
      return ignoreWhitespace
        ? diffs.map((diff) => ignoreWhitespaceDiff(diff, ignoreWhitespace))
        : diffs;
    }
    const diff = await invoke<FileDiff[]>('diff_commit', {
      path,
      oid,
      contextLines: contextLines ?? null,
      ignoreWhitespace: ignoreWhitespace === true,
    });
    return diff;
  },
  async commitFiles(path: string, oid: string): Promise<CommitFileInfo[]> {
    if (!isTauri()) return demo.demoCommitFiles(oid, path);
    return commitFilesCache.read(path, oid, () => invoke('diff_commit_files', { path, oid }));
  },
  peekCommitFiles(path: string, oid: string): CommitFileInfo[] | undefined {
    if (!isTauri()) return demo.demoCommitFiles(oid, path);
    return commitFilesCache.peek(path, oid);
  },
  async commitFileDiff(
    path: string,
    oid: string,
    file: string,
    oldPath?: string | null,
    contextLines?: number,
    ignoreWhitespace?: boolean,
  ): Promise<FileDiff> {
    return commitDiffResources.read(
      commitDiffResourceKey(path, oid, file, oldPath, contextLines, ignoreWhitespace),
      async () => {
        if (!isTauri()) {
          const diff = await (file === demo.DEMO_LARGE_DELETE_PATH
            ? demo.demoYarnDeletionDiff()
            : (demo.demoCommitDiff(oid).find((diff) => diff.path === file) ??
              demo.demoFileDiffFor(file, false, oid)));
          return ignoreWhitespace ? ignoreWhitespaceDiff(diff, ignoreWhitespace) : diff;
        }
        const diff = await invoke<FileDiff>('diff_commit_file', {
          path,
          oid,
          file,
          oldPath: oldPath ?? null,
          contextLines: contextLines ?? null,
          ignoreWhitespace: ignoreWhitespace === true,
        });
        return diff;
      },
    );
  },
  async rangeDiff(
    path: string,
    fromOid: string,
    toOid: string,
    contextLines?: number,
    ignoreWhitespace?: boolean,
  ): Promise<FileDiff[]> {
    if (!isTauri()) {
      const diffs = demo.demoRangeDiff(fromOid, toOid);
      return ignoreWhitespace
        ? diffs.map((diff) => ignoreWhitespaceDiff(diff, ignoreWhitespace))
        : diffs;
    }
    const diff = await invoke<FileDiff[]>('diff_range', {
      path,
      fromOid,
      toOid,
      contextLines: contextLines ?? null,
      ignoreWhitespace: ignoreWhitespace === true,
    });
    return diff;
  },
  async diffMediaBytes(path: string, file: string, staged: boolean): Promise<MediaBytes> {
    if (!isTauri()) {
      await delay(50);
      return demo.demoMediaBytes(file);
    }
    return invoke('diff_media_bytes', { path, file, staged });
  },
  async diffFileText(
    path: string,
    file: string,
    rev?: string | null,
    staged?: boolean,
  ): Promise<string | null> {
    const load = async (): Promise<string | null> => {
      if (!isTauri()) {
        await delay(50);
        return demo.demoFileText(file, staged ?? false, demo.demoWorld(path), false, rev);
      }
      return invoke('diff_file_text', { path, file, rev: rev ?? null, staged: staged ?? false });
    };
    return rev && /^[a-f0-9]{40}$/i.test(rev)
      ? commitTextResources.read(JSON.stringify([path, rev, file]), load)
      : load();
  },
  async stagedPatch(path: string): Promise<string> {
    if (!isTauri()) return '--- demo staged patch ---';
    return invoke('staged_patch', { path });
  },

  async fileState(
    path: string,
    file: string,
    rev?: string | null,
    staged?: boolean,
  ): Promise<PreviewFileState> {
    if (!isTauri()) return demo.demoFileState(file, staged ?? false, demo.demoWorld(path), rev);
    return invoke('file_state', { path, file, rev: rev ?? null, staged: staged ?? false });
  },

  async fileStamp(path: string, file: string): Promise<string | null> {
    if (!isTauri()) return null;
    return invoke('file_stamp', { path, file });
  },

  async fileBlame(path: string, file: string, rev?: string | null): Promise<FileBlame> {
    if (!isTauri()) {
      await delay(150);
      return demo.demoFileBlame(file, rev ?? null);
    }
    return invoke('file_blame', { path, file, rev });
  },

  async conflicts(path: string): Promise<string[]> {
    if (!isTauri()) return demo.demoConflicts(path);
    return invoke('conflict_list', { path });
  },
  async conflictRead(path: string, file: string): Promise<ConflictFile> {
    if (!isTauri()) {
      const content = demo.demoConflictFile(file);
      return { path: file, content, hasMarkers: /^<{7}(?: |\r?$)/m.test(content) };
    }
    return invoke('conflict_read', { path, file });
  },
  async conflictResolve(
    path: string,
    file: string,
    content: string,
    expectedContent: string,
  ): Promise<void> {
    if (!isTauri()) {
      demo.demoResolveConflictChecked(file, content, expectedContent);
      return;
    }
    return invoke('conflict_resolve', { path, file, content, expectedContent });
  },

  async termCreate(cwd: string, cols: number, rows: number, dark: boolean): Promise<number> {
    if (!isTauri()) return -1;
    return invoke('term_create', { cwd, cols, rows, dark });
  },
  async termWrite(id: number, data: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('term_write', { id, data });
  },
  async termResize(id: number, cols: number, rows: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('term_resize', { id, cols, rows });
  },
  async termKill(id: number): Promise<void> {
    if (!isTauri()) return;
    return invoke('term_kill', { id });
  },

  async watchRepo(path: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('watch_repo', { path });
  },
  async watchStop(): Promise<void> {
    if (!isTauri()) return;
    return invoke('watch_stop');
  },

  async credentialStore(host: string, username: string, password: string): Promise<void> {
    if (!isTauri()) return;
    return invoke('credential_store', { host, username, password });
  },
  async setCredentialPrefs(
    sshKeyPath: string | null,
    useAgent: boolean,
    useCredentialHelper: boolean,
  ): Promise<void> {
    if (!isTauri()) return;
    return invoke('credential_prefs_set', { sshKeyPath, useAgent, useCredentialHelper });
  },
  async sshPublicKey(path: string): Promise<string> {
    if (!isTauri()) return 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5DEMO demo@bayon';
    return invoke('ssh_public_key', { path });
  },
  async sshKeyGenerate(path: string, comment: string): Promise<GeneratedKey> {
    if (!isTauri()) {
      return { path, publicKey: 'ssh-rsa AAAAB3NzaC1yc2EDEMO demo@bayon' };
    }
    return invoke('ssh_key_generate', { path, comment });
  },
  async accountList(): Promise<HostingAccount[]> {
    if (!isTauri()) return demo.demoHostingAccounts;
    return invoke('account_list');
  },
  async accountRepositoryRequest(
    account: SavedAccountRef,
    url: string,
  ): Promise<AccountRepositoryResponse> {
    if (!isTauri()) {
      await delay(200);
      return demo.demoAccountRepositoryResponse(url);
    }
    return invoke('account_repository_request', { account, url });
  },
  async accountAdd(
    host: string,
    username: string,
    provider: string,
    token: string,
    verified: boolean,
    email?: string | null,
  ): Promise<HostingAccount[]> {
    if (!isTauri()) return [{ host, username, provider, verified, email, isDefault: true }];
    return invoke('account_add', {
      host,
      username,
      provider,
      token,
      verified,
      email: email ?? null,
    });
  },
  async accountRemove(host: string, username: string): Promise<HostingAccount[]> {
    if (!isTauri()) return [];
    return invoke('account_remove', { host, username });
  },
  async accountSetDefault(host: string, username: string): Promise<HostingAccount[]> {
    if (!isTauri()) return [];
    return invoke('account_set_default', { host, username });
  },
  async accountCheck(host: string, username: string): Promise<AccountCheckResult> {
    if (!isTauri()) {
      return {
        status: 'ok',
        expiresAt: null,
        accounts: [{ host, username, provider: 'github', verified: true, isDefault: true }],
      };
    }
    return invoke('account_check', { host, username });
  },

  async aiKeyGet(provider: string): Promise<string | null> {
    if (!isTauri()) return demoAiKeys()[provider] ?? null;
    return invoke('ai_key_get', { provider });
  },
  async aiKeySet(provider: string, key: string): Promise<void> {
    if (!isTauri()) {
      const keys = demoAiKeys();
      if (key.trim()) keys[provider] = key.trim();
      else delete keys[provider];
      demoAiKeysSave(keys);
      return;
    }
    return invoke('ai_key_set', { provider, key });
  },
  async aiKeyDelete(provider: string): Promise<void> {
    if (!isTauri()) {
      const keys = demoAiKeys();
      delete keys[provider];
      demoAiKeysSave(keys);
      return;
    }
    return invoke('ai_key_delete', { provider });
  },

  async aiCliDetect(): Promise<CliAgentInfo[]> {
    if (!isTauri()) {
      await delay(300);
      return demo.demoCliAgents;
    }
    return invoke('ai_cli_detect');
  },
  async aiCliRun(request: CliRunRequest): Promise<CliRunResult> {
    if (!isTauri()) {
      await delay(600);
      return demo.demoCliRun(request.stdin, request.args);
    }
    return invoke('ai_cli_run', { request });
  },

  async forgeRequest(
    repoPath: string | null,
    host: string,
    request: HttpRequest,
  ): Promise<HttpResponse> {
    if (!isTauri()) {
      await delay(200);
      return demo.demoForgeResponse(request);
    }
    return invoke('forge_request', { repoPath, host, request });
  },
  async prCheckout(
    path: string,
    remote: string,
    sourceRef: string,
    branch: string,
    track: boolean,
  ): Promise<void> {
    if (!isTauri()) {
      await delay(300);
      demo.demoPrCheckout(path, branch, `${remote}/${sourceRef}`);
      return;
    }
    return invoke('pr_checkout', { path, remote, sourceRef, branch, track });
  },

  async httpRequest(request: HttpRequest): Promise<HttpResponse> {
    if (!isTauri()) {
      const res = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
      });
      return { status: res.status, body: await res.text() };
    }
    return invoke('http_request', { request });
  },
  async browserViewOpen(
    url: string,
    bounds: { x: number; y: number; width: number; height: number },
  ): Promise<void> {
    if (!isTauri()) return;
    return invoke('browser_view_open', { url, ...bounds });
  },
  async htmlPreviewSetTarget(path: string, file: string, rev?: string | null): Promise<void> {
    if (!isTauri()) return;
    return invoke('html_preview_set_target', { path, file, rev: rev ?? null });
  },
  async htmlPreviewClearTarget(): Promise<void> {
    if (!isTauri()) return;
    return invoke('html_preview_clear_target');
  },

  async cliPendingOpen(): Promise<CliRequest | null> {
    if (!isTauri()) return null;
    return invoke('cli_pending_open');
  },
  async cliStatus(): Promise<CliToolStatus | null> {
    if (!isTauri()) return demoCli;
    return invoke('cli_status');
  },
  async gitInstall(): Promise<GitInstall> {
    if (!isTauri())
      return demo.demoGitInstall(new URLSearchParams(window.location.search).get('demoGit'));
    return invoke('git_install');
  },
  async cliInstall(): Promise<CliToolStatus> {
    if (!isTauri()) {
      demoCli = { path: '/usr/local/bin/bayon' };
      return demoCli;
    }
    return invoke('cli_install');
  },
  async cliUninstall(): Promise<void> {
    if (!isTauri()) {
      demoCli = null;
      return;
    }
    return invoke('cli_uninstall');
  },

  async logSetEnabled(enabled: boolean): Promise<void> {
    setFileLoggingEnabled(enabled);
    if (!isTauri()) return;
    // Bypass invoke() so turning logging off is not itself written as a cmd line.
    await tauriInvoke('log_set_enabled', { enabled });
  },
  /** OS system sound by FreeDesktop-style name. Demo / unknown names no-op. */
  async playSystemSound(name: string): Promise<void> {
    if (!isTauri()) return;
    await invoke('play_system_sound', { name });
  },
};

export async function openExternal(url: string): Promise<void> {
  if (!isTauri()) {
    window.open(url, '_blank');
    return;
  }
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  await openUrl(url);
}

export async function appVersion(): Promise<string> {
  if (!isTauri()) return 'dev';
  const { getVersion } = await import('@tauri-apps/api/app');
  return getVersion();
}

export async function pickDirectory(title: string): Promise<string | null> {
  if (!isTauri()) {
    return window.prompt(`${title} — enter a path (demo mode)`) || null;
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const result = await open({ directory: true, multiple: false, title });
  return typeof result === 'string' ? result : null;
}

export async function pickFile(title: string, defaultPath?: string): Promise<string | null> {
  if (!isTauri()) {
    return window.prompt(`${title} — enter a path (demo mode)`) || null;
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const result = await open({ directory: false, multiple: false, title, defaultPath });
  return typeof result === 'string' ? result : null;
}
