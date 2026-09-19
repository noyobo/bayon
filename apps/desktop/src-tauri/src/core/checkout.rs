//! What git does around a checkout that libgit2 does not.
//!
//! libgit2 runs only its built-in `crlf` and `ident` filters; it never executes
//! the external command an external filter driver declares. Every checkout in
//! this engine goes through libgit2, so in a repository that uses one — Git LFS
//! being the case that matters — the working copy receives the raw blob. For
//! LFS that is the pointer text instead of the asset, and nothing reports it:
//! the pointer is what the clean filter would produce, so `git status` calls
//! the file clean and the corruption stays silent until something tries to read
//! it. This module rewrites those paths through git's own plumbing, then fires
//! the `post-checkout` hook libgit2 likewise skips.

use std::io::Write;
use std::path::Path;
use std::process::Stdio;

use git2::{Oid, Repository};

use crate::error::{AppError, AppResult};

/// Repair the working copy, then run `post-checkout`.
///
/// Only for the operations git fires that hook on — checkout and switch, plus
/// the path-scoped form. Reset, stash and rebase write the working copy too, so
/// they need [`restore_filtered`], but git runs no `post-checkout` for them.
///
/// `previous` is HEAD before the checkout; `branch_switch` is the hook's third
/// argument (true when HEAD moved, false for a path-scoped restore).
pub fn finish(repo: &Repository, previous: Option<Oid>, branch_switch: bool) -> AppResult<()> {
    restore_filtered(repo)?;
    let new = repo.head().ok().and_then(|head| head.target());
    super::hooks::run_post_checkout(
        repo,
        previous.unwrap_or_else(Oid::zero),
        new.unwrap_or_else(Oid::zero),
        branch_switch,
    );
    Ok(())
}

/// Names of filter drivers that declare a smudge command, at any config level.
fn smudge_drivers(repo: &Repository) -> Vec<String> {
    let Ok(config) = repo.config() else {
        return Vec::new();
    };
    let Ok(entries) = config.entries(Some("filter.*.smudge")) else {
        return Vec::new();
    };
    let mut drivers = Vec::new();
    let _ = entries.for_each(|entry| {
        if let Some(name) = entry
            .name()
            .and_then(|key| key.strip_prefix("filter."))
            .and_then(|rest| rest.strip_suffix(".smudge"))
        {
            drivers.push(name.to_string());
        }
    });
    drivers
}

/// Paths a smudge driver owns whose working copy is still the verbatim blob.
///
/// A smudged file differs from the blob — that is what the driver is for — and
/// so does a local edit, so byte equality identifies exactly the files libgit2
/// wrote raw and leaves the user's own changes alone.
///
/// ponytail: sweeps the whole index and asks for each path's `filter` attribute,
/// so this is O(tracked files) per checkout. Cheap at the rate checkouts happen;
/// if it ever shows up, cache the owned set against the `.gitattributes` blob ids.
fn stale_paths(
    repo: &Repository,
    workdir: &Path,
    drivers: &[String],
) -> AppResult<Vec<(String, Oid)>> {
    let odb = repo.odb()?;
    let mut stale = Vec::new();
    for entry in repo.index()?.iter() {
        let Ok(path) = String::from_utf8(entry.path.clone()) else {
            continue;
        };
        let owned = repo
            .get_attr(Path::new(&path), "filter", git2::AttrCheckFlags::empty())
            .ok()
            .flatten()
            .is_some_and(|driver| drivers.iter().any(|known| known == driver));
        if !owned {
            continue;
        }
        let full = workdir.join(&path);
        let Ok(meta) = std::fs::symlink_metadata(&full) else {
            continue;
        };
        let Ok((blob_len, _)) = odb.read_header(entry.id) else {
            continue;
        };
        if !meta.is_file() || meta.len() != blob_len as u64 {
            continue;
        }
        let Ok(worktree) = std::fs::read(&full) else {
            continue;
        };
        if repo
            .find_blob(entry.id)
            .is_ok_and(|blob| blob.content() == worktree)
        {
            stale.push((path, entry.id));
        }
    }
    Ok(stale)
}

/// Rewrite every path libgit2 wrote raw through git's filter chain. Safe to
/// call after anything that touches the working copy.
pub fn restore_filtered(repo: &Repository) -> AppResult<()> {
    let drivers = smudge_drivers(repo);
    if drivers.is_empty() {
        return Ok(());
    }
    let Some(workdir) = repo.workdir() else {
        return Ok(());
    };
    let stale = stale_paths(repo, workdir, &drivers)?;
    if stale.is_empty() {
        return Ok(());
    }

    // `checkout-index --force` still skips a path whose stat matches the index,
    // which is every path here, so the file has to be gone before git will
    // rewrite it. Deleting is recoverable: the bytes we are dropping are the
    // blob, and we hold its id.
    for (path, _) in &stale {
        let _ = std::fs::remove_file(workdir.join(path));
    }
    match checkout_index(workdir, &stale) {
        Ok(()) => Ok(()),
        Err(error) => {
            for (path, oid) in &stale {
                if let Ok(blob) = repo.find_blob(*oid) {
                    let _ = std::fs::write(workdir.join(path), blob.content());
                }
            }
            Err(error)
        }
    }
}

fn checkout_index(workdir: &Path, stale: &[(String, Oid)]) -> AppResult<()> {
    let mut child = crate::proc::git()
        .args(["checkout-index", "--force", "-z", "--stdin"])
        .current_dir(workdir)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| AppError::other(format!("could not run git to apply smudge filters: {e}")))?;
    if let Some(mut stdin) = child.stdin.take() {
        for (path, _) in stale {
            stdin.write_all(path.as_bytes())?;
            stdin.write_all(b"\0")?;
        }
    }
    let output = child
        .wait_with_output()
        .map_err(|e| AppError::other(format!("could not apply smudge filters: {e}")))?;
    if !output.status.success() {
        return Err(AppError::other(format!(
            "could not apply smudge filters to {} file(s):\n{}",
            stale.len(),
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }
    Ok(())
}
