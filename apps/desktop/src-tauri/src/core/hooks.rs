use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use git2::Repository;

use crate::error::{AppError, AppResult};

/// Where git would look. `core.hooksPath` is not an exotic setting — husky and
/// lefthook both point git at a tracked directory, so a client that only reads
/// `.git/hooks` runs nothing at all in most JavaScript repositories, this one
/// included.
fn hooks_dir(repo: &Repository) -> PathBuf {
    let configured = repo
        .config()
        .ok()
        .and_then(|config| config.get_path("core.hooksPath").ok());
    match configured {
        // git resolves a relative path from the top of the working tree, not
        // from the git dir and not from wherever the process happens to be.
        Some(path) if path.is_relative() => match repo.workdir() {
            Some(workdir) => workdir.join(path),
            None => repo.path().join(path),
        },
        Some(path) => path,
        None => repo.path().join("hooks"),
    }
}

fn hook_path(repo: &Repository, name: &str) -> Option<PathBuf> {
    let hook = hooks_dir(repo).join(name);
    if hook.exists() && is_executable(&hook) {
        Some(hook)
    } else {
        None
    }
}

#[cfg(unix)]
fn is_executable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.metadata()
        .ok()
        .map(|m| m.permissions().mode() & 0o111 != 0)
        .unwrap_or(false)
}

#[cfg(not(unix))]
fn is_executable(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| matches!(e, "exe" | "bat" | "cmd"))
        .unwrap_or(false)
        || !path.extension().is_some()
}

/// Hooks that can veto the work ahead of them: a non-zero exit is the whole
/// point, so it becomes the error the user sees.
fn run_gate(repo: &Repository, name: &str, args: &[&OsStr]) -> AppResult<()> {
    let Some(hook) = hook_path(repo, name) else {
        return Ok(());
    };
    let workdir = repo
        .workdir()
        .ok_or_else(|| AppError::other(format!("cannot run {name} in a bare repository")))?;
    let output = crate::proc::hidden(&hook)
        .args(args)
        .current_dir(workdir)
        .env("GIT_INDEX_FILE", repo.path().join("index"))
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
    if let Some(hook) = hook_path(repo, "pre-push") {
        let workdir = repo
            .workdir()
            .ok_or_else(|| AppError::other("cannot run pre-push in a bare repository"))?;

        let stdin_content = refspecs
            .iter()
            .filter_map(|spec| {
                if spec.starts_with(':') {
                    return None;
                }
                let parts: Vec<&str> = spec.trim_start_matches('+').split(':').collect();
                if parts.len() == 2 {
                    let local_ref = parts[0];
                    let remote_ref = parts[1];
                    if let Ok(local_obj) = repo.revparse_single(local_ref) {
                        let local_sha = local_obj.id();
                        let remote_sha = repo
                            .find_reference(remote_ref)
                            .ok()
                            .and_then(|r| r.target())
                            .unwrap_or_else(git2::Oid::zero);
                        return Some(format!(
                            "{} {} {} {}\n",
                            local_ref, local_sha, remote_ref, remote_sha
                        ));
                    }
                }
                None
            })
            .collect::<String>();

        let mut child = crate::proc::hidden(&hook)
            .args([remote_name, remote_url])
            .current_dir(workdir)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .map_err(|e| AppError::other(format!("could not run pre-push hook: {e}")))?;

        if let Some(mut stdin) = child.stdin.take() {
            use std::io::Write;
            let _ = stdin.write_all(stdin_content.as_bytes());
        }

        let output = child
            .wait_with_output()
            .map_err(|e| AppError::other(format!("pre-push hook failed: {e}")))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(AppError::other(format!(
                "pre-push hook failed:\n{}",
                stderr.trim()
            )));
        }
    }
    Ok(())
}

/// Hooks git fires once the work is already done. Git ignores their exit code
/// and so do we — there is nothing left to abort.
fn run_after(repo: &Repository, name: &str, args: &[&str]) {
    let (Some(hook), Some(workdir)) = (hook_path(repo, name), repo.workdir()) else {
        return;
    };
    let _ = crate::proc::hidden(&hook)
        .args(args)
        .current_dir(workdir)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();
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
            &previous.to_string(),
            &new.to_string(),
            if branch_switch { "1" } else { "0" },
        ],
    );
}

pub fn run_post_commit(repo: &Repository) {
    run_after(repo, "post-commit", &[]);
}

pub fn run_post_merge(repo: &Repository, squash: bool) {
    run_after(repo, "post-merge", &[if squash { "1" } else { "0" }]);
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
    let (Some(hook), Some(workdir)) = (hook_path(repo, "post-rewrite"), repo.workdir()) else {
        return;
    };
    let Ok(mut child) = crate::proc::hidden(&hook)
        .arg(reason)
        .current_dir(workdir)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
    else {
        return;
    };
    if let Some(mut stdin) = child.stdin.take() {
        use std::io::Write;
        let _ = stdin.write_all(rewritten.as_bytes());
    }
    let _ = child.wait();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn executable_check_requires_exec_bit_on_unix() {
        let temp = std::env::temp_dir().join("hook-test");
        std::fs::write(&temp, "#!/bin/sh\necho test").ok();
        assert!(!is_executable(&temp));
        std::fs::remove_file(&temp).ok();
    }

    #[cfg(windows)]
    #[test]
    fn executable_check_recognizes_windows_extensions() {
        assert!(is_executable(Path::new("hook.exe")));
        assert!(is_executable(Path::new("hook.bat")));
        assert!(is_executable(Path::new("hook.cmd")));
        assert!(!is_executable(Path::new("hook.txt")));
    }
}
