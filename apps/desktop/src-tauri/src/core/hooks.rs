//! Client-side hooks, all of them through `git hook run`.
//!
//! Spawning `.git/hooks/<name>` ourselves meant owning rules git already has:
//! `core.hooksPath` (husky and lefthook both move the directory), the
//! executable bit, and the advice git prints when it skips a hook. The one
//! that cannot be owned is Windows, where a `#!/bin/sh` hook — which is nearly
//! all of them — has no shebang handling and cannot be launched as a process
//! at all. Git for Windows runs it under its own sh; delegating is the only
//! correct answer there, so we delegate everywhere.
//!
//! Needs git 2.36 for the `hook` subcommand.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use git2::Repository;

use crate::error::{AppError, AppResult};

/// `--ignore-missing` is load-bearing: without it a repository with no such
/// hook exits 1, which we would read as the hook having vetoed the operation.
fn hook_command(repo: &Repository, name: &str) -> AppResult<Command> {
    let workdir = repo
        .workdir()
        .ok_or_else(|| AppError::other(format!("cannot run {name} in a bare repository")))?;
    // The one git call that does not go through `proc::git()`: its locale pin
    // would reach the user's own scripts, and their output is shown to them
    // rather than parsed by us.
    let mut command = crate::proc::hidden("git");
    command
        .args(["hook", "run", "--ignore-missing"])
        .env("GIT_TERMINAL_PROMPT", "0")
        .current_dir(workdir)
        // So a hook that stages something writes to the index this operation
        // is building — the linked worktree case, where it is not .git/index.
        .env("GIT_INDEX_FILE", repo.path().join("index"));
    Ok(command)
}

fn with_args(command: &mut Command, name: &str, args: &[&OsStr]) {
    command.arg(name);
    if !args.is_empty() {
        command.arg("--").args(args);
    }
}

/// `--to-stdin` takes a path rather than a pipe, so a hook body has to land on
/// disk first. It goes in the git dir, next to the scratch files git itself
/// keeps there, and is removed either way.
struct StdinFile(PathBuf);

impl StdinFile {
    fn new(repo: &Repository, name: &str, body: &str) -> AppResult<Self> {
        let path = repo
            .path()
            .join(format!("angkorgit-{name}-{}.stdin", std::process::id()));
        std::fs::write(&path, body)?;
        Ok(Self(path))
    }

    fn arg(&self) -> String {
        format!("--to-stdin={}", self.0.display())
    }
}

impl Drop for StdinFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Hooks that can veto the work ahead of them: a non-zero exit is the whole
/// point, so it becomes the error the user sees.
fn run_gate(repo: &Repository, name: &str, args: &[&OsStr]) -> AppResult<()> {
    let mut command = hook_command(repo, name)?;
    with_args(&mut command, name, args);
    let output = command
        .output()
        .map_err(|e| AppError::other(format!("could not run {name} hook: {e}")))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(AppError::other(format!(
            "{name} hook failed:\n{}",
            stderr.trim()
        )));
    }
    Ok(())
}

/// Hooks git fires once the work is already done. Git ignores their exit code
/// and so do we — there is nothing left to abort.
fn run_after(repo: &Repository, name: &str, args: &[&OsStr]) {
    let Ok(mut command) = hook_command(repo, name) else {
        return;
    };
    with_args(&mut command, name, args);
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}

pub fn run_pre_commit(repo: &Repository) -> AppResult<()> {
    run_gate(repo, "pre-commit", &[])
}

/// What git runs in place of `pre-commit` when the commit being created is a
/// merge. A repository whose `pre-commit` lints staged files does not expect it
/// on a merge, which is why git splits them.
pub fn run_pre_merge_commit(repo: &Repository) -> AppResult<()> {
    run_gate(repo, "pre-merge-commit", &[])
}

/// Runs before the message is final, so a hook can rewrite the file in place —
/// ticket prefixes and commit templates work this way. `source` is git's second
/// argument: `message` for one we were handed, `merge`, or `commit` when
/// amending, in which case `sha` is the commit being replaced.
pub fn run_prepare_commit_msg(
    repo: &Repository,
    message_file: &Path,
    source: &str,
    sha: Option<&str>,
) -> AppResult<()> {
    let mut args: Vec<&OsStr> = vec![message_file.as_os_str(), OsStr::new(source)];
    if let Some(sha) = sha {
        args.push(OsStr::new(sha));
    }
    run_gate(repo, "prepare-commit-msg", &args)
}

pub fn run_commit_msg(repo: &Repository, message_file: &Path) -> AppResult<()> {
    run_gate(repo, "commit-msg", &[message_file.as_os_str()])
}

pub fn run_pre_push(
    repo: &Repository,
    remote_name: &str,
    remote_url: &str,
    refspecs: &[String],
) -> AppResult<()> {
    let body = refspecs
        .iter()
        .filter_map(|spec| {
            if spec.starts_with(':') {
                return None;
            }
            let parts: Vec<&str> = spec.trim_start_matches('+').split(':').collect();
            let [local_ref, remote_ref] = parts[..] else {
                return None;
            };
            let local_sha = repo.revparse_single(local_ref).ok()?.id();
            let remote_sha = repo
                .find_reference(remote_ref)
                .ok()
                .and_then(|r| r.target())
                .unwrap_or_else(git2::Oid::zero);
            Some(format!(
                "{local_ref} {local_sha} {remote_ref} {remote_sha}\n"
            ))
        })
        .collect::<String>();

    let stdin = StdinFile::new(repo, "pre-push", &body)?;
    let mut command = hook_command(repo, "pre-push")?;
    command.arg(stdin.arg());
    with_args(
        &mut command,
        "pre-push",
        &[OsStr::new(remote_name), OsStr::new(remote_url)],
    );
    let output = command
        .output()
        .map_err(|e| AppError::other(format!("could not run pre-push hook: {e}")))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(AppError::other(format!(
            "pre-push hook failed:\n{}",
            stderr.trim()
        )));
    }
    Ok(())
}

pub fn run_post_checkout(
    repo: &Repository,
    previous: git2::Oid,
    new: git2::Oid,
    branch_switch: bool,
) {
    run_after(
        repo,
        "post-checkout",
        &[
            OsStr::new(&previous.to_string()),
            OsStr::new(&new.to_string()),
            OsStr::new(if branch_switch { "1" } else { "0" }),
        ],
    );
}

pub fn run_post_commit(repo: &Repository) {
    run_after(repo, "post-commit", &[]);
}

pub fn run_post_merge(repo: &Repository, squash: bool) {
    run_after(
        repo,
        "post-merge",
        &[OsStr::new(if squash { "1" } else { "0" })],
    );
}

/// One `<old> <new>` line per commit that was replaced, in the order they were
/// rewritten. This is the body `post-rewrite` reads from stdin.
pub fn rewritten_line(old: git2::Oid, new: git2::Oid) -> String {
    format!("{old} {new}\n")
}

/// `reason` is `amend` or `rebase`. Like the other after-the-fact hooks its
/// exit code is ignored, and an empty rewrite list means git would not run it.
pub fn run_post_rewrite(repo: &Repository, reason: &str, rewritten: &str) {
    if rewritten.trim().is_empty() {
        return;
    }
    let (Ok(stdin), Ok(mut command)) = (
        StdinFile::new(repo, "post-rewrite", rewritten),
        hook_command(repo, "post-rewrite"),
    ) else {
        return;
    };
    command.arg(stdin.arg());
    with_args(&mut command, "post-rewrite", &[OsStr::new(reason)]);
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}
