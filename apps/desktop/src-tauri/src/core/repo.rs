use std::collections::{HashMap, HashSet};
use std::path::Path;

use git2::{Repository, RepositoryState, StatusOptions, SubmoduleIgnore};
use serde_json::json;

use crate::error::{AppError, AppResult};
use crate::logger::PerfSpan;

use super::types::{BootStamp, FileStatus, RecentRepository, RepositoryInfo, StatusSummary};

pub fn open(path: &str) -> AppResult<Repository> {
    Ok(Repository::open(path)?)
}

pub fn discover(path: &str) -> AppResult<String> {
    if !Path::new(path).exists() {
        return Err(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("{path}: no such file or directory"),
        )
        .into());
    }
    let repo = Repository::discover(path)?;
    let root = repo
        .workdir()
        .unwrap_or_else(|| repo.path())
        .to_string_lossy()
        .trim_end_matches('/')
        .to_string();
    Ok(root)
}

pub fn repo_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string())
}

fn state_name(state: RepositoryState) -> &'static str {
    match state {
        RepositoryState::Merge => "merge",
        RepositoryState::Rebase
        | RepositoryState::RebaseInteractive
        | RepositoryState::RebaseMerge => "rebase",
        RepositoryState::CherryPick | RepositoryState::CherryPickSequence => "cherrypick",
        RepositoryState::Revert | RepositoryState::RevertSequence => "revert",
        RepositoryState::Bisect => "bisect",
        _ => "clean",
    }
}

fn current_state_name(repo: &Repository) -> AppResult<&'static str> {
    let state = state_name(repo.state());
    if state != "clean" {
        return Ok(state);
    }
    Ok(super::operation::state_name(repo)?.unwrap_or("clean"))
}

pub fn cleanup_state(path: &str) -> AppResult<()> {
    let repo = open(path)?;
    repo.cleanup_state()?;
    super::operation::clear(&repo)
}

pub fn info(path: &str) -> AppResult<RepositoryInfo> {
    let repo = open(path)?;
    let (head_branch, head_oid, is_detached) = match repo.head() {
        Ok(head) => {
            let oid = head.target().map(|o| o.to_string());
            let detached = repo.head_detached().unwrap_or(false);
            let branch = if detached {
                None
            } else {
                head.shorthand().map(String::from)
            };
            (branch, oid, detached)
        }
        Err(error) if error.code() == git2::ErrorCode::UnbornBranch => {
            let branch = repo.find_reference("HEAD").ok().and_then(|head| {
                head.symbolic_target()
                    .and_then(|target| target.strip_prefix("refs/heads/"))
                    .map(String::from)
            });
            (branch, None, false)
        }
        Err(_) => (None, None, false),
    };
    let is_worktree = repo.is_worktree();
    Ok(RepositoryInfo {
        path: path.to_string(),
        name: repo_name(path),
        head_branch,
        head_oid,
        is_detached,
        is_bare: repo.is_bare(),
        state: current_state_name(&repo)?.to_string(),
        is_worktree,
        main_path: if is_worktree {
            super::worktree::main_workdir(&repo)
        } else {
            None
        },
    })
}

/// HEAD commit for the window's initialization script. `dirty` stays null: the
/// git2 binding's status walk cannot stop early, and a full walk would delay show.
/// `tabs` is the last workspace tab list (`None` = never written; empty = Welcome).
pub fn boot_stamp(recents: Vec<RecentRepository>, tabs: Option<Vec<String>>) -> Option<BootStamp> {
    let path = match tabs.as_deref() {
        Some([]) => return None,
        Some(tabs) => recents
            .iter()
            .find(|recent| tabs.iter().any(|tab| tab == &recent.path))?
            .path
            .clone(),
        None => recents.first()?.path.clone(),
    };
    let info = info(&path).ok()?;
    let repo = open(&path).ok()?;
    Some(BootStamp {
        path: info.path.clone(),
        recents,
        info,
        tip: head_tip(&repo),
        // libgit2's binding only offers a full status walk, which would hold the
        // window back. WIP appears when the real status lands.
        dirty: None,
        tabs,
    })
}

fn head_tip(repo: &Repository) -> Option<super::types::CommitInfo> {
    let oid = repo.head().ok()?.target()?;
    let commit = repo.find_commit(oid).ok()?;
    Some(super::history::commit_info(
        repo,
        &commit,
        &HashMap::new(),
        Some(oid),
    ))
}

fn status_kind(status: git2::Status, staged: bool) -> Option<String> {
    let kind = if staged {
        if status.is_index_new() {
            "new"
        } else if status.is_index_modified() {
            "modified"
        } else if status.is_index_deleted() {
            "deleted"
        } else if status.is_index_renamed() {
            "renamed"
        } else if status.is_index_typechange() {
            "typechange"
        } else {
            return None;
        }
    } else {
        if status.is_conflicted() {
            "conflicted"
        } else if status.is_wt_new() {
            "untracked"
        } else if status.is_wt_modified() {
            "modified"
        } else if status.is_wt_deleted() {
            "deleted"
        } else if status.is_wt_renamed() {
            "renamed"
        } else if status.is_wt_typechange() {
            "typechange"
        } else {
            return None;
        }
    };
    Some(kind.to_string())
}

fn check_submodule_status(repo: &Repository, path: &str) -> Option<(bool, bool, bool)> {
    let status = repo
        .submodule_status(path, SubmoduleIgnore::Unspecified)
        .ok()?;

    let is_submodule = status.is_in_config() || status.is_in_head() || status.is_in_index();
    if !is_submodule {
        return None;
    }

    let pointer_changed = status.is_wd_modified();
    let has_changes = status.contains(git2::SubmoduleStatus::WD_INDEX_MODIFIED)
        || status.is_wd_wd_modified()
        || status.is_wd_untracked();

    Some((true, pointer_changed, has_changes))
}

pub fn status(path: &str) -> AppResult<StatusSummary> {
    let mut span = PerfSpan::new("repo.status");
    let repo = open(path)?;
    span.mark("open");
    let mut opts = StatusOptions::new();
    opts.include_untracked(true)
        .recurse_untracked_dirs(true)
        .renames_head_to_index(true)
        .renames_index_to_workdir(true)
        .include_ignored(false);

    let statuses = repo.statuses(Some(&mut opts))?;
    span.mark("statuses");

    // Reading the submodule map once beats asking per changed file: libgit2
    // rebuilds it from .gitmodules, the index and HEAD on every query.
    let submodule_paths: HashSet<String> = repo
        .submodules()
        .map(|subs| {
            subs.iter()
                .filter_map(|sub| sub.path().to_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    span.mark("submodules");

    let mut files = Vec::with_capacity(statuses.len());
    for entry in statuses.iter() {
        let s = entry.status();
        let path = entry
            .index_to_workdir()
            .and_then(|d| d.new_file().path())
            .or_else(|| entry.head_to_index().and_then(|d| d.new_file().path()))
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| entry.path().unwrap_or_default().to_string());
        let orig_path = entry
            .head_to_index()
            .and_then(|d| d.old_file().path())
            .or_else(|| entry.index_to_workdir().and_then(|d| d.old_file().path()))
            .map(|p| p.to_string_lossy().to_string())
            .filter(|old| *old != path);

        let (is_submodule, submodule_pointer_changed, submodule_has_changes) =
            if submodule_paths.contains(&path) {
                check_submodule_status(&repo, &path)
                    .map(|(is_sub, ptr, changes)| (Some(is_sub), Some(ptr), Some(changes)))
                    .unwrap_or((None, None, None))
            } else {
                (None, None, None)
            };

        files.push(FileStatus {
            path,
            orig_path,
            staged: status_kind(s, true),
            unstaged: status_kind(s, false),
            is_submodule,
            submodule_pointer_changed,
            submodule_has_changes,
        });
    }

    span.mark("collect");

    let (branch, ahead, behind) = upstream_divergence(&repo);
    span.mark("divergence");

    span.finish(json!({
        "files": files.len(),
        "ahead": ahead,
        "behind": behind,
    }));

    Ok(StatusSummary {
        files,
        branch,
        ahead,
        behind,
    })
}

pub fn upstream_divergence(repo: &Repository) -> (Option<String>, usize, usize) {
    let head = match repo.head() {
        Ok(h) => h,
        Err(_) => return (None, 0, 0),
    };
    let branch_name = head.shorthand().map(String::from);
    let local_oid = match head.target() {
        Some(o) => o,
        None => return (branch_name, 0, 0),
    };
    let upstream_oid = head
        .shorthand()
        .and_then(|name| repo.find_branch(name, git2::BranchType::Local).ok())
        .and_then(|b| b.upstream().ok())
        .and_then(|u| u.get().target());
    match upstream_oid {
        Some(up) => {
            let (ahead, behind) = repo.graph_ahead_behind(local_oid, up).unwrap_or((0, 0));
            (branch_name, ahead, behind)
        }
        None => (branch_name, 0, 0),
    }
}

pub fn ref_fingerprint(path: &str) -> AppResult<String> {
    let repo = open(path)?;
    let mut parts: Vec<String> = Vec::new();
    parts.push(format!("state:{}", current_state_name(&repo)?));
    match repo.head() {
        Ok(head) => parts.push(format!(
            "HEAD:{}:{}",
            head.shorthand().unwrap_or(""),
            head.target().map(|o| o.to_string()).unwrap_or_default()
        )),
        Err(_) => parts.push("HEAD:unborn".to_string()),
    }
    for reference in repo.references()?.flatten() {
        let name = reference.name().unwrap_or("").to_string();
        let target = reference
            .target()
            .map(|o| o.to_string())
            .or_else(|| reference.symbolic_target().map(String::from))
            .unwrap_or_default();
        parts.push(format!("{name}:{target}"));
    }
    parts.extend(super::worktree::fingerprint_parts(&repo));
    parts.sort();
    Ok(parts.join("\n"))
}

pub fn init(path: &str) -> AppResult<RepositoryInfo> {
    Repository::init(path)?;
    info(path)
}

pub fn list_files(path: &str) -> AppResult<Vec<String>> {
    let repo = open(path)?;
    let index = repo.index()?;
    Ok(index
        .iter()
        .filter_map(|entry| String::from_utf8(entry.path).ok())
        .collect())
}

pub fn get_config(repo_path: Option<&str>, key: &str) -> AppResult<Option<String>> {
    let config = match repo_path {
        Some(p) => open(p)?.config()?,
        None => git2::Config::open_default()?,
    };
    match config.get_string(key) {
        Ok(v) => Ok(Some(v)),
        Err(e) if e.code() == git2::ErrorCode::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

pub fn get_local_config(repo_path: &str, key: &str) -> AppResult<Option<String>> {
    let config = open(repo_path)?
        .config()?
        .open_level(git2::ConfigLevel::Local)?;
    match config.get_string(key) {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.code() == git2::ErrorCode::NotFound => Ok(None),
        Err(error) => Err(error.into()),
    }
}

pub fn set_config(repo_path: Option<&str>, key: &str, value: &str, global: bool) -> AppResult<()> {
    let mut config = match (global, repo_path) {
        (false, Some(path)) => open(path)?.config()?,
        _ => git2::Config::open_default()?
            .open_level(git2::ConfigLevel::Global)
            .map_err(AppError::from)?,
    };
    config.set_str(key, value)?;
    Ok(())
}

pub(crate) fn is_clean(repo: &Repository) -> AppResult<bool> {
    let mut opts = StatusOptions::new();
    opts.include_untracked(false).include_ignored(false);
    let statuses = repo.statuses(Some(&mut opts))?;
    Ok(statuses.is_empty())
}
