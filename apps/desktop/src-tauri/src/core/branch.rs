use std::collections::HashSet;

use git2::{build::CheckoutBuilder, BranchType, Repository, ResetType};

use crate::error::{AppError, AppResult};

use super::types::{BranchInfo, CommitInfo, OpOutcome, RebaseTodoEntry};

/// Destinations from HEAD reflog checkouts, newest first.
/// Skips the current branch and names that no longer exist locally.
pub fn recent(path: &str, limit: usize) -> AppResult<Vec<String>> {
    if limit == 0 {
        return Ok(Vec::new());
    }
    let repo = super::repo::open(path)?;
    let current = repo
        .head()
        .ok()
        .and_then(|head| head.shorthand().map(str::to_string));
    let locals: HashSet<String> = repo
        .branches(Some(BranchType::Local))?
        .filter_map(|entry| {
            let (branch, _) = entry.ok()?;
            branch.name().ok().flatten().map(str::to_string)
        })
        .collect();
    let Ok(reflog) = repo.reflog("HEAD") else {
        return Ok(Vec::new());
    };
    let mut names = Vec::new();
    let mut seen = HashSet::new();
    for i in 0..reflog.len() {
        if names.len() >= limit {
            break;
        }
        let Some(entry) = reflog.get(i) else {
            continue;
        };
        let Some(to) = checkout_destination(entry.message().unwrap_or("")) else {
            continue;
        };
        if current.as_deref() == Some(to) || !locals.contains(to) || !seen.insert(to.to_string()) {
            continue;
        }
        names.push(to.to_string());
    }
    Ok(names)
}

fn checkout_destination(message: &str) -> Option<&str> {
    let rest = message.strip_prefix("checkout: moving from ")?;
    rest.rsplit_once(" to ").map(|(_, to)| to)
}

/// Branches whose last path segment is `main` or `master` pin to the top of
/// [`list`], so pickers show the default branch before alphabetical order.
fn pinned_rank(name: &str) -> u8 {
    let base = name.rsplit('/').next().unwrap_or(name);
    u8::from(base != "main" && base != "master")
}

pub fn list(path: &str) -> AppResult<Vec<BranchInfo>> {
    let repo = super::repo::open(path)?;
    let mut result = Vec::new();
    for entry in repo.branches(None)? {
        let (branch, kind) = entry?;
        let name = match branch.name()? {
            Some(n) => n.to_string(),
            None => continue,
        };
        let is_remote = kind == BranchType::Remote;
        if is_remote && name.ends_with("/HEAD") {
            continue;
        }
        let target_oid = match branch.get().target() {
            Some(o) => o.to_string(),
            None => continue,
        };
        let target_time = branch
            .get()
            .peel_to_commit()
            .map(|c| c.time().seconds())
            .unwrap_or(0);
        let (upstream, ahead, behind) = if is_remote {
            (None, 0, 0)
        } else {
            match branch.upstream() {
                Ok(up) => {
                    let up_name = up.name()?.map(String::from);
                    let (a, b) = match (branch.get().target(), up.get().target()) {
                        (Some(l), Some(u)) => repo.graph_ahead_behind(l, u).unwrap_or((0, 0)),
                        _ => (0, 0),
                    };
                    (up_name, a, b)
                }
                Err(_) => (configured_upstream(&repo, &name), 0, 0),
            }
        };
        result.push(BranchInfo {
            is_head: branch.is_head(),
            name,
            is_remote,
            upstream,
            ahead,
            behind,
            target_oid,
            target_time,
        });
    }
    result.sort_by(|a, b| {
        (a.is_remote, pinned_rank(&a.name), a.name.as_str()).cmp(&(
            b.is_remote,
            pinned_rank(&b.name),
            b.name.as_str(),
        ))
    });
    Ok(result)
}

fn configured_upstream(repo: &Repository, name: &str) -> Option<String> {
    if let Ok(buf) = repo.branch_upstream_name(&format!("refs/heads/{name}")) {
        if let Some(raw) = buf.as_str() {
            return Some(raw.strip_prefix("refs/remotes/").unwrap_or(raw).to_string());
        }
    }
    let config = repo.config().ok()?;
    let remote = config.get_string(&format!("branch.{name}.remote")).ok()?;
    let merge = config.get_string(&format!("branch.{name}.merge")).ok()?;
    let short = merge.strip_prefix("refs/heads/").unwrap_or(merge.as_str());
    Some(format!("{remote}/{short}"))
}

pub fn create(path: &str, name: &str, from_oid: Option<&str>, checkout: bool) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let commit = match from_oid {
        Some(oid) => repo.find_commit(git2::Oid::from_str(oid)?)?,
        None => repo
            .head()
            .map_err(|_| AppError::other("cannot branch: repository has no commits"))?
            .peel_to_commit()?,
    };
    repo.branch(name, &commit, false)?;
    if checkout {
        checkout_branch(path, name)?;
    }
    Ok(())
}

pub fn delete(path: &str, name: &str, remote: bool) -> AppResult<()> {
    delete_with_force(path, name, remote, false)
}

pub fn delete_with_force(path: &str, name: &str, remote: bool, force: bool) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let kind = if remote {
        BranchType::Remote
    } else {
        BranchType::Local
    };
    let mut branch = repo.find_branch(name, kind)?;

    if !force && !remote {
        let branch_oid = branch
            .get()
            .target()
            .ok_or_else(|| AppError::other("branch has no target"))?;

        let is_merged = if let Ok(head) = repo.head() {
            if let Some(head_oid) = head.target() {
                branch_oid == head_oid
                    || repo
                        .graph_descendant_of(head_oid, branch_oid)
                        .unwrap_or(false)
            } else {
                false
            }
        } else {
            false
        };

        if !is_merged {
            return Err(AppError::other(format!(
                "branch '{name}' is not fully merged — use force delete if you're sure"
            )));
        }
    }

    branch.delete()?;
    Ok(())
}

pub fn delete_local_and_remote(
    path: &str,
    name: &str,
    remote: &str,
    remote_branch: &str,
) -> AppResult<OpOutcome> {
    if name.is_empty() || name.contains(':') {
        return Err(AppError::other("Invalid branch name"));
    }
    let repo = super::repo::open(path)?;
    repo.find_branch(name, BranchType::Local)?;
    repo.find_remote(remote)?;
    if repo.head()?.shorthand() == Some(name) {
        return Err(AppError::other(format!(
            "Cannot delete '{name}' while it is checked out"
        )));
    }
    refuse_if_checked_out_elsewhere(&repo, name)?;
    drop(repo);

    let git_ref = format!("refs/heads/{remote_branch}");
    if super::remote::remote_has_ref(path, remote, &git_ref)? {
        super::remote::push_delete(path, remote, &git_ref)?;
    }
    let tracking = format!("{remote}/{remote_branch}");
    let _ = delete(path, &tracking, true);
    delete_with_force(path, name, false, true)?;
    Ok(OpOutcome {
        status: "ok".into(),
        message: format!("Deleted {name} and {remote}/{remote_branch}"),
    })
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MergedRemotes {
    pub default_branch: String,
    pub names: Vec<String>,
}

/// `{remote}/*` tips reachable from that remote's default branch, including the default itself.
fn remote_default_tip(repo: &Repository, remote: &str) -> AppResult<(String, git2::Oid)> {
    let head_name = format!("refs/remotes/{remote}/HEAD");
    if let Ok(head) = repo.find_reference(&head_name) {
        if let Some(target) = head.symbolic_target() {
            let prefix = format!("refs/remotes/{remote}/");
            if let Some(short) = target.strip_prefix(&prefix) {
                if !short.is_empty() && short != "HEAD" {
                    if let Ok(resolved) = repo.find_reference(target) {
                        if let Some(oid) = resolved.target() {
                            return Ok((short.to_string(), oid));
                        }
                    }
                }
            }
        }
    }
    for candidate in ["main", "master"] {
        let tracking = format!("{remote}/{candidate}");
        if let Ok(branch) = repo.find_branch(&tracking, BranchType::Remote) {
            if let Some(oid) = branch.get().target() {
                return Ok((candidate.to_string(), oid));
            }
        }
    }
    Err(AppError::other(format!("No default branch on {remote}")))
}

pub fn merged_remote_branches(path: &str, remote: &str) -> AppResult<MergedRemotes> {
    let repo = super::repo::open(path)?;
    let (default_branch, default_oid) = remote_default_tip(&repo, remote)?;
    let prefix = format!("{remote}/");
    let mut names = Vec::new();
    for entry in repo.branches(Some(BranchType::Remote))? {
        let (branch, _) = entry?;
        let Some(full) = branch.name()? else {
            continue;
        };
        let Some(short) = full.strip_prefix(&prefix) else {
            continue;
        };
        if short.is_empty() || short == "HEAD" {
            continue;
        }
        let Some(oid) = branch.get().target() else {
            continue;
        };
        let merged =
            oid == default_oid || repo.graph_descendant_of(default_oid, oid).unwrap_or(false);
        if merged {
            names.push(short.to_string());
        }
    }
    names.sort();
    Ok(MergedRemotes {
        default_branch,
        names,
    })
}

pub fn delete_remote_branches(path: &str, remote: &str, names: &[String]) -> AppResult<OpOutcome> {
    if names.is_empty() {
        return Err(AppError::other("No branches to delete"));
    }
    let repo = super::repo::open(path)?;
    let (default_branch, _) = remote_default_tip(&repo, remote)?;
    drop(repo);
    if names
        .iter()
        .any(|name| name == &default_branch || name == "HEAD")
    {
        return Err(AppError::other(format!(
            "Refusing to delete the default branch {default_branch}"
        )));
    }
    for name in names {
        let git_ref = format!("refs/heads/{name}");
        super::remote::push_delete(path, remote, &git_ref)?;
        let tracking = format!("{remote}/{name}");
        let _ = delete(path, &tracking, true);
    }
    let count = names.len();
    Ok(OpOutcome {
        status: "ok".into(),
        message: if count == 1 {
            let name = &names[0];
            format!("Deleted {name} from {remote}")
        } else {
            format!("Deleted {count} branches from {remote}")
        },
    })
}

pub fn rename(path: &str, old_name: &str, new_name: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let mut branch = repo.find_branch(old_name, BranchType::Local)?;
    branch.rename(new_name, false)?;
    Ok(())
}

pub fn checkout_branch(path: &str, name: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;

    if let Ok(remote_branch) = repo.find_branch(name, BranchType::Remote) {
        let local_name = local_name_of(name);
        let remote_commit = remote_branch.get().peel_to_commit()?;
        match repo.find_branch(local_name, BranchType::Local) {
            Err(_) => {
                let mut local = repo.branch(local_name, &remote_commit, false)?;
                local.set_upstream(Some(name))?;
            }
            Ok(mut local) => {
                if local.upstream().is_err() {
                    local.set_upstream(Some(name))?;
                }
                refuse_if_checked_out_elsewhere(&repo, local_name)?;
                let local_oid = local
                    .get()
                    .target()
                    .ok_or_else(|| AppError::other("branch has no target"))?;
                if local_oid != remote_commit.id()
                    && repo.graph_descendant_of(remote_commit.id(), local_oid)?
                {
                    return fast_forward_and_checkout(&repo, local_name, &remote_commit);
                }
            }
        }
        refuse_if_checked_out_elsewhere(&repo, local_name)?;
        return do_checkout(&repo, &format!("refs/heads/{local_name}"));
    }

    refuse_if_checked_out_elsewhere(&repo, name)?;
    do_checkout(&repo, &format!("refs/heads/{name}"))
}

fn refuse_if_checked_out_elsewhere(repo: &Repository, branch: &str) -> AppResult<()> {
    match super::worktree::checked_out_elsewhere(repo, branch) {
        Some(location) => Err(AppError::other(format!(
            "'{branch}' is already checked out in the worktree at {location}. Switch to that worktree to work on it, or check out a different branch here."
        ))),
        None => Ok(()),
    }
}

fn local_name_of(remote_branch: &str) -> &str {
    remote_branch
        .split_once('/')
        .map(|(_, rest)| rest)
        .unwrap_or(remote_branch)
}

pub fn resolve_branch_ref<'repo>(
    repo: &'repo Repository,
    name: &str,
) -> AppResult<git2::Reference<'repo>> {
    if let Ok(local) = repo.find_reference(&format!("refs/heads/{name}")) {
        return Ok(local);
    }
    if let Ok(remote) = repo.find_reference(&format!("refs/remotes/{name}")) {
        return Ok(remote);
    }
    Ok(repo.resolve_reference_from_short_name(name)?)
}

#[derive(serde::Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct AheadBehind {
    pub head_unique: usize,
    pub source_unique: usize,
}

/// Commits reachable from `target` (usually HEAD) but not `source`, and the reverse.
pub fn ahead_behind(path: &str, target: &str, source: &str) -> AppResult<AheadBehind> {
    let repo = super::repo::open(path)?;
    let target_oid = resolve_branch_ref(&repo, target)?.peel_to_commit()?.id();
    let source_oid = resolve_branch_ref(&repo, source)?.peel_to_commit()?.id();
    let (head_unique, source_unique) = repo.graph_ahead_behind(target_oid, source_oid)?;
    Ok(AheadBehind {
        head_unique,
        source_unique,
    })
}

pub fn can_fast_forward(path: &str, target: &str, source: &str) -> AppResult<bool> {
    let rel = ahead_behind(path, target, source)?;
    Ok(rel.head_unique == 0 && rel.source_unique > 0)
}

/// Heuristic for "you rewrote commits you'd already pushed" (amend / rebase), so
/// a rejected push should offer Force push rather than Pull. True when `branch`
/// is diverged from its upstream and every commit the upstream has that we don't
/// (`branch..upstream`) is committed by the current `user.email`.
///
/// ponytail: committer-email heuristic — a teammate who shares your email would
/// read as a rewrite. Safe because the caller's Force push is force-with-lease
/// guarded (`push()` rejects when the advertised tip has moved unexpectedly).
pub fn diverged_is_local_rewrite(path: &str, branch: &str) -> AppResult<bool> {
    let repo = super::repo::open(path)?;
    let local = repo.find_branch(branch, git2::BranchType::Local)?;
    let Some(head_oid) = local.get().target() else {
        return Ok(false);
    };
    let Ok(upstream) = local.upstream() else {
        return Ok(false);
    };
    let Some(up_oid) = upstream.get().target() else {
        return Ok(false);
    };
    let (ahead, behind) = repo.graph_ahead_behind(head_oid, up_oid)?;
    if ahead == 0 || behind == 0 {
        return Ok(false);
    }
    let my_email = repo
        .config()?
        .get_string("user.email")
        .ok()
        .filter(|email| !email.is_empty());
    let Some(my_email) = my_email else {
        return Ok(false);
    };
    let mut walk = repo.revwalk()?;
    walk.push(up_oid)?;
    walk.hide(head_oid)?;
    for oid in walk {
        let commit = repo.find_commit(oid?)?;
        let committer = commit.committer();
        match committer.email() {
            Some(email) if email == my_email => {}
            _ => return Ok(false),
        }
    }
    Ok(true)
}

fn fast_forward_and_checkout(
    repo: &Repository,
    local_name: &str,
    target: &git2::Commit,
) -> AppResult<()> {
    let refname = format!("refs/heads/{local_name}");
    let previous = head_oid(repo);
    super::checkout::neutralize_filtered(repo)?;
    let mut builder = CheckoutBuilder::new();
    builder.safe();
    repo.checkout_tree(target.as_object(), Some(&mut builder))?;
    repo.reference(
        &refname,
        target.id(),
        true,
        &format!("checkout: fast-forward {local_name} to its upstream"),
    )?;
    repo.set_head(&refname)?;
    super::checkout::finish(repo, previous, true)
}

fn head_oid(repo: &Repository) -> Option<git2::Oid> {
    repo.head().ok().and_then(|head| head.target())
}

fn do_checkout(repo: &Repository, refname: &str) -> AppResult<()> {
    let previous = head_oid(repo);
    let obj = repo.revparse_single(refname)?;
    super::checkout::neutralize_filtered(repo)?;
    let mut builder = CheckoutBuilder::new();
    builder.safe();
    repo.checkout_tree(&obj, Some(&mut builder))?;
    repo.set_head(refname)?;
    super::checkout::finish(repo, previous, true)
}

pub fn checkout_detached(path: &str, rev: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let previous = head_oid(&repo);
    let obj = repo.revparse_single(rev)?;
    let commit = obj.peel(git2::ObjectType::Commit)?;
    super::checkout::neutralize_filtered(&repo)?;
    let mut builder = CheckoutBuilder::new();
    builder.safe();
    repo.checkout_tree(&commit, Some(&mut builder))?;
    repo.set_head_detached(commit.id())?;
    super::checkout::finish(&repo, previous, true)
}

pub fn merge(path: &str, branch: &str, no_ff: bool, no_verify: bool) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    let reference = resolve_branch_ref(&repo, branch)?;
    let annotated = repo.reference_to_annotated_commit(&reference)?;
    let (analysis, _pref) = repo.merge_analysis(&[&annotated])?;

    if analysis.is_up_to_date() {
        return Ok(OpOutcome {
            status: "up_to_date".into(),
            message: format!("Already up to date with {branch}"),
        });
    }

    if analysis.is_fast_forward() && !no_ff {
        let target = annotated.id();
        let target_commit = repo.find_commit(target)?;
        super::checkout::neutralize_filtered(&repo)?;
        let mut builder = CheckoutBuilder::new();
        builder.safe();
        repo.checkout_tree(target_commit.as_object(), Some(&mut builder))?;
        let mut head_ref = repo.head()?;
        head_ref.set_target(target, &format!("fast-forward merge {branch}"))?;
        super::checkout::restore_filtered(&repo)?;
        super::hooks::run_post_merge(&repo, false);
        return Ok(OpOutcome {
            status: "fast_forward".into(),
            message: format!("Fast-forwarded to {branch}"),
        });
    }

    let sig = super::commit::default_signature(&repo)?;
    repo.merge(&[&annotated], None, None)?;
    let index = repo.index()?;
    if index.has_conflicts() {
        // libgit2 writes MERGE_MSG, but whether it appends the conflicts block —
        // and whether it prefixes each path with `# ` like git CLI — varies by
        // version. The frontend needs `# Conflicts:` to tell a hand-resolved file
        // apart from one merged cleanly, so write it ourselves, deterministically.
        let into = repo.head()?.shorthand().unwrap_or("HEAD").to_string();
        let mut paths: Vec<String> = Vec::new();
        for conflict in index.conflicts()? {
            let conflict = conflict?;
            if let Some(entry) = conflict.our.or(conflict.their).or(conflict.ancestor) {
                if let Ok(path) = String::from_utf8(entry.path) {
                    if !paths.contains(&path) {
                        paths.push(path);
                    }
                }
            }
        }
        let mut msg = format!("Merge branch '{branch}' into {into}\n\n# Conflicts:\n");
        for path in &paths {
            msg.push_str("#\t");
            msg.push_str(path);
            msg.push('\n');
        }
        std::fs::write(repo.path().join("MERGE_MSG"), msg)?;
        return Ok(OpOutcome {
            status: "conflicts".into(),
            message: format!("Merge of {branch} has conflicts to resolve"),
        });
    }

    let mut index = repo.index()?;
    let tree = repo.find_tree(index.write_tree()?)?;
    let head_ref = repo.head()?;
    let into = head_ref.shorthand().unwrap_or("HEAD").to_string();
    let head_commit = head_ref.peel_to_commit()?;
    let their_commit = reference.peel_to_commit()?;

    // Same gate git puts in front of an automatic merge commit. Failing here
    // leaves the merge staged, which is what `git merge` does too.
    if !no_verify {
        super::hooks::run_pre_merge_commit(&repo)?;
    }
    let message_file = repo.path().join("COMMIT_EDITMSG");
    std::fs::write(
        &message_file,
        format!("Merge branch '{branch}' into {into}"),
    )?;
    super::hooks::run_prepare_commit_msg(&repo, &message_file, "merge", None)?;
    if !no_verify {
        super::hooks::run_commit_msg(&repo, &message_file)?;
    }
    let message = std::fs::read_to_string(&message_file)?;

    super::sign::create_commit(
        &repo,
        Some("HEAD"),
        &sig,
        &sig,
        &message,
        &tree,
        &[&head_commit, &their_commit],
    )?;
    repo.cleanup_state()?;
    super::checkout::restore_filtered(&repo)?;
    super::hooks::run_post_merge(&repo, false);
    Ok(OpOutcome {
        status: "ok".into(),
        message: format!("Merged {branch}"),
    })
}

pub fn squash_merge(path: &str, branch: &str) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    let reference = resolve_branch_ref(&repo, branch)?;
    let annotated = repo.reference_to_annotated_commit(&reference)?;
    let (analysis, _pref) = repo.merge_analysis(&[&annotated])?;

    if analysis.is_up_to_date() {
        return Ok(OpOutcome {
            status: "up_to_date".into(),
            message: format!("Already up to date with {branch}"),
        });
    }

    let sig = super::commit::default_signature(&repo)?;
    repo.merge(&[&annotated], None, None)?;
    let index = repo.index()?;
    if index.has_conflicts() {
        return Ok(OpOutcome {
            status: "conflicts".into(),
            message: format!("Squash merge of {branch} has conflicts to resolve"),
        });
    }

    let mut index = repo.index()?;
    let tree = repo.find_tree(index.write_tree()?)?;
    let head_ref = repo.head()?;
    let into = head_ref.shorthand().unwrap_or("HEAD").to_string();
    let head_commit = head_ref.peel_to_commit()?;
    super::sign::create_commit(
        &repo,
        Some("HEAD"),
        &sig,
        &sig,
        &format!("Squash merge branch '{branch}' into {into}"),
        &tree,
        &[&head_commit],
    )?;
    repo.cleanup_state()?;
    Ok(OpOutcome {
        status: "ok".into(),
        message: format!("Squash merged {branch}"),
    })
}

pub fn abort_merge(path: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let head = repo.head()?.peel(git2::ObjectType::Commit)?;
    repo.reset(&head, ResetType::Hard, None)?;
    repo.cleanup_state()?;
    super::checkout::restore_filtered(&repo)
}

/// Git accumulates the rewrite pairs in the rebase state directory so a rebase
/// that pauses on conflicts can still report every commit once it finishes. We
/// use the same file, which means libgit2 discards it for us on finish or abort.
fn rewritten_list(repo: &Repository) -> Option<std::path::PathBuf> {
    ["rebase-merge", "rebase-apply"]
        .into_iter()
        .map(|dir| repo.path().join(dir))
        .find(|dir| dir.is_dir())
        .map(|dir| dir.join("rewritten-list"))
}

fn record_rewritten(repo: &Repository, old: git2::Oid, new: git2::Oid) {
    let Some(list) = rewritten_list(repo) else {
        return;
    };
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(list)
    {
        use std::io::Write;
        let _ = file.write_all(super::hooks::rewritten_line(old, new).as_bytes());
    }
}

/// Must be read before `finish`, which takes the state directory with it.
fn take_rewritten(repo: &Repository) -> String {
    rewritten_list(repo)
        .and_then(|list| std::fs::read_to_string(list).ok())
        .unwrap_or_default()
}

const STOPPED_REBASE_STEP: &str = "rebase-merge/bayon-stopped-step";

fn rebase_blocking_paths(repo: &Repository, commit: &git2::Commit<'_>) -> AppResult<Vec<String>> {
    let tree = commit.tree()?;
    let parent = if commit.parent_count() == 0 {
        None
    } else {
        Some(commit.parent(0)?.tree()?)
    };
    let diff = repo.diff_tree_to_tree(parent.as_ref(), Some(&tree), None)?;
    let changed_paths: Vec<_> = diff
        .deltas()
        .filter_map(|delta| delta.new_file().path())
        .collect();
    let mut options = git2::StatusOptions::new();
    options.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut options))?;
    Ok(statuses
        .iter()
        .filter_map(|entry| {
            let name = entry.path()?;
            let path = std::path::Path::new(name);
            changed_paths
                .iter()
                .any(|changed| path.starts_with(changed) || changed.starts_with(path))
                .then(|| name.to_owned())
        })
        .collect())
}

fn stopped_rebase_error(repo: &Repository, oid: git2::Oid, error: git2::Error) -> AppError {
    let id = oid.to_string();
    let Ok(commit) = repo.find_commit(oid) else {
        return AppError::other(format!("Rebase stopped at {}: {error}", &id[..7]));
    };
    let subject = commit.summary().unwrap_or_default();
    let mut message = format!(
        "Rebase stopped at {} {subject}: {}",
        &id[..7],
        error.message()
    );
    if matches!(
        error.class(),
        git2::ErrorClass::Merge | git2::ErrorClass::Checkout
    ) {
        let paths = rebase_blocking_paths(repo, &commit).unwrap_or_default();
        if !paths.is_empty() {
            message.push_str(&format!(". Check local changes to {}", paths.join(", ")));
        }
    }
    AppError::other(message)
}

fn retry_rebase_step<'repo>(
    repo: &'repo Repository,
    mut rebase: git2::Rebase<'repo>,
    stopped: git2::Oid,
) -> AppResult<git2::Rebase<'repo>> {
    let current = rebase.operation_current();
    if let Some(step) = current {
        if rebase.nth(step).is_some_and(|op| op.id() == stopped) {
            // libgit2 writes the one-based msgnum before it applies the step.
            // Move it back one so a reopened rebase retries with its usual safe
            // checkout, conflict stages, and conflict labels.
            drop(rebase);
            let directory = repo.path().join("rebase-merge");
            let mut progress = tempfile::NamedTempFile::new_in(&directory)?;
            use std::io::Write;
            writeln!(progress, "{step}")?;
            progress
                .persist(directory.join("msgnum"))
                .map_err(|e| e.error)?;
            return Ok(repo.open_rebase(None)?);
        }
    }
    // An error can also occur before msgnum is written, for example if the
    // index was locked. In that case the failed step is already next.
    let next = current.map_or(0, |step| step + 1);
    if rebase.nth(next).is_some_and(|op| op.id() == stopped) {
        return Ok(rebase);
    }
    Err(AppError::other(
        "Rebase progress has changed since the step failed. Review the rebase before continuing.",
    ))
}

fn commit_rebase_step(
    repo: &Repository,
    rebase: &mut git2::Rebase<'_>,
    sig: &git2::Signature<'_>,
    old: git2::Oid,
) -> AppResult<()> {
    match rebase.commit(None, sig, None) {
        Ok(new) => record_rewritten(repo, old, new),
        Err(e) if e.code() == git2::ErrorCode::Applied => {}
        Err(e) => return Err(e.into()),
    }
    Ok(())
}

fn finish_rebase(
    repo: &Repository,
    mut rebase: git2::Rebase<'_>,
    sig: &git2::Signature<'_>,
    message: String,
    mut retrying: bool,
) -> AppResult<OpOutcome> {
    let stopped_step = repo.path().join(STOPPED_REBASE_STEP);
    loop {
        let next = rebase.operation_current().map_or(0, |step| step + 1);
        let Some(op) = rebase.next() else {
            break;
        };
        let old = match op {
            Ok(op) => op.id(),
            Err(error) => {
                let Some(op) = rebase.nth(next) else {
                    return Err(error.into());
                };
                let oid = op.id();
                if !retrying {
                    std::fs::write(&stopped_step, oid.to_string())?;
                }
                return Err(stopped_rebase_error(repo, oid, error));
            }
        };
        if retrying {
            std::fs::remove_file(&stopped_step)?;
            retrying = false;
        }
        if repo.index()?.has_conflicts() {
            return Ok(OpOutcome {
                status: "conflicts".into(),
                message: "Rebase paused on conflicts. Resolve them, then continue.".into(),
            });
        }
        commit_rebase_step(repo, &mut rebase, sig, old)?;
    }
    let rewritten = take_rewritten(repo);
    rebase.finish(Some(sig))?;
    super::checkout::restore_filtered(repo)?;
    super::hooks::run_post_rewrite(repo, "rebase", &rewritten);
    Ok(OpOutcome {
        status: "ok".into(),
        message,
    })
}

pub fn rebase(path: &str, upstream: &str) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    let reference = resolve_branch_ref(&repo, upstream)?;
    let upstream_annotated = repo.reference_to_annotated_commit(&reference)?;
    let sig = repo.signature()?;

    let mut opts = git2::RebaseOptions::new();
    let rebase = repo.rebase(None, Some(&upstream_annotated), None, Some(&mut opts))?;
    finish_rebase(
        &repo,
        rebase,
        &sig,
        format!("Rebased onto {upstream}"),
        false,
    )
}

pub fn rebase_continue(path: &str) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    let sig = repo.signature()?;
    let mut rebase = repo.open_rebase(None)?;

    match std::fs::read_to_string(repo.path().join(STOPPED_REBASE_STEP)) {
        Ok(stopped) => {
            let rebase = retry_rebase_step(&repo, rebase, git2::Oid::from_str(stopped.trim())?)?;
            return finish_rebase(&repo, rebase, &sig, "Rebase complete".into(), true);
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.into()),
    }

    if repo.index()?.has_conflicts() {
        return Ok(OpOutcome {
            status: "conflicts".into(),
            message: "Conflicts are still unresolved.".into(),
        });
    }
    // Record the rewrite of the operation whose conflicts the user resolved.
    if let Some(old) = rebase
        .operation_current()
        .and_then(|index| rebase.nth(index))
        .map(|op| op.id())
    {
        commit_rebase_step(&repo, &mut rebase, &sig, old)?;
    }
    finish_rebase(&repo, rebase, &sig, "Rebase complete".into(), false)
}

pub fn rebase_abort(path: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let mut rebase = repo.open_rebase(None)?;
    rebase.abort()?;
    super::checkout::restore_filtered(&repo)
}

const MAX_INTERACTIVE_COMMITS: usize = 500;

/// True when `base` is a strict first-parent ancestor of HEAD and no merge sits between them.
/// Walks parent oids only — the menu uses this before opening the rebase dialog.
pub fn rebase_base_ok(path: &str, base: &str) -> AppResult<bool> {
    let repo = super::repo::open(path)?;
    let Ok(base_oid) = git2::Oid::from_str(base) else {
        return Ok(false);
    };
    let Ok(head_ref) = repo.head() else {
        return Ok(false);
    };
    let Ok(mut current) = head_ref.peel_to_commit() else {
        return Ok(false);
    };
    if current.id() == base_oid {
        return Ok(false);
    }
    for _ in 0..MAX_INTERACTIVE_COMMITS {
        if current.parent_count() != 1 {
            return Ok(false);
        }
        let parent = match current.parent(0) {
            Ok(parent) => parent,
            Err(_) => return Ok(false),
        };
        if parent.id() == base_oid {
            return Ok(true);
        }
        current = parent;
    }
    Ok(false)
}

pub fn rebase_commits(path: &str, base: &str) -> AppResult<Vec<CommitInfo>> {
    let repo = super::repo::open(path)?;
    let base_oid = git2::Oid::from_str(base)?;
    let head = repo.head()?.peel_to_commit()?;
    if head.id() == base_oid {
        return Ok(Vec::new());
    }
    let decorations = std::collections::HashMap::new();
    let head_oid = Some(head.id());
    let mut commits = Vec::new();
    let mut current = head;
    loop {
        if current.parent_count() > 1 {
            return Err(AppError::other(format!(
                "'{}' is a merge commit — interactive rebase across merges isn't supported",
                current.summary().unwrap_or("")
            )));
        }
        commits.push(super::history::commit_info(
            &repo,
            &current,
            &decorations,
            head_oid,
        ));
        if commits.len() > MAX_INTERACTIVE_COMMITS {
            return Err(AppError::other(
                "the rebase range is too large — pick a closer base commit",
            ));
        }
        let parent = current.parent(0).map_err(|_| {
            AppError::other("the selected base is not a first-parent ancestor of HEAD")
        })?;
        if parent.id() == base_oid {
            break;
        }
        current = parent;
    }
    Ok(commits)
}

pub(crate) fn ensure_tracked_clean(repo: &Repository) -> AppResult<()> {
    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(false).include_ignored(false);
    let statuses = repo.statuses(Some(&mut opts))?;
    if !statuses.is_empty() {
        return Err(AppError::other(
            "working tree has uncommitted changes — commit or stash them first",
        ));
    }
    Ok(())
}

pub fn rebase_interactive(path: &str, base: &str, todo: &[RebaseTodoEntry]) -> AppResult<String> {
    let repo = super::repo::open(path)?;
    let sig = super::commit::default_signature(&repo)?;
    ensure_tracked_clean(&repo)?;

    let range = rebase_commits(path, base)?;
    let allowed: std::collections::HashSet<&str> = range.iter().map(|c| c.oid.as_str()).collect();
    let mut seen = std::collections::HashSet::new();
    for entry in todo {
        if !allowed.contains(entry.oid.as_str()) {
            return Err(AppError::other(
                "the rebase plan contains a commit outside the rebase range",
            ));
        }
        if !seen.insert(entry.oid.as_str()) {
            return Err(AppError::other("the rebase plan lists a commit twice"));
        }
        if !matches!(
            entry.action.as_str(),
            "pick" | "reword" | "squash" | "fixup" | "drop"
        ) {
            return Err(AppError::other(format!(
                "unknown rebase action: {}",
                entry.action
            )));
        }
    }

    let base_commit = repo.find_commit(git2::Oid::from_str(base)?)?;
    let mut parent = base_commit;
    let mut built_any = false;
    let mut rewritten = String::new();
    for entry in todo {
        if entry.action == "drop" {
            continue;
        }
        let commit = repo.find_commit(git2::Oid::from_str(&entry.oid)?)?;
        let mut index = repo.cherrypick_commit(&commit, &parent, 0, None)?;
        if index.has_conflicts() {
            return Err(AppError::Conflict(format!(
                "'{}' would conflict at this position — reorder or drop it (nothing was changed)",
                commit.summary().unwrap_or("")
            )));
        }
        let tree = repo.find_tree(index.write_tree_to(&repo)?)?;
        let squashing = matches!(entry.action.as_str(), "squash" | "fixup");
        if squashing {
            if !built_any {
                return Err(AppError::other(
                    "cannot squash the first commit — there is no earlier commit to fold it into",
                ));
            }
            let message = if entry.action == "fixup" {
                parent.message().unwrap_or("").to_string()
            } else {
                match entry.message.as_deref().map(str::trim) {
                    Some(m) if !m.is_empty() => m.to_string(),
                    _ => format!(
                        "{}\n\n{}",
                        parent.message().unwrap_or("").trim_end(),
                        commit.message().unwrap_or("")
                    ),
                }
            };
            let grandparents: Vec<git2::Commit> = parent.parents().collect();
            let parent_refs: Vec<&git2::Commit> = grandparents.iter().collect();
            let oid = repo.commit(None, &parent.author(), &sig, &message, &tree, &parent_refs)?;
            rewritten.push_str(&super::hooks::rewritten_line(commit.id(), oid));
            parent = repo.find_commit(oid)?;
        } else {
            let message = match entry.message.as_deref().map(str::trim) {
                Some(m) if entry.action == "reword" && !m.is_empty() => m.to_string(),
                _ => commit.message().unwrap_or("").to_string(),
            };
            let oid = repo.commit(None, &commit.author(), &sig, &message, &tree, &[&parent])?;
            rewritten.push_str(&super::hooks::rewritten_line(commit.id(), oid));
            parent = repo.find_commit(oid)?;
            built_any = true;
        }
    }

    repo.reset(parent.as_object(), ResetType::Hard, None)?;
    super::checkout::restore_filtered(&repo)?;
    super::hooks::run_post_rewrite(&repo, "rebase", &rewritten);
    Ok(parent.id().to_string())
}

pub fn cherry_pick(path: &str, oid: &str, record_origin: bool) -> AppResult<OpOutcome> {
    super::operation::cherry_pick(path, &[oid.to_string()], record_origin)
}

pub fn cherry_pick_many(path: &str, oids: &[String], record_origin: bool) -> AppResult<OpOutcome> {
    super::operation::cherry_pick(path, oids, record_origin)
}

pub fn reset(path: &str, oid: &str, mode: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let obj = repo.find_object(git2::Oid::from_str(oid)?, None)?;
    let kind = match mode {
        "soft" => ResetType::Soft,
        "mixed" => ResetType::Mixed,
        "hard" => ResetType::Hard,
        "keep" => {
            let head = repo.head()?.peel_to_commit()?;
            let target = obj.peel_to_commit()?;

            let mut opts = git2::StatusOptions::new();
            opts.include_untracked(false).include_ignored(false);
            let statuses = repo.statuses(Some(&mut opts))?;

            for entry in statuses.iter() {
                let status = entry.status();
                if status.is_wt_modified() || status.is_wt_deleted() {
                    let path = entry.path().unwrap_or("");
                    let head_entry = head.tree()?.get_path(std::path::Path::new(path)).ok();
                    let target_entry = target.tree()?.get_path(std::path::Path::new(path)).ok();

                    if head_entry.map(|e| e.id()) != target_entry.map(|e| e.id()) {
                        return Err(AppError::other(format!(
                            "Cannot reset --keep: local changes to '{}' would be overwritten",
                            path
                        )));
                    }
                }
            }

            let head_tree = head.tree()?;
            let target_tree = target.tree()?;
            let mut paths = Vec::new();
            let diff = repo.diff_tree_to_tree(Some(&head_tree), Some(&target_tree), None)?;
            diff.foreach(
                &mut |delta, _| {
                    if let Some(path) = delta.new_file().path().or_else(|| delta.old_file().path())
                    {
                        paths.push(path.to_path_buf());
                    }
                    true
                },
                None,
                None,
                None,
            )?;

            repo.reset(&obj, ResetType::Mixed, None)?;
            let workdir = repo
                .workdir()
                .ok_or_else(|| AppError::other("repository has no working directory"))?;
            let mut checkout = CheckoutBuilder::new();
            checkout.force();
            for path in &paths {
                let target_has = target_tree.get_path(path).is_ok();
                if target_has {
                    checkout.path(path);
                } else {
                    let abs = workdir.join(path);
                    if abs.is_file() || abs.is_symlink() {
                        let _ = std::fs::remove_file(&abs);
                    } else if abs.is_dir() {
                        let _ = std::fs::remove_dir_all(&abs);
                    }
                }
            }
            if paths.iter().any(|path| target_tree.get_path(path).is_ok()) {
                repo.checkout_tree(&obj, Some(&mut checkout))?;
            }
            return super::checkout::restore_filtered(&repo);
        }
        _ => return Err(AppError::other(format!("unknown reset mode: {mode}"))),
    };
    repo.reset(&obj, kind, None)?;
    if matches!(kind, ResetType::Hard) {
        super::checkout::restore_filtered(&repo)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::checkout_destination;

    #[test]
    fn checkout_destination_reads_the_to_side() {
        assert_eq!(
            checkout_destination("checkout: moving from main to feature/x"),
            Some("feature/x")
        );
        assert_eq!(
            checkout_destination("checkout: moving from a to b to c"),
            Some("c")
        );
        assert_eq!(checkout_destination("commit: foo"), None);
        assert_eq!(checkout_destination("checkout: moving from main"), None);
    }
}
