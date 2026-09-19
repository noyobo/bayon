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
    let message = raw
        .lines()
        .filter(|line| !line.starts_with('#'))
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string();
    Ok((!message.is_empty()).then_some(message))
}

pub fn revert(path: &str, oid: &str) -> AppResult<OpOutcome> {
    super::operation::revert(path, oid)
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
