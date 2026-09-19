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

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;

use git2::Repository;

use crate::error::{AppError, AppResult};

/// `--ignore-missing` is load-bearing: without it a repository with no such
/// hook exits 1, which we would read as the hook having vetoed the operation.
fn hook_command(
    repo: &Repository,
    name: &str,
    args: &[&OsStr],
    stdin: Option<&StdinFile>,
) -> AppResult<Command> {
    let workdir = repo
        .workdir()
        .ok_or_else(|| AppError::other(format!("cannot run {name} in a bare repository")))?;

    let to_stdin = stdin.map(StdinFile::arg);
    let mut git: Vec<&OsStr> = vec![
        OsStr::new("git"),
        OsStr::new("hook"),
        OsStr::new("run"),
        OsStr::new("--ignore-missing"),
    ];
    if let Some(arg) = &to_stdin {
        git.push(arg);
    }
    git.push(OsStr::new(name));
    if !args.is_empty() {
        git.push(OsStr::new("--"));
        git.extend_from_slice(args);
    }

    let mut command = launcher(&git);
    command
        .current_dir(workdir)
        .env("GIT_TERMINAL_PROMPT", "0")
        // So a hook that stages something writes to the index this operation
        // is building — the linked worktree case, where it is not .git/index.
        .env("GIT_INDEX_FILE", repo.path().join("index"))
        // The same courtesy `GITHUB_DESKTOP` extends: a hook can tell it was
        // not run from a terminal.
        .env("ANGKORGIT", "1");
    Ok(command)
}

/// Hooks run under the user's login shell, because a GUI process does not
/// inherit one. Launched from the Dock we get launchd's environment, whose
/// PATH has no node, no npx and no version manager — husky's hooks would be
/// found and then fail on their first line. Windows GUI processes are handed
/// the user's PATH by the system and need none of this.
#[cfg(unix)]
fn launcher(argv: &[&OsStr]) -> Command {
    let shell = std::env::var_os("SHELL").unwrap_or_else(|| OsString::from("/bin/sh"));
    let mut command = crate::proc::hidden(shell);
    // Interactive as well as login: PATH is as likely to be set in .zshrc as
    // in .zprofile, and version managers install themselves into the former.
    command.arg("-ilc").arg(shell_script(argv));
    command
}

#[cfg(not(unix))]
fn launcher(argv: &[&OsStr]) -> Command {
    let mut command = crate::proc::hidden(argv[0]);
    command.args(&argv[1..]);
    command
}

/// Single quotes with `'\''` for an embedded quote — the one escaping bash,
/// zsh, dash and fish all agree on. Bytes rather than text, so a path that is
/// not valid UTF-8 survives.
#[cfg(unix)]
fn shell_script(argv: &[&OsStr]) -> OsString {
    use std::os::unix::ffi::{OsStrExt, OsStringExt};

    let mut script = b"exec".to_vec();
    for arg in argv {
        script.push(b' ');
        script.push(b'\'');
        for &byte in arg.as_bytes() {
            match byte {
                b'\'' => script.extend_from_slice(b"'\\''"),
                _ => script.push(byte),
            }
        }
        script.push(b'\'');
    }
    OsString::from_vec(script)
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

    fn arg(&self) -> OsString {
        let mut arg = OsString::from("--to-stdin=");
        arg.push(&self.0);
        arg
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
    let output = hook_command(repo, name, args, None)?
        .output()
        .map_err(|e| AppError::other(format!("could not run {name} hook: {e}")))?;
    if !output.status.success() {
        return Err(failed(name, &output.stderr));
    }
    Ok(())
}

/// Hooks git fires once the work is already done. Git ignores their exit code
/// and so do we — there is nothing left to abort.
fn run_after(repo: &Repository, name: &str, args: &[&OsStr]) {
    let Ok(mut command) = hook_command(repo, name, args, None) else {
        return;
    };
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}

/// A hook that exits non-zero has usually said no, and its own output is the
/// explanation. The exception is a git too old to have the `hook` subcommand,
/// where the failure is ours and saying "the hook failed" would send the user
/// looking in the wrong place.
fn failed(name: &str, stderr: &[u8]) -> AppError {
    if let Some(problem) = unusable_git() {
        return AppError::other(problem);
    }
    AppError::Hook {
        hook: name.to_string(),
        output: String::from_utf8_lossy(stderr).trim().to_string(),
    }
}

/// Only ever consulted after something already went wrong, so the probe costs
/// nothing on the path that matters.
fn unusable_git() -> Option<String> {
    static VERSION: OnceLock<Option<(u32, u32)>> = OnceLock::new();
    let version = *VERSION.get_or_init(|| {
        let output = crate::proc::git().arg("--version").output().ok()?;
        parse_version(&String::from_utf8_lossy(&output.stdout))
    });
    match version {
        None => Some("git was not found. AngKorGit needs git 2.36 or newer on PATH to run repository hooks.".into()),
        Some((major, minor)) if (major, minor) < (2, 36) => Some(format!(
            "git {major}.{minor} cannot run repository hooks. AngKorGit needs 2.36 or newer, which is where `git hook run` was added."
        )),
        Some(_) => None,
    }
}

fn parse_version(reported: &str) -> Option<(u32, u32)> {
    let rest = reported.trim().strip_prefix("git version ")?;
    let mut parts = rest.split(['.', '-', ' ']);
    Some((parts.next()?.parse().ok()?, parts.next()?.parse().ok()?))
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
    let output = hook_command(
        repo,
        "pre-push",
        &[OsStr::new(remote_name), OsStr::new(remote_url)],
        Some(&stdin),
    )?
    .output()
    .map_err(|e| AppError::other(format!("could not run pre-push hook: {e}")))?;
    if !output.status.success() {
        return Err(failed("pre-push", &output.stderr));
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
    let Ok(stdin) = StdinFile::new(repo, "post-rewrite", rewritten) else {
        return;
    };
    let Ok(mut command) = hook_command(repo, "post-rewrite", &[OsStr::new(reason)], Some(&stdin))
    else {
        return;
    };
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn quoting_survives_a_trip_through_the_shell() {
        // Everything a path or a remote URL could plausibly carry.
        let nasty = "it's $HOME `whoami` \"q\" ;rm -rf /|& \\ *";
        let script = shell_script(&[OsStr::new("printf"), OsStr::new("%s"), OsStr::new(nasty)]);

        let output = Command::new("/bin/sh")
            .arg("-c")
            .arg(&script)
            .output()
            .expect("/bin/sh");

        assert_eq!(String::from_utf8_lossy(&output.stdout), nasty);
    }

    #[test]
    fn version_parses_what_git_actually_prints() {
        assert_eq!(parse_version("git version 2.55.0\n"), Some((2, 55)));
        // Apple ships its own suffix, Git for Windows its own shape.
        assert_eq!(
            parse_version("git version 2.39.5 (Apple Git-154)"),
            Some((2, 39))
        );
        assert_eq!(parse_version("git version 2.36.0.windows.1"), Some((2, 36)));
        assert_eq!(parse_version("not git at all"), None);
    }
}
