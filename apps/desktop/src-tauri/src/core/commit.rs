use git2::Repository;

use crate::error::{AppError, AppResult};

use super::types::OpOutcome;

pub(crate) fn default_signature(repo: &Repository) -> AppResult<git2::Signature<'static>> {
    repo.signature().map_err(|_| {
        AppError::other("Git identity is not configured. Set user.name and user.email in Settings.")
    })
}

/// `no_verify` is git's `--no-verify`: it skips the hooks that can refuse the
/// commit, and deliberately not `prepare-commit-msg`, which git still runs
/// because it shapes the message rather than passing judgement on it.
pub fn commit(path: &str, message: &str, no_verify: bool) -> AppResult<String> {
    let mut repo = super::repo::open(path)?;
    let sig = default_signature(&repo)?;

    let is_merge = repo.state() == git2::RepositoryState::Merge;
    if !no_verify {
        if is_merge {
            super::hooks::run_pre_merge_commit(&repo)?;
        } else {
            super::hooks::run_pre_commit(&repo)?;
        }
    }

    let message_file = repo.path().join("COMMIT_EDITMSG");
    std::fs::write(&message_file, message)?;
    let source = if is_merge { "merge" } else { "message" };
    super::hooks::run_prepare_commit_msg(&repo, &message_file, source, None)?;
    if !no_verify {
        super::hooks::run_commit_msg(&repo, &message_file)?;
    }
    let message = std::fs::read_to_string(&message_file)?;

    let mut merge_oids: Vec<git2::Oid> = Vec::new();
    if is_merge {
        repo.mergehead_foreach(|oid| {
            merge_oids.push(*oid);
            true
        })?;
    }

    let mut index = repo.index()?;
    let tree_oid = index.write_tree()?;
    drop(index);

    let oid = {
        let tree = repo.find_tree(tree_oid)?;
        let mut parents: Vec<git2::Commit> = repo
            .head()
            .ok()
            .and_then(|h| h.peel_to_commit().ok())
            .into_iter()
            .collect();
        for merge_oid in merge_oids {
            if let Ok(commit) = repo.find_commit(merge_oid) {
                parents.push(commit);
            }
        }
        let parent_refs: Vec<&git2::Commit> = parents.iter().collect();
        super::sign::create_commit(
            &repo,
            Some("HEAD"),
            &sig,
            &sig,
            &message,
            &tree,
            &parent_refs,
        )?
    };

    if is_merge {
        repo.cleanup_state()?;
    }
    super::hooks::run_post_commit(&repo);
    Ok(oid.to_string())
}

pub fn merge_message(path: &str) -> AppResult<Option<String>> {
    let repo = super::repo::open(path)?;
    if repo.state() != git2::RepositoryState::Merge {
        return Ok(None);
    }
    let Ok(raw) = std::fs::read_to_string(repo.path().join("MERGE_MSG")) else {
        return Ok(None);
    };
    // Raw, comments kept: the `# Conflicts:` block is the only record of which files
    // conflicted once they are resolved. The frontend strips comments for the commit box.
    let message = raw.trim().to_string();
    Ok((!message.is_empty()).then_some(message))
}

pub fn revert(path: &str, oid: &str) -> AppResult<OpOutcome> {
    super::operation::revert(path, oid)
}

pub fn reword(path: &str, oid: &str, message: &str) -> AppResult<String> {
    use super::types::RebaseTodoEntry;

    let message = message.trim_end();
    if message.trim().is_empty() {
        return Err(AppError::other("the commit message cannot be empty"));
    }
    let repo = super::repo::open(path)?;
    let target = repo.find_commit(git2::Oid::from_str(oid)?)?;
    let head = repo
        .head()
        .map_err(|_| AppError::other("nothing to reword: repository has no commits"))?
        .peel_to_commit()?;
    if target.id() == head.id() {
        return reword_head(&repo, &head, message);
    }
    let parent = target.parent(0).map_err(|_| {
        AppError::other("the root commit can only be reworded while it is the latest commit")
    })?;
    let parent_oid = parent.id().to_string();
    let target_oid = target.id().to_string();
    let range = super::branch::rebase_commits(path, &parent_oid)?;
    let Some(index) = range.iter().position(|c| c.oid == target_oid) else {
        return Err(AppError::other(
            "only commits on the current branch can be reworded",
        ));
    };
    let todo: Vec<RebaseTodoEntry> = range
        .iter()
        .rev()
        .map(|c| {
            let is_target = c.oid == target_oid;
            RebaseTodoEntry {
                oid: c.oid.clone(),
                action: if is_target {
                    "reword".to_string()
                } else {
                    "pick".to_string()
                },
                message: is_target.then(|| message.to_string()),
            }
        })
        .collect();
    let new_head = super::branch::rebase_interactive(path, &parent_oid, &todo)?;
    let mut commit = repo.find_commit(git2::Oid::from_str(&new_head)?)?;
    for _ in 0..index {
        commit = commit.parent(0)?;
    }
    Ok(commit.id().to_string())
}

/// Take one path's change back out of HEAD. The index entry returns to the
/// parent version while the worktree keeps the current content, so the change
/// reappears as an unstaged edit; [`amend`] then rebuilds HEAD from that index.
///
/// `oid` is the tip the caller read. Rewrite operations are only safe while the
/// tip is still the one the user is looking at.
pub fn unstage_file(path: &str, oid: &str, file: &str) -> AppResult<String> {
    let repo = super::repo::open(path)?;
    if repo.state() != git2::RepositoryState::Clean {
        return Err(AppError::other(
            "an operation is already in progress — finish or abort it first",
        ));
    }
    super::branch::ensure_tracked_clean(&repo)?;

    let head = repo
        .head()
        .map_err(|_| AppError::other("nothing to change: repository has no commits"))?
        .peel_to_commit()?;
    if head.id() != git2::Oid::from_str(oid)? {
        return Err(AppError::other(
            "the branch tip moved — reopen the commit and try again",
        ));
    }
    if head.parent_count() != 1 {
        return Err(AppError::other(
            "only a commit with one parent can be rewritten — this is a merge or the root commit",
        ));
    }
    let parent = head.parent(0)?;
    if head.tree()?.get_path(std::path::Path::new(file)).is_err() {
        return Err(AppError::other(format!(
            "'{file}' is not part of this commit"
        )));
    }

    // Mixed reset limited to one path: the index moves, the worktree does not.
    repo.reset_default(Some(parent.as_object()), [file])?;

    match amend(path, None, false) {
        Ok(new_oid) => Ok(new_oid),
        Err(error) => {
            // The index is the only thing we moved and the worktree was never
            // written, so a mixed reset back to HEAD is a complete rollback.
            let _ = repo.reset(head.as_object(), git2::ResetType::Mixed, None);
            Err(error)
        }
    }
}

fn reword_head(repo: &Repository, head: &git2::Commit, message: &str) -> AppResult<String> {
    if super::sign::signing_config(repo)?.is_none() {
        let oid = head.amend(Some("HEAD"), None, None, None, Some(message), None)?;
        return Ok(oid.to_string());
    }
    let tree = head.tree()?;
    let parents: Vec<git2::Commit> = head.parents().collect();
    let parent_refs: Vec<&git2::Commit> = parents.iter().collect();
    let oid = super::sign::create_commit(
        repo,
        Some("HEAD"),
        &head.author(),
        &head.committer(),
        message,
        &tree,
        &parent_refs,
    )?;
    Ok(oid.to_string())
}

pub fn amend(path: &str, message: Option<&str>, no_verify: bool) -> AppResult<String> {
    let repo = super::repo::open(path)?;

    if !no_verify {
        super::hooks::run_pre_commit(&repo)?;
    }

    let head = repo
        .head()
        .map_err(|_| AppError::other("nothing to amend: repository has no commits"))?;
    let commit = head.peel_to_commit()?;

    let message = message
        .map(str::to_string)
        .unwrap_or_else(|| String::from_utf8_lossy(commit.message_bytes()).into_owned());

    let message_file = repo.path().join("COMMIT_EDITMSG");
    std::fs::write(&message_file, &message)?;
    super::hooks::run_prepare_commit_msg(
        &repo,
        &message_file,
        "commit",
        Some(&commit.id().to_string()),
    )?;
    if !no_verify {
        super::hooks::run_commit_msg(&repo, &message_file)?;
    }
    let message = std::fs::read_to_string(&message_file)?;

    let mut index = repo.index()?;
    let tree_oid = index.write_tree()?;
    let tree = repo.find_tree(tree_oid)?;
    if super::sign::signing_config(&repo)?.is_none() {
        let oid = commit.amend(Some("HEAD"), None, None, None, Some(&message), Some(&tree))?;
        super::hooks::run_post_commit(&repo);
        super::hooks::run_post_rewrite(
            &repo,
            "amend",
            &super::hooks::rewritten_line(commit.id(), oid),
        );
        return Ok(oid.to_string());
    }
    let author = commit.author();
    let committer = commit.committer();
    let parents: Vec<git2::Commit> = commit.parents().collect();
    let parent_refs: Vec<&git2::Commit> = parents.iter().collect();
    let oid = super::sign::create_commit(
        &repo,
        Some("HEAD"),
        &author,
        &committer,
        &message,
        &tree,
        &parent_refs,
    )?;
    super::hooks::run_post_commit(&repo);
    super::hooks::run_post_rewrite(
        &repo,
        "amend",
        &super::hooks::rewritten_line(commit.id(), oid),
    );
    Ok(oid.to_string())
}
