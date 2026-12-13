use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::core::types::*;
use crate::core::{
    blame, branch, commit, commit_selection, conflict, diff, highlight, history, misc,
    pull_preview, remote, repo, stage, worktree,
};
use crate::error::{AppError, AppResult};
use crate::terminal::TerminalState;

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| crate::error::AppError::other(e.to_string()))?
}

async fn diff_blocking<T: Send + 'static>(
    operation: &'static str,
    mut meta: serde_json::Value,
    f: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    let queued = std::time::Instant::now();
    blocking(move || {
        let started = std::time::Instant::now();
        let result = f();
        meta["queue_ms"] = serde_json::json!(started.duration_since(queued).as_millis());
        meta["engine_ms"] = serde_json::json!(started.elapsed().as_millis());
        meta["status"] = serde_json::json!(if result.is_ok() { "ok" } else { "error" });
        crate::logger::perf(operation, meta);
        result
    })
    .await
}

#[tauri::command]
pub async fn syntax_languages() -> AppResult<Vec<highlight::SyntaxLanguage>> {
    blocking(|| Ok(highlight::syntax_languages())).await
}

#[tauri::command]
pub async fn highlight_lines(
    app: AppHandle,
    token: u64,
    generation: u64,
    lines: Vec<highlight::HighlightIn>,
) -> AppResult<highlight::HighlightOut> {
    let meta =
        serde_json::json!({ "jobId": token, "generation": generation, "lines": lines.len() });
    diff_blocking("diff.highlight", meta, move || {
        Ok(highlight::highlight_lines(
            token,
            generation,
            lines,
            move |from, chunk| {
                let _ = app.emit(
                    "highlight-chunk",
                    highlight::HighlightChunk {
                        token,
                        generation,
                        from,
                        lines: chunk.to_vec(),
                    },
                );
            },
        ))
    })
    .await
}

#[tauri::command]
pub async fn repo_open(app: AppHandle, path: String) -> AppResult<RepositoryInfo> {
    let info = blocking(move || {
        let root = repo::discover(&path)?;
        repo::info(&root)
    })
    .await?;
    crate::state::recent_add(&app, &info.path)?;
    Ok(info)
}

#[tauri::command]
pub async fn repo_info(path: String) -> AppResult<RepositoryInfo> {
    blocking(move || repo::info(&path)).await
}

#[tauri::command]
pub async fn repo_ref_fingerprint(path: String) -> AppResult<String> {
    blocking(move || repo::ref_fingerprint(&path)).await
}

#[tauri::command]
pub async fn repo_init(app: AppHandle, path: String) -> AppResult<RepositoryInfo> {
    let info = blocking(move || repo::init(&path)).await?;
    crate::state::recent_add(&app, &info.path)?;
    Ok(info)
}

#[tauri::command]
pub async fn repo_status(path: String) -> AppResult<StatusSummary> {
    blocking(move || repo::status(&path)).await
}

#[tauri::command]
pub async fn state_cleanup(path: String) -> AppResult<()> {
    blocking(move || repo::cleanup_state(&path)).await
}

static CANCELLED_CLONES: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

fn cancelled_clones() -> &'static Mutex<HashSet<String>> {
    CANCELLED_CLONES.get_or_init(|| Mutex::new(HashSet::new()))
}

fn clone_is_cancelled(operation_id: &str) -> bool {
    cancelled_clones()
        .lock()
        .map(|ids| ids.contains(operation_id))
        .unwrap_or(true)
}

fn clone_take_cancelled(operation_id: &str) -> bool {
    cancelled_clones()
        .lock()
        .map(|mut ids| ids.remove(operation_id))
        .unwrap_or(true)
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CloneProgress {
    operation_id: String,
    progress: u32,
}

#[tauri::command]
#[allow(non_snake_case)]
pub async fn repo_clone(
    app: AppHandle,
    url: String,
    into: String,
    branch: Option<String>,
    operationId: String,
    account: Option<crate::core::accounts::AccountRef>,
) -> AppResult<String> {
    let emitter = app.clone();
    let task_id = operationId.clone();
    let result = blocking(move || {
        remote::clone_with_account(
            &url,
            &into,
            branch.as_deref(),
            account.as_ref(),
            move |pct, changed| {
                if clone_is_cancelled(&task_id) {
                    return false;
                }
                if changed {
                    let _ = emitter.emit(
                        "clone-progress",
                        CloneProgress {
                            operation_id: task_id.clone(),
                            progress: pct,
                        },
                    );
                }
                true
            },
        )
    })
    .await;
    if clone_take_cancelled(&operationId) {
        if let Ok(root) = result {
            let _ = std::fs::remove_dir_all(root);
        }
        return Err(AppError::other("clone cancelled"));
    }
    let root = result?;
    crate::state::recent_add(&app, &root)?;
    Ok(root)
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn repo_clone_cancel(operationId: String) {
    if let Ok(mut ids) = cancelled_clones().lock() {
        ids.insert(operationId);
    }
}

#[tauri::command]
pub fn recent_repositories(app: AppHandle) -> AppResult<Vec<RecentRepository>> {
    crate::state::recent_list(&app)
}

#[tauri::command]
pub fn recent_remove(app: AppHandle, path: String) -> AppResult<Vec<RecentRepository>> {
    crate::state::recent_remove(&app, &path)
}

#[tauri::command]
pub async fn config_get(
    path: Option<String>,
    key: String,
    local: Option<bool>,
) -> AppResult<Option<String>> {
    blocking(move || {
        if let (Some(true), Some(path)) = (local, path.as_deref()) {
            return repo::get_local_config(path, &key);
        }
        repo::get_config(path.as_deref(), &key)
    })
    .await
}

#[tauri::command]
pub async fn config_set(
    path: Option<String>,
    key: String,
    value: String,
    global: bool,
) -> AppResult<()> {
    blocking(move || repo::set_config(path.as_deref(), &key, &value, global)).await
}

#[tauri::command]
pub async fn stage_file(path: String, file: String) -> AppResult<()> {
    blocking(move || stage::stage_file(&path, &file)).await
}

#[tauri::command]
pub async fn unstage_file(path: String, file: String) -> AppResult<()> {
    blocking(move || stage::unstage_file(&path, &file)).await
}

#[tauri::command]
pub async fn stage_all(path: String) -> AppResult<()> {
    blocking(move || stage::stage_all(&path)).await
}

#[tauri::command]
pub async fn unstage_all(path: String) -> AppResult<()> {
    blocking(move || stage::unstage_all(&path)).await
}

#[tauri::command]
pub async fn discard_file(path: String, file: String) -> AppResult<bool> {
    blocking(move || stage::discard_file(&path, &file)).await
}

#[tauri::command]
pub async fn discard_all(path: String) -> AppResult<Vec<String>> {
    blocking(move || stage::discard_all(&path)).await
}

#[tauri::command]
pub async fn discard_staged_file(path: String, file: String) -> AppResult<bool> {
    blocking(move || stage::discard_staged_file(&path, &file)).await
}

#[tauri::command]
pub async fn discard_staged_all(path: String) -> AppResult<Vec<String>> {
    blocking(move || stage::discard_staged_all(&path)).await
}

#[tauri::command]
pub async fn discard_files(
    path: String,
    files: Vec<stage::DiscardFileRequest>,
) -> AppResult<Vec<String>> {
    blocking(move || stage::discard_files(&path, &files)).await
}

#[tauri::command]
pub async fn stage_hunk(path: String, file: String, hunkIndex: usize) -> AppResult<()> {
    blocking(move || stage::stage_hunk(&path, &file, hunkIndex)).await
}

#[tauri::command]
pub async fn stage_line(path: String, file: String, kind: String, lineNo: u32) -> AppResult<()> {
    blocking(move || stage::stage_line(&path, &file, &kind, lineNo)).await
}

#[tauri::command]
pub async fn unstage_line(path: String, file: String, kind: String, lineNo: u32) -> AppResult<()> {
    blocking(move || stage::unstage_line(&path, &file, &kind, lineNo)).await
}

#[tauri::command]
pub async fn discard_line(path: String, file: String, kind: String, lineNo: u32) -> AppResult<()> {
    blocking(move || stage::discard_line(&path, &file, &kind, lineNo)).await
}

const MAX_EDITABLE_BYTES: u64 = 5 * 1024 * 1024;

#[tauri::command]
pub async fn read_file(path: String, file: String) -> AppResult<String> {
    blocking(move || {
        let full = std::path::Path::new(&path).join(&file);
        let meta = std::fs::metadata(&full)?;
        if meta.len() > MAX_EDITABLE_BYTES {
            return Err(crate::error::AppError::other(
                "file is larger than 5 MB — open it in an external editor",
            ));
        }
        let bytes = std::fs::read(&full)?;
        String::from_utf8(bytes)
            .map_err(|_| crate::error::AppError::other("file is not valid UTF-8 text"))
    })
    .await
}

#[tauri::command]
pub async fn write_file(path: String, file: String, content: String) -> AppResult<()> {
    blocking(move || {
        let full = std::path::Path::new(&path).join(&file);
        std::fs::write(full, content)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn open_path(path: String) -> AppResult<()> {
    blocking(move || {
        let status = {
            #[cfg(target_os = "macos")]
            {
                crate::proc::hidden("open").arg(&path).status()
            }
            #[cfg(target_os = "windows")]
            {
                crate::proc::hidden("cmd")
                    .args(["/C", "start", "", &path])
                    .status()
            }
            #[cfg(all(unix, not(target_os = "macos")))]
            {
                crate::proc::hidden("xdg-open").arg(&path).status()
            }
        }?;
        if !status.success() {
            return Err(crate::error::AppError::other("could not open path"));
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn open_in_editor(path: String, editor: String) -> AppResult<()> {
    blocking(move || {
        crate::editors::open(&editor, &path)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn editors_detect() -> AppResult<Vec<crate::editors::EditorInfo>> {
    blocking(|| Ok(crate::editors::detect())).await
}

#[tauri::command]
pub async fn open_in_terminal(path: String, terminal: String) -> AppResult<()> {
    blocking(move || {
        crate::terminals::open(&terminal, &path)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn terminals_detect() -> AppResult<Vec<crate::terminals::TerminalInfo>> {
    blocking(|| Ok(crate::terminals::detect())).await
}

#[tauri::command]
pub async fn paths_exist(paths: Vec<String>) -> AppResult<Vec<bool>> {
    blocking(move || {
        Ok(paths
            .iter()
            .map(|p| std::path::Path::new(p).is_dir())
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn reveal_path(path: String) -> AppResult<()> {
    blocking(move || {
        let status = {
            #[cfg(target_os = "macos")]
            {
                crate::proc::hidden("open").args(["-R", &path]).status()
            }
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                let native = path.replace('/', "\\");
                crate::proc::hidden("explorer")
                    .raw_arg(format!("/select,\"{native}\""))
                    .status()
            }
            #[cfg(all(unix, not(target_os = "macos")))]
            {
                let parent = std::path::Path::new(&path)
                    .parent()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_else(|| path.clone());
                crate::proc::hidden("xdg-open").arg(parent).status()
            }
        }?;
        let _ = status;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn delete_file(path: String, file: String) -> AppResult<()> {
    blocking(move || {
        let full = std::path::Path::new(&path).join(&file);
        if full.is_file() {
            std::fs::remove_file(full)?;
        } else if full.is_dir() {
            std::fs::remove_dir_all(full)?;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn unstage_hunk(path: String, file: String, hunkIndex: usize) -> AppResult<()> {
    blocking(move || stage::unstage_hunk(&path, &file, hunkIndex)).await
}

#[tauri::command]
pub async fn commit_create(
    path: String,
    message: String,
    noVerify: Option<bool>,
) -> AppResult<String> {
    blocking(move || commit::commit(&path, &message, noVerify.unwrap_or(false))).await
}

#[tauri::command]
pub async fn commit_selection_diff(
    path: String,
    file: String,
    ignoreWhitespace: bool,
) -> AppResult<FileDiff> {
    blocking(move || commit_selection::file_diff(&path, &file, ignoreWhitespace)).await
}

#[tauri::command]
pub async fn commit_selection_discard_line(
    path: String,
    file: String,
    kind: String,
    lineNo: u32,
    expectedKey: String,
) -> AppResult<()> {
    blocking(move || commit_selection::discard_line(&path, &file, &kind, lineNo, &expectedKey))
        .await
}

#[tauri::command]
pub async fn commit_selection_patch(
    path: String,
    files: Vec<commit_selection::SelectionFile>,
) -> AppResult<String> {
    blocking(move || commit_selection::patch(&path, &files)).await
}

#[tauri::command]
pub async fn commit_selected(
    path: String,
    message: Option<String>,
    amend: bool,
    files: Vec<commit_selection::SelectionFile>,
    allowEmpty: bool,
) -> AppResult<String> {
    blocking(move || commit_selection::commit(&path, message.as_deref(), amend, &files, allowEmpty))
        .await
}

#[tauri::command]
pub async fn commit_amend(
    path: String,
    message: Option<String>,
    noVerify: Option<bool>,
) -> AppResult<String> {
    blocking(move || commit::amend(&path, message.as_deref(), noVerify.unwrap_or(false))).await
}

#[tauri::command]
pub async fn commit_reword(path: String, oid: String, message: String) -> AppResult<String> {
    blocking(move || commit::reword(&path, &oid, &message)).await
}

#[tauri::command]
pub async fn commit_unstage_file(path: String, oid: String, file: String) -> AppResult<String> {
    blocking(move || commit::unstage_file(&path, &oid, &file)).await
}

#[tauri::command]
pub async fn merge_message(path: String) -> AppResult<Option<String>> {
    blocking(move || commit::merge_message(&path)).await
}

#[tauri::command]
pub async fn branch_ahead_behind(
    path: String,
    target: String,
    source: String,
) -> AppResult<branch::AheadBehind> {
    blocking(move || branch::ahead_behind(&path, &target, &source)).await
}

#[tauri::command]
pub async fn branch_diverged_is_local_rewrite(path: String, branch: String) -> AppResult<bool> {
    blocking(move || branch::diverged_is_local_rewrite(&path, &branch)).await
}

#[tauri::command]
pub async fn commit_revert(path: String, oid: String) -> AppResult<OpOutcome> {
    blocking(move || commit::revert(&path, &oid)).await
}

#[tauri::command]
pub async fn history_list(path: String, query: HistoryQuery) -> AppResult<HistoryPage> {
    blocking(move || history::list(&path, query)).await
}

#[tauri::command]
pub async fn history_count(path: String, refs: Vec<String>) -> AppResult<usize> {
    blocking(move || history::count(&path, &refs)).await
}

#[tauri::command]
pub async fn history_unpushed(path: String) -> AppResult<Vec<String>> {
    blocking(move || history::unpushed_oids(&path)).await
}

#[tauri::command]
pub async fn commits_contained(path: String, oids: Vec<String>) -> AppResult<Vec<bool>> {
    blocking(move || history::contained_in_head(&path, &oids)).await
}

#[tauri::command]
pub async fn history_search(path: String, query: HistorySearchQuery) -> AppResult<HistorySearch> {
    blocking(move || history::search(&path, query)).await
}

#[tauri::command]
pub async fn history_commit(path: String, oid: String) -> AppResult<CommitInfo> {
    blocking(move || history::single(&path, &oid)).await
}

#[tauri::command]
pub async fn history_position(
    path: String,
    rev: String,
    refs: Vec<String>,
) -> AppResult<Option<HistoryPosition>> {
    blocking(move || history::position(&path, &rev, &refs)).await
}

#[tauri::command]
pub async fn history_file(
    path: String,
    file: String,
    limit: Option<usize>,
    skip: Option<usize>,
) -> AppResult<HistoryPage> {
    blocking(move || history::file_history(&path, &file, limit.unwrap_or(200), skip.unwrap_or(0)))
        .await
}

#[tauri::command]
pub async fn repo_files(path: String) -> AppResult<Vec<String>> {
    blocking(move || repo::list_files(&path)).await
}

#[tauri::command]
pub async fn branch_list(path: String) -> AppResult<Vec<BranchInfo>> {
    blocking(move || branch::list(&path)).await
}

#[tauri::command]
pub async fn branch_recent(path: String, limit: Option<usize>) -> AppResult<Vec<String>> {
    blocking(move || branch::recent(&path, limit.unwrap_or(3))).await
}

#[tauri::command]
pub async fn branch_create(
    path: String,
    name: String,
    fromOid: Option<String>,
    checkout: bool,
) -> AppResult<()> {
    blocking(move || branch::create(&path, &name, fromOid.as_deref(), checkout)).await
}

#[tauri::command]
pub async fn branch_delete(
    path: String,
    name: String,
    remote: bool,
    force: Option<bool>,
) -> AppResult<()> {
    let force = force.unwrap_or(false);
    blocking(move || branch::delete_with_force(&path, &name, remote, force)).await
}

#[tauri::command]
pub async fn branch_delete_local_and_remote(
    path: String,
    name: String,
    remote: String,
    remoteBranch: String,
) -> AppResult<OpOutcome> {
    blocking(move || branch::delete_local_and_remote(&path, &name, &remote, &remoteBranch)).await
}

#[tauri::command]
pub async fn branch_merged_remotes(
    path: String,
    remote: String,
) -> AppResult<branch::MergedRemotes> {
    blocking(move || branch::merged_remote_branches(&path, &remote)).await
}

#[tauri::command]
pub async fn branch_delete_remote_branches(
    path: String,
    remote: String,
    names: Vec<String>,
) -> AppResult<OpOutcome> {
    blocking(move || branch::delete_remote_branches(&path, &remote, &names)).await
}

#[tauri::command]
pub async fn branch_rename(path: String, oldName: String, newName: String) -> AppResult<()> {
    blocking(move || branch::rename(&path, &oldName, &newName)).await
}

#[tauri::command]
pub async fn branch_checkout(path: String, name: String) -> AppResult<()> {
    blocking(move || branch::checkout_branch(&path, &name)).await
}

#[tauri::command]
pub async fn checkout_detached(path: String, rev: String) -> AppResult<()> {
    blocking(move || branch::checkout_detached(&path, &rev)).await
}

#[tauri::command]
pub async fn branch_merge(
    path: String,
    name: String,
    noFf: Option<bool>,
    noVerify: Option<bool>,
) -> AppResult<OpOutcome> {
    blocking(move || {
        branch::merge(
            &path,
            &name,
            noFf.unwrap_or(false),
            noVerify.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn branch_squash_merge(path: String, name: String) -> AppResult<OpOutcome> {
    blocking(move || branch::squash_merge(&path, &name)).await
}

#[tauri::command]
pub async fn merge_abort(path: String) -> AppResult<()> {
    blocking(move || branch::abort_merge(&path)).await
}

#[tauri::command]
pub async fn branch_rebase(path: String, upstream: String) -> AppResult<OpOutcome> {
    blocking(move || branch::rebase(&path, &upstream)).await
}

#[tauri::command]
pub async fn rebase_continue(path: String) -> AppResult<OpOutcome> {
    blocking(move || branch::rebase_continue(&path)).await
}

#[tauri::command]
pub async fn rebase_abort(path: String) -> AppResult<()> {
    blocking(move || branch::rebase_abort(&path)).await
}

#[tauri::command]
pub async fn rebase_commits(path: String, baseOid: String) -> AppResult<Vec<CommitInfo>> {
    blocking(move || branch::rebase_commits(&path, &baseOid)).await
}

#[tauri::command]
pub async fn rebase_base_ok(path: String, baseOid: String) -> AppResult<bool> {
    blocking(move || branch::rebase_base_ok(&path, &baseOid)).await
}

#[tauri::command]
pub async fn rebase_interactive(
    path: String,
    baseOid: String,
    todo: Vec<RebaseTodoEntry>,
) -> AppResult<String> {
    blocking(move || branch::rebase_interactive(&path, &baseOid, &todo)).await
}

#[tauri::command]
pub async fn cherry_pick(path: String, oid: String, recordOrigin: bool) -> AppResult<OpOutcome> {
    blocking(move || branch::cherry_pick(&path, &oid, recordOrigin)).await
}

#[tauri::command]
pub async fn cherry_pick_many(
    path: String,
    oids: Vec<String>,
    recordOrigin: bool,
) -> AppResult<OpOutcome> {
    blocking(move || branch::cherry_pick_many(&path, &oids, recordOrigin)).await
}

#[tauri::command]
pub async fn operation_continue(path: String) -> AppResult<OpOutcome> {
    blocking(move || crate::core::operation::continue_operation(&path)).await
}

#[tauri::command]
pub async fn operation_abort(path: String) -> AppResult<()> {
    blocking(move || crate::core::operation::abort_operation(&path)).await
}

#[tauri::command]
pub async fn reset_to(path: String, oid: String, mode: String) -> AppResult<()> {
    blocking(move || branch::reset(&path, &oid, &mode)).await
}

#[tauri::command]
pub async fn remote_list(path: String) -> AppResult<Vec<RemoteInfo>> {
    blocking(move || remote::list(&path)).await
}

#[tauri::command]
pub async fn remote_edit(
    path: String,
    name: String,
    newName: String,
    url: String,
) -> AppResult<()> {
    blocking(move || remote::edit(&path, &name, &newName, &url)).await
}

#[tauri::command]
pub async fn remote_remove(path: String, name: String) -> AppResult<()> {
    blocking(move || remote::remove(&path, &name)).await
}

#[tauri::command]
pub async fn remote_fetch(
    path: String,
    remote: String,
    tags: bool,
    prune: bool,
) -> AppResult<OpOutcome> {
    blocking(move || remote::fetch(&path, &remote, tags, prune)).await
}

#[tauri::command]
pub async fn remote_pull(
    path: String,
    remote: String,
    rebase: bool,
    explicitRemote: Option<bool>,
) -> AppResult<OpOutcome> {
    blocking(move || {
        remote::pull_with_remote(&path, &remote, rebase, explicitRemote.unwrap_or(false))
    })
    .await
}

#[tauri::command]
pub async fn remote_push(
    path: String,
    remote: String,
    branch: Option<String>,
    force: bool,
    withTags: bool,
    setUpstream: bool,
    noVerify: Option<bool>,
) -> AppResult<OpOutcome> {
    blocking(move || {
        remote::push(
            &path,
            &remote,
            branch.as_deref(),
            force,
            withTags,
            setUpstream,
            noVerify.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn pull_preview(path: String, remote: String) -> AppResult<Option<PullPreview>> {
    blocking(move || pull_preview::pull_preview(&path, &remote)).await
}

#[tauri::command]
pub async fn remote_pull_branch(path: String, branch: String) -> AppResult<OpOutcome> {
    blocking(move || remote::pull_branch(&path, &branch)).await
}

#[tauri::command]
pub async fn remote_push_tag(path: String, remote: String, tag: String) -> AppResult<OpOutcome> {
    blocking(move || remote::push_tag(&path, &remote, &tag)).await
}

#[tauri::command]
pub async fn remote_unpushed_tags(path: String, remote: String) -> AppResult<Vec<String>> {
    blocking(move || remote::unpushed_tags(&path, &remote)).await
}

#[tauri::command]
pub async fn stash_list(path: String) -> AppResult<Vec<StashInfo>> {
    blocking(move || misc::stash_list(&path)).await
}

#[tauri::command]
pub async fn stash_create(
    path: String,
    message: Option<String>,
    includeUntracked: bool,
    paths: Option<Vec<String>>,
) -> AppResult<String> {
    blocking(move || {
        misc::stash_create(
            &path,
            message.as_deref(),
            includeUntracked,
            &paths.unwrap_or_default(),
        )
    })
    .await
}

#[tauri::command]
pub async fn stash_apply(path: String, index: usize) -> AppResult<()> {
    blocking(move || misc::stash_apply(&path, index)).await
}

#[tauri::command]
pub async fn stash_pop(path: String, index: usize) -> AppResult<()> {
    blocking(move || misc::stash_pop(&path, index)).await
}

#[tauri::command]
pub async fn stash_pop_oid(path: String, oid: String) -> AppResult<()> {
    blocking(move || misc::stash_pop_oid(&path, &oid)).await
}

#[tauri::command]
pub async fn stash_drop(path: String, index: usize) -> AppResult<()> {
    blocking(move || misc::stash_drop(&path, index)).await
}

#[tauri::command]
pub async fn stash_files(path: String, index: usize) -> AppResult<Vec<CommitFileInfo>> {
    blocking(move || misc::stash_files(&path, index)).await
}

#[tauri::command]
pub async fn stash_restore_files(
    path: String,
    index: usize,
    paths: Vec<String>,
) -> AppResult<Vec<String>> {
    blocking(move || misc::stash_restore_files(&path, index, &paths)).await
}

#[tauri::command]
pub async fn tag_list(path: String) -> AppResult<Vec<TagInfo>> {
    blocking(move || misc::tag_list(&path)).await
}

#[tauri::command]
pub async fn tag_create(
    path: String,
    name: String,
    target: Option<String>,
    message: Option<String>,
) -> AppResult<()> {
    blocking(move || misc::tag_create(&path, &name, target.as_deref(), message.as_deref())).await
}

#[tauri::command]
pub async fn tag_delete(path: String, name: String) -> AppResult<()> {
    blocking(move || misc::tag_delete(&path, &name)).await
}

#[tauri::command]
pub async fn tag_delete_local_and_remote(
    path: String,
    name: String,
    remote: String,
) -> AppResult<OpOutcome> {
    blocking(move || misc::tag_delete_local_and_remote(&path, &name, &remote)).await
}

#[tauri::command]
pub async fn remote_has_ref(path: String, remote: String, gitRef: String) -> AppResult<bool> {
    blocking(move || remote::remote_has_ref(&path, &remote, &gitRef)).await
}

#[tauri::command]
pub async fn submodule_list(path: String) -> AppResult<Vec<SubmoduleInfo>> {
    blocking(move || misc::submodule_list(&path)).await
}

#[tauri::command]
pub async fn submodule_update(
    path: String,
    name: String,
    recursive: Option<bool>,
) -> AppResult<()> {
    let recursive = recursive.unwrap_or(false);
    blocking(move || misc::submodule_update(&path, &name, recursive)).await
}

#[tauri::command]
pub async fn worktree_list(path: String) -> AppResult<Vec<WorktreeInfo>> {
    blocking(move || worktree::list(&path)).await
}

#[tauri::command]
pub async fn worktree_add(path: String, request: WorktreeAddRequest) -> AppResult<String> {
    blocking(move || worktree::add(&path, &request)).await
}

#[tauri::command]
pub async fn worktree_remove(path: String, name: String, force: bool) -> AppResult<()> {
    blocking(move || worktree::remove(&path, &name, force)).await
}

#[tauri::command]
pub async fn worktree_prune(path: String) -> AppResult<Vec<String>> {
    blocking(move || worktree::prune(&path)).await
}

#[tauri::command]
pub async fn diff_file(
    path: String,
    file: String,
    staged: bool,
    contextLines: Option<u32>,
    ignoreWhitespace: Option<bool>,
) -> AppResult<FileDiff> {
    blocking(move || {
        diff::file_diff_with(
            &path,
            &file,
            staged,
            contextLines.unwrap_or(3),
            ignoreWhitespace.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn diff_media_bytes(
    path: String,
    file: String,
    staged: bool,
) -> AppResult<diff::MediaBytes> {
    blocking(move || diff::media_bytes(&path, &file, staged)).await
}

#[tauri::command]
pub async fn diff_commit(
    path: String,
    oid: String,
    contextLines: Option<u32>,
    ignoreWhitespace: Option<bool>,
) -> AppResult<Vec<FileDiff>> {
    let meta = serde_json::json!({ "path": path, "oid": oid });
    diff_blocking("diff.commit", meta, move || {
        diff::commit_diff_with(
            &path,
            &oid,
            contextLines.unwrap_or(3),
            ignoreWhitespace.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn diff_commit_files(path: String, oid: String) -> AppResult<Vec<CommitFileInfo>> {
    let meta = serde_json::json!({ "path": path, "oid": oid });
    diff_blocking("diff.commit-files", meta, move || {
        diff::commit_files(&path, &oid)
    })
    .await
}

#[tauri::command]
pub async fn diff_commit_file(
    path: String,
    oid: String,
    file: String,
    oldPath: Option<String>,
    contextLines: Option<u32>,
    ignoreWhitespace: Option<bool>,
) -> AppResult<FileDiff> {
    let meta = serde_json::json!({ "path": path, "oid": oid, "file": file, "ignoreWhitespace": ignoreWhitespace });
    diff_blocking("diff.commit-file", meta, move || {
        diff::commit_file_diff_with(
            &path,
            &oid,
            &file,
            oldPath.as_deref(),
            contextLines.unwrap_or(3),
            ignoreWhitespace.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn diff_range(
    path: String,
    fromOid: String,
    toOid: String,
    contextLines: Option<u32>,
    ignoreWhitespace: Option<bool>,
) -> AppResult<Vec<FileDiff>> {
    blocking(move || {
        diff::range_diff_with(
            &path,
            &fromOid,
            &toOid,
            contextLines.unwrap_or(3),
            ignoreWhitespace.unwrap_or(false),
        )
    })
    .await
}

#[tauri::command]
pub async fn staged_patch(path: String) -> AppResult<String> {
    blocking(move || diff::staged_patch_text(&path)).await
}

#[tauri::command]
pub async fn diff_file_text(
    path: String,
    file: String,
    rev: Option<String>,
    staged: bool,
) -> AppResult<Option<String>> {
    let meta = serde_json::json!({ "path": path, "rev": rev, "file": file, "staged": staged });
    diff_blocking("diff.file-text", meta, move || {
        diff::file_text(&path, &file, rev.as_deref(), staged)
    })
    .await
}

#[tauri::command]
pub async fn file_state(
    path: String,
    file: String,
    rev: Option<String>,
    staged: bool,
) -> AppResult<String> {
    let meta = serde_json::json!({ "path": path, "rev": rev, "file": file, "staged": staged });
    diff_blocking("diff.file-state", meta, move || {
        diff::file_state(&path, &file, rev.as_deref(), staged).map(str::to_string)
    })
    .await
}

#[tauri::command]
pub async fn file_stamp(path: String, file: String) -> AppResult<Option<String>> {
    let meta = serde_json::json!({ "path": path, "file": file });
    diff_blocking("diff.file-stamp", meta, move || {
        diff::file_stamp(&path, &file)
    })
    .await
}

#[tauri::command]
pub async fn file_blame(
    path: String,
    file: String,
    rev: Option<String>,
) -> AppResult<blame::FileBlame> {
    blocking(move || blame::blame_file(&path, &file, rev.as_deref())).await
}

#[tauri::command]
pub async fn conflict_list(path: String) -> AppResult<Vec<String>> {
    blocking(move || conflict::list(&path)).await
}

#[tauri::command]
pub async fn conflict_read(path: String, file: String) -> AppResult<ConflictFile> {
    blocking(move || conflict::read(&path, &file)).await
}

#[tauri::command]
pub async fn conflict_resolve(
    path: String,
    file: String,
    content: String,
    expected_content: String,
) -> AppResult<()> {
    blocking(move || conflict::resolve_checked(&path, &file, &content, &expected_content)).await
}

#[tauri::command]
pub async fn term_create(
    app: AppHandle,
    state: State<'_, TerminalState>,
    cwd: String,
    cols: u16,
    rows: u16,
    dark: bool,
) -> AppResult<u32> {
    let sessions = state.sessions();
    blocking(move || crate::terminal::create(&app, &sessions, &cwd, cols, rows, dark)).await
}

#[tauri::command]
pub async fn term_write(state: State<'_, TerminalState>, id: u32, data: String) -> AppResult<()> {
    let sessions = state.sessions();
    blocking(move || crate::terminal::write(&sessions, id, &data)).await
}

#[tauri::command]
pub async fn term_resize(
    state: State<'_, TerminalState>,
    id: u32,
    cols: u16,
    rows: u16,
) -> AppResult<()> {
    let sessions = state.sessions();
    blocking(move || crate::terminal::resize(&sessions, id, cols, rows)).await
}

#[tauri::command]
pub async fn term_kill(state: State<'_, TerminalState>, id: u32) -> AppResult<()> {
    let sessions = state.sessions();
    blocking(move || crate::terminal::kill(&sessions, id)).await
}

#[tauri::command]
pub async fn watch_repo(
    app: AppHandle,
    state: State<'_, crate::watcher::WatcherState>,
    path: String,
) -> AppResult<()> {
    let slot = state.slot();
    blocking(move || crate::watcher::watch(&app, &slot, &path)).await
}

#[tauri::command]
pub async fn watch_stop(state: State<'_, crate::watcher::WatcherState>) -> AppResult<()> {
    let slot = state.slot();
    blocking(move || {
        crate::watcher::stop(&slot);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn credential_store(host: String, username: String, password: String) -> AppResult<()> {
    blocking(move || remote::credential_approve(&host, &username, &password)).await
}

#[tauri::command]
pub fn credential_prefs_set(sshKeyPath: Option<String>, useAgent: bool, useCredentialHelper: bool) {
    remote::set_credential_prefs(sshKeyPath, useAgent, useCredentialHelper);
}

#[tauri::command]
pub async fn ssh_public_key(path: String) -> AppResult<String> {
    blocking(move || remote::ssh_public_key(&path)).await
}

#[tauri::command]
pub async fn ssh_key_generate(path: String, comment: String) -> AppResult<GeneratedKey> {
    blocking(move || remote::ssh_key_generate(&path, &comment)).await
}

#[tauri::command]
pub fn account_list() -> Vec<crate::core::accounts::AccountInfo> {
    crate::core::accounts::list()
}

#[tauri::command]
pub async fn account_repository_request(
    account: crate::core::accounts::AccountRef,
    url: String,
) -> AppResult<crate::forge_repositories::RepositoryResponse> {
    let (account, token) = blocking(move || account.with_token()).await?;
    crate::forge_repositories::request(&account, &token, &url).await
}

#[tauri::command]
pub async fn account_add(
    host: String,
    username: String,
    provider: String,
    token: String,
    verified: bool,
    email: Option<String>,
) -> AppResult<Vec<crate::core::accounts::AccountInfo>> {
    blocking(move || {
        crate::core::accounts::add(
            &host,
            &username,
            &provider,
            &token,
            verified,
            email.as_deref(),
        )
    })
    .await
}

#[tauri::command]
pub async fn account_remove(
    host: String,
    username: String,
) -> AppResult<Vec<crate::core::accounts::AccountInfo>> {
    blocking(move || crate::core::accounts::remove(&host, &username)).await
}

#[tauri::command]
pub async fn account_set_default(
    host: String,
    username: String,
) -> AppResult<Vec<crate::core::accounts::AccountInfo>> {
    blocking(move || crate::core::accounts::set_default(&host, &username)).await
}

#[tauri::command]
pub async fn account_check(
    host: String,
    username: String,
) -> AppResult<crate::account_check::AccountCheckResult> {
    crate::account_check::check(host, username).await
}

#[tauri::command]
pub async fn ai_key_get(provider: String) -> AppResult<Option<String>> {
    blocking(move || crate::core::ai_keys::get(&provider)).await
}

#[tauri::command]
pub async fn ai_key_set(provider: String, key: String) -> AppResult<()> {
    blocking(move || crate::core::ai_keys::set(&provider, &key)).await
}

#[tauri::command]
pub async fn ai_key_delete(provider: String) -> AppResult<()> {
    blocking(move || crate::core::ai_keys::delete(&provider)).await
}

#[tauri::command]
pub async fn http_request(
    request: crate::http::HttpRequest,
) -> AppResult<crate::http::HttpResponse> {
    crate::http::request(request).await
}

fn browser_view_url(raw: &str) -> AppResult<tauri::Url> {
    let url = tauri::Url::parse(raw).map_err(|_| AppError::other("invalid Browser view URL"))?;
    // `Url::parse` follows WHATWG and rewrites `https:/host` (one slash) into
    // `https://host`, inventing an authority the caller never typed. Require the
    // explicit `scheme://` so a malformed URL can't slip through as a real host.
    let lower = raw.to_ascii_lowercase();
    let has_authority = lower.starts_with("http://") || lower.starts_with("https://");
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() || !has_authority {
        return Err(AppError::other(
            "Browser view only supports absolute http(s) URLs",
        ));
    }
    Ok(url)
}

#[tauri::command]
pub async fn browser_view_open(
    app: AppHandle,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> AppResult<()> {
    let url = browser_view_url(&url)?;
    if width <= 0.0 || height <= 0.0 {
        return Err(AppError::other("Browser view bounds must be positive"));
    }
    if let Some(previous) = app.get_webview("browser-view") {
        previous
            .close()
            .map_err(|error| AppError::other(error.to_string()))?;
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| AppError::other("main window is unavailable"))?;
    let event_app = app.clone();
    let load_app = app.clone();
    let builder = tauri::WebviewBuilder::new("browser-view", tauri::WebviewUrl::External(url))
        .initialization_script(
            r#"
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    window.location.href = "bayon://browser-view/close";
  }
}, true);
"#,
        )
        .on_page_load(move |webview, payload| match payload.event() {
            tauri::webview::PageLoadEvent::Started => {
                let _ = webview.hide();
                let _ = load_app.emit("browser-view-load-started", ());
            }
            tauri::webview::PageLoadEvent::Finished => {
                let _ = load_app.emit("browser-view-load-finished", ());
            }
        })
        .on_navigation(move |url| {
            if url.as_str() == "bayon://browser-view/close" {
                let _ = event_app.emit("browser-view-escape", ());
                return false;
            }
            matches!(url.scheme(), "http" | "https") && url.host_str().is_some()
        });
    window
        .add_child(
            builder,
            tauri::LogicalPosition::new(x, y),
            tauri::LogicalSize::new(width, height),
        )
        .map_err(|error| AppError::other(error.to_string()))?;
    Ok(())
}

#[tauri::command]
pub async fn forge_request(
    repoPath: Option<String>,
    host: String,
    request: crate::http::HttpRequest,
) -> AppResult<crate::http::HttpResponse> {
    crate::forge::request(repoPath, host, request).await
}

#[tauri::command]
pub async fn pr_checkout(
    path: String,
    remote: String,
    sourceRef: String,
    branch: String,
    track: bool,
) -> AppResult<()> {
    blocking(move || remote::checkout_remote_ref(&path, &remote, &sourceRef, &branch, track)).await
}

#[tauri::command]
pub async fn ai_cli_detect() -> AppResult<Vec<crate::ai_cli::CliAgentInfo>> {
    blocking(|| Ok(crate::ai_cli::detect())).await
}

#[tauri::command]
pub async fn ai_cli_run(
    request: crate::ai_cli::CliRunRequest,
) -> AppResult<crate::ai_cli::CliRunResult> {
    blocking(move || crate::ai_cli::run(request)).await
}

#[tauri::command]
pub fn cli_pending_open() -> Option<crate::cli::CliRequest> {
    crate::cli::take_pending()
}

#[tauri::command]
pub fn cli_status() -> Option<crate::cli::CliToolStatus> {
    crate::cli::status()
}

#[tauri::command]
pub async fn git_install() -> AppResult<crate::core::hooks::GitInstall> {
    blocking(|| Ok(crate::core::hooks::git_install())).await
}

#[tauri::command]
pub fn cli_install() -> AppResult<crate::cli::CliToolStatus> {
    crate::cli::install()
}

#[tauri::command]
pub fn cli_uninstall() -> AppResult<()> {
    crate::cli::uninstall()
}

// Logging
#[tauri::command]
pub fn log_write(entry: crate::logger::LogEntry) -> Result<(), String> {
    crate::logger::write_log(entry)
}

#[tauri::command]
pub fn log_set_enabled(enabled: bool) -> Result<(), String> {
    crate::logger::set_enabled(enabled);
    Ok(())
}

#[tauri::command]
pub fn open_logs_folder() -> Result<(), String> {
    crate::logger::open_logs_folder()
}

#[tauri::command]
pub fn open_today_log() -> Result<(), String> {
    crate::logger::open_today_log()
}

#[tauri::command]
pub fn html_preview_set_target(path: String, file: String, rev: Option<String>) -> AppResult<()> {
    crate::core::html_preview::set_target(path, file, rev)
}

#[tauri::command]
pub fn html_preview_clear_target() -> AppResult<()> {
    crate::core::html_preview::clear_target()
}

/// Fresh OS appearance. macOS reads `NSApp.effectiveAppearance` on the main
/// thread. Other desktops return null and the page uses `prefers-color-scheme`
/// after the window pin is cleared. Not tao's cached `Window::theme()`.
#[tauri::command]
pub fn system_theme(app: AppHandle) -> Option<bool> {
    crate::window_boot::system_theme_for_app(&app)
}

/// Raise the main window once the tip shell (or React chrome) is in the DOM.
/// `window_boot` sizes the window but keeps it hidden — never restore/maximize
/// here (macOS animates those).
#[tauri::command]
pub fn reveal_main_window(app: AppHandle) -> AppResult<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    crate::cli::bring_main_to_front(&window);
    crate::window_boot::note_first_reveal();
    Ok(())
}

/// Remember the theme canvas so the next launch paints its first frame in that
/// color. Follow system also stores both pair canvases; Rust picks the live side.
// Keep the named IPC arguments compatible with the frontend's chrome payload.
#[tauri::command]
#[allow(non_snake_case, clippy::too_many_arguments)]
pub fn window_chrome_set(
    app: AppHandle,
    background: String,
    island: Option<String>,
    scheme: Option<String>,
    follow_system: Option<bool>,
    light: Option<String>,
    dark: Option<String>,
    island_light: Option<String>,
    island_dark: Option<String>,
) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let body = serde_json::json!({
        "background": background,
        "island": island,
        "scheme": scheme,
        "followSystem": follow_system.unwrap_or(false),
        "light": light,
        "dark": dark,
        "islandLight": island_light,
        "islandDark": island_dark,
    });
    std::fs::write(
        dir.join(crate::window_boot::CHROME_FILENAME),
        serde_json::to_vec(&body).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())
}

/// Persist toolbar + island geometry for the next cold-start shell.
#[tauri::command]
#[allow(non_snake_case)]
pub fn window_layout_set(app: AppHandle, layout: serde_json::Value) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(
        dir.join(crate::window_boot::LAYOUT_FILENAME),
        serde_json::to_vec(&layout).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())
}

/// Persist the workspace tab list so the next Tip Frame stamps the same repo
/// Rust `boot_stamp` would select.
#[tauri::command]
#[allow(non_snake_case)]
pub fn boot_tabs_set(app: AppHandle, tabs: Vec<String>) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let body = serde_json::json!({ "tabs": tabs });
    std::fs::write(
        dir.join(crate::window_boot::BOOT_TABS_FILENAME),
        serde_json::to_vec(&body).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())
}

/// Play a FreeDesktop-style system sound. Unknown names are ignored.
#[tauri::command]
pub fn play_system_sound(name: String) {
    crate::core::sound::play(&name);
}

#[cfg(test)]
mod tests {
    use super::browser_view_url;

    #[test]
    fn browser_view_only_accepts_web_urls() {
        assert!(browser_view_url("https://github.com/owner/repo/issues/12").is_ok());
        assert!(browser_view_url("http://gitlab.internal/owner/repo/-/issues/12").is_ok());
        assert!(browser_view_url("bayon://browser-view/close").is_err());
        assert!(browser_view_url("javascript:alert(1)").is_err());
        assert!(browser_view_url("https:/missing-host").is_err());
    }
}
