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
use std::io::{Read, Seek, SeekFrom};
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

const POST_HOOK_OUTPUT_LIMIT: u64 = 64 * 1024;

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PostHookWarning {
    pub repo_path: String,
    pub hook: String,
    pub message: String,
    pub output: String,
}

type WarningReporter = Box<dyn Fn(PostHookWarning) + Send + Sync>;
static POST_HOOK_WARNING_REPORTER: OnceLock<WarningReporter> = OnceLock::new();

pub fn set_post_hook_warning_reporter(reporter: impl Fn(PostHookWarning) + Send + Sync + 'static) {
    let _ = POST_HOOK_WARNING_REPORTER.set(Box::new(reporter));
}

fn report_post_hook_warning(repo: &Repository, name: &str, message: String, output: String) {
    if let Some(report) = POST_HOOK_WARNING_REPORTER.get() {
        report(PostHookWarning {
            repo_path: repo
                .workdir()
                .unwrap_or_else(|| repo.path())
                .to_string_lossy()
                .into_owned(),
            hook: name.to_owned(),
            message,
            output,
        });
    }
}

fn read_post_hook_output(file: &tempfile::NamedTempFile) -> std::io::Result<String> {
    // Reopen with a separate cursor. A child started by the hook may still have
    // the original file open for writing after git hook run has exited.
    let mut reader = file.reopen()?;
    let length = reader.metadata()?.len();
    let start = length.saturating_sub(POST_HOOK_OUTPUT_LIMIT);
    reader.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    reader.take(length - start).read_to_end(&mut bytes)?;

    let mut output = String::new();
    if start > 0 {
        output.push_str("[Earlier hook output truncated]\n");
    }
    output.push_str(&String::from_utf8_lossy(&bytes));
    Ok(output)
}

fn capture_post_hook(command: &mut Command) -> std::io::Result<tempfile::NamedTempFile> {
    // A file captures both streams without waiting for background children
    // to close a pipe. Both streams use the same underlying file position.
    let file = tempfile::NamedTempFile::new()?;
    let stdout = file.as_file().try_clone()?;
    let stderr = file.as_file().try_clone()?;
    command
        .stdout(Stdio::from(stdout))
        .stderr(Stdio::from(stderr));
    Ok(file)
}

/// Post hooks run after Git changed the repository. Their failures are reported
/// independently of the result returned by the enclosing Git operation.
fn run_after(repo: &Repository, name: &str, args: &[&OsStr], stdin: Option<&StdinFile>) {
    let result = (|| -> AppResult<()> {
        let mut command = hook_command(repo, name, args, stdin)?;
        let capture = capture_post_hook(&mut command);
        if capture.is_err() {
            command.stdout(Stdio::null()).stderr(Stdio::null());
        }
        let status = command.stdin(Stdio::null()).status()?;
        if !status.success() {
            let message = unusable_git().unwrap_or_else(|| {
                status.code().map_or_else(
                    || "The hook was terminated.".into(),
                    |code| format!("The hook exited with status {code}."),
                )
            });
            let output = capture
                .and_then(|file| read_post_hook_output(&file))
                .unwrap_or_else(|error| format!("Could not capture hook output: {error}"));
            report_post_hook_warning(repo, name, message, output);
        }
        Ok(())
    })();
    if let Err(error) = result {
        report_post_hook_warning(
            repo,
            name,
            format!("Could not run the hook: {error}"),
            String::new(),
        );
    }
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

/// The git that `git hook run` actually resolves, cached for the process.
///
/// Version checks used to call `proc::git()`, which sees the app's PATH. On
/// macOS a Dock launch does not have Homebrew there, so the check said git
/// was missing while the login-shell hook launcher would have found it.
/// Settings and this check share one probe so they cannot disagree.
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitInstall {
    pub path: Option<String>,
    /// The `git version …` line, when one was parsed.
    pub version: Option<String>,
    /// Set when git is missing or older than 2.36. `None` means hooks can run.
    pub message: Option<String>,
    pub lfs_path: Option<String>,
    pub ssh_path: Option<String>,
    pub cli_path: Option<String>,
}

static GIT_CACHE: std::sync::Mutex<Option<GitInstall>> = std::sync::Mutex::new(None);

pub fn git_install() -> GitInstall {
    // A new Settings check also refreshes the result used by hooks.
    let install = probe_git();
    *GIT_CACHE.lock().unwrap_or_else(|e| e.into_inner()) = Some(install.clone());
    install
}

fn unusable_git() -> Option<String> {
    let cached = GIT_CACHE.lock().unwrap_or_else(|e| e.into_inner()).clone();
    cached.unwrap_or_else(git_install).message
}

fn usability(version: Option<(u32, u32)>) -> Option<String> {
    match version {
        None => Some("git was not found. Bayon needs git 2.36 or newer on PATH to run repository hooks.".into()),
        Some((major, minor)) if (major, minor) < (2, 36) => Some(format!(
            "git {major}.{minor} cannot run repository hooks. Bayon needs 2.36 or newer, which is where `git hook run` was added."
        )),
        Some(_) => None,
    }
}

/// One login-shell spawn on Unix, so the path and `git --version` see the same
/// PATH the hook launcher does. Windows uses the process PATH `where` and
/// `git` already share.
fn probe_git() -> GitInstall {
    let (path, reported) = probe_output();
    let version = reported
        .as_deref()
        .and_then(version_line)
        .map(str::to_string);
    let parsed = version.as_deref().and_then(parse_version);
    GitInstall {
        path,
        version,
        message: usability(parsed),
        lfs_path: marker(reported.as_deref().unwrap_or_default(), "BAYON_LFS:"),
        ssh_path: marker(reported.as_deref().unwrap_or_default(), "BAYON_SSH:"),
        cli_path: marker(reported.as_deref().unwrap_or_default(), "BAYON_CLI:"),
    }
}

#[cfg(unix)]
fn probe_output() -> (Option<String>, Option<String>) {
    let shell = std::env::var_os("SHELL").unwrap_or_else(|| OsString::from("/bin/sh"));
    let name = Path::new(&shell)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    // Do not execute optional tools or contact a remote during onboarding.
    let mut script = String::new();
    let prefix = if name == "fish" { "" } else { "$" };
    for (label, tool) in [
        ("GIT", "git"),
        ("LFS", "git-lfs"),
        ("SSH", "ssh"),
        ("CLI", "bayon"),
    ] {
        script.push_str(&format!("echo BAYON_{label}:{prefix}(command -v {tool})\n"));
    }
    script.push_str("exec git --version");
    let output = crate::proc::hidden(shell)
        .arg("-ilc")
        .arg(script)
        .env("LC_ALL", "C")
        .env("LANG", "C")
        .env("GIT_TERMINAL_PROMPT", "0")
        .output();
    let Ok(output) = output else {
        return (None, None);
    };
    let text = String::from_utf8_lossy(&output.stdout).to_string();
    (pick_marked_path(&text), Some(text))
}

#[cfg(not(unix))]
fn probe_output() -> (Option<String>, Option<String>) {
    let path = crate::proc::hidden("where")
        .arg("git")
        .output()
        .ok()
        .and_then(|output| {
            String::from_utf8_lossy(&output.stdout)
                .lines()
                .map(str::trim)
                .find(|line| !line.is_empty())
                .map(str::to_string)
        });
    let reported = launcher(&[OsStr::new("git"), OsStr::new("--version")])
        .env("LC_ALL", "C")
        .env("LANG", "C")
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .ok()
        .map(|output| String::from_utf8_lossy(&output.stdout).to_string());
    (path, reported)
}

fn pick_marked_path(stdout: &str) -> Option<String> {
    marker(stdout, "BAYON_GIT:")
}

fn marker(stdout: &str, prefix: &str) -> Option<String> {
    let line = stdout
        .lines()
        .map(str::trim)
        .find(|line| line.starts_with(prefix))?;
    let path = line.trim_start_matches(prefix).trim();
    if path.is_empty() {
        None
    } else {
        Some(path.to_string())
    }
}

fn version_line(stdout: &str) -> Option<&str> {
    stdout
        .lines()
        .map(str::trim)
        .find(|line| line.starts_with("git version "))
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
        None,
    );
}

pub fn run_post_commit(repo: &Repository) {
    if let Ok(mut command) = hook_command(repo, "post-commit", &[], None) {
        let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
    }
}

pub fn run_post_merge(repo: &Repository, squash: bool) {
    run_after(
        repo,
        "post-merge",
        &[OsStr::new(if squash { "1" } else { "0" })],
        None,
    );
}

/// One `<old> <new>` line per commit that was replaced, in the order they were
/// rewritten. This is the body `post-rewrite` reads from stdin.
pub fn rewritten_line(old: git2::Oid, new: git2::Oid) -> String {
    format!("{old} {new}\n")
}

/// `reason` is `amend` or `rebase`. Git skips the hook for an empty rewrite list.
pub fn run_post_rewrite(repo: &Repository, reason: &str, rewritten: &str) {
    if rewritten.trim().is_empty() {
        return;
    }
    match StdinFile::new(repo, "post-rewrite", rewritten) {
        Ok(stdin) => run_after(repo, "post-rewrite", &[OsStr::new(reason)], Some(&stdin)),
        Err(error) => report_post_hook_warning(
            repo,
            "post-rewrite",
            format!("Could not prepare the hook input: {error}"),
            String::new(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn post_hook_output_keeps_the_tail_and_reports_truncation() {
        use std::io::Write;
        let mut capture = tempfile::NamedTempFile::new().unwrap();
        capture.write_all(b"discarded start\n").unwrap();
        capture
            .write_all(&vec![b'x'; POST_HOOK_OUTPUT_LIMIT as usize])
            .unwrap();
        capture.write_all(b"last diagnostic\n").unwrap();
        let output = read_post_hook_output(&capture).unwrap();
        assert!(output.starts_with("[Earlier hook output truncated]\n"));
        assert!(output.ends_with("last diagnostic\n"));
        assert!(!output.contains("discarded start"));
    }

    #[cfg(unix)]
    #[test]
    fn quoting_survives_a_trip_through_the_shell() {
        // Everything a path or a remote URL could plausibly carry.
        let nasty = "it's $HOME `whoami` \"q\" ;rm -rf /|& \\ *";
        let script = shell_script(&[OsStr::new("printf"), OsStr::new("%s"), OsStr::new(nasty)]);

        let output = crate::proc::hidden("/bin/sh")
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

    #[test]
    fn missing_and_old_git_keep_their_sentences() {
        assert_eq!(
            usability(None).as_deref(),
            Some(
                "git was not found. Bayon needs git 2.36 or newer on PATH to run repository hooks."
            )
        );
        assert_eq!(
            usability(Some((2, 30))).as_deref(),
            Some(
                "git 2.30 cannot run repository hooks. Bayon needs 2.36 or newer, which is where `git hook run` was added."
            )
        );
        assert_eq!(usability(Some((2, 36))), None);
        assert_eq!(usability(Some((2, 39))), None);
    }

    #[test]
    fn marked_path_ignores_shell_chatter() {
        assert_eq!(
            pick_marked_path("welcome\nBAYON_GIT:/opt/homebrew/bin/git\n").as_deref(),
            Some("/opt/homebrew/bin/git")
        );
        assert_eq!(pick_marked_path("BAYON_GIT:\n"), None);
        assert_eq!(pick_marked_path("no marker\n"), None);
        let output = "BAYON_LFS:\nBAYON_CLI:/usr/local/bin/bayon\nBAYON_SSH:/usr/bin/ssh\n";
        assert_eq!(marker(output, "BAYON_LFS:"), None);
        assert_eq!(
            marker(output, "BAYON_CLI:").as_deref(),
            Some("/usr/local/bin/bayon")
        );
        assert_eq!(
            marker(output, "BAYON_SSH:").as_deref(),
            Some("/usr/bin/ssh")
        );
    }

    #[test]
    fn version_line_skips_shell_chatter() {
        let stdout = "welcome back\ngit version 2.39.5 (Apple Git-154)\n";
        assert_eq!(
            version_line(stdout),
            Some("git version 2.39.5 (Apple Git-154)")
        );
        assert_eq!(parse_version(version_line(stdout).unwrap()), Some((2, 39)));
    }
}
