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

use std::collections::HashSet;
use std::io::{Read, Write};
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
    post_checkout(repo, previous, branch_switch);
    Ok(())
}

pub fn finish_paths(repo: &Repository, paths: &HashSet<&str>) -> AppResult<()> {
    restore_filtered_in(repo, Some(paths))?;
    post_checkout(repo, None, false);
    Ok(())
}

fn post_checkout(repo: &Repository, previous: Option<Oid>, branch_switch: bool) {
    let new = repo.head().ok().and_then(|head| head.target());
    super::hooks::run_post_checkout(
        repo,
        previous.unwrap_or_else(Oid::zero),
        new.unwrap_or_else(Oid::zero),
        branch_switch,
    );
}

/// Names of filter drivers that can rewrite content on the way out of the
/// object database, at any config level. A driver declares either a `smudge`
/// command or the long-running `process` protocol — git-lfs configures both,
/// but only one is required for git to filter the file and libgit2 not to.
fn smudge_drivers(repo: &Repository) -> Vec<String> {
    let Ok(config) = repo.config() else {
        return Vec::new();
    };
    let mut drivers: Vec<String> = Vec::new();
    for key in ["smudge", "process"] {
        let Ok(entries) = config.entries(Some(&format!("filter.*.{key}"))) else {
            continue;
        };
        let _ = entries.for_each(|entry| {
            if let Some(name) = entry
                .name()
                .and_then(|full| full.strip_prefix("filter."))
                .and_then(|rest| rest.strip_suffix(&format!(".{key}")))
            {
                if !drivers.iter().any(|known| known == name) {
                    drivers.push(name.to_string());
                }
            }
        });
    }
    drivers
}

fn owned_by_driver(repo: &Repository, path: &str, drivers: &[String]) -> bool {
    repo.get_attr(Path::new(path), "filter", git2::AttrCheckFlags::empty())
        .ok()
        .flatten()
        .is_some_and(|driver| drivers.iter().any(|known| known == driver))
}

/// Blob bytes as git would place them in the working copy, with `path`'s smudge
/// filter applied. Returns the blob verbatim when no driver owns the path, which
/// is what libgit2 would have written anyway.
///
/// For writes that do not come from the index — restoring one file out of a
/// stash, say — [`restore_filtered`] cannot help, because it recognises raw
/// content by comparing against the index blob and this content is a different
/// one. Filter such bytes on the way out instead.
pub fn smudged(repo: &Repository, path: &str, oid: Oid) -> AppResult<Vec<u8>> {
    let Some(mut command) = filter_command(repo, path, oid) else {
        return Ok(repo.find_blob(oid)?.content().to_vec());
    };
    let output = command
        .output()
        .map_err(|e| AppError::other(format!("could not run git to apply smudge filters: {e}")))?;
    if !output.status.success() {
        return Err(failed(path, &output.stderr));
    }
    Ok(output.stdout)
}

/// Like [`smudged`], but gives up once the filtered content passes `limit`
/// rather than buffering the whole thing. Displaying a blob is bounded work;
/// a Git LFS asset is exactly the case where the blob is tiny and what it
/// stands for is not.
pub fn smudged_capped(
    repo: &Repository,
    path: &str,
    oid: Oid,
    limit: usize,
) -> AppResult<Option<Vec<u8>>> {
    let Some(mut command) = filter_command(repo, path, oid) else {
        let blob = repo.find_blob(oid)?;
        return Ok((blob.size() <= limit).then(|| blob.content().to_vec()));
    };
    let mut child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| AppError::other(format!("could not run git to apply smudge filters: {e}")))?;
    let mut content = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        // One past the limit is enough to know it was exceeded, and stops the
        // read from following an arbitrarily large asset.
        std::io::Read::take(stdout, limit as u64 + 1).read_to_end(&mut content)?;
    }
    if content.len() > limit {
        let _ = child.kill();
        let _ = child.wait();
        return Ok(None);
    }
    let output = child
        .wait_with_output()
        .map_err(|e| AppError::other(format!("could not apply smudge filters: {e}")))?;
    if !output.status.success() {
        return Err(failed(path, &output.stderr));
    }
    Ok(Some(content))
}

fn failed(path: &str, stderr: &[u8]) -> AppError {
    AppError::other(format!(
        "could not apply the smudge filter to {path}:\n{}",
        String::from_utf8_lossy(stderr).trim()
    ))
}

/// The command that turns this blob into working-copy bytes, or `None` when no
/// driver owns the path and the blob is already what git would write.
fn filter_command(repo: &Repository, path: &str, oid: Oid) -> Option<std::process::Command> {
    let workdir = repo.workdir()?;
    let drivers = smudge_drivers(repo);
    if drivers.is_empty() || !owned_by_driver(repo, path, &drivers) {
        return None;
    }
    let mut command = crate::proc::git();
    command
        .args([
            "cat-file",
            "--filters",
            &format!("--path={path}"),
            &oid.to_string(),
        ])
        .current_dir(workdir);
    Some(command)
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
    paths: Option<&HashSet<&str>>,
) -> AppResult<Vec<(String, Oid)>> {
    // Conflicted paths have no stage-0 entry, only the three sides, and
    // `checkout-index` refuses to write them. Skip anything unmerged.
    const STAGE_MASK: u16 = 0x3000;
    let odb = repo.odb()?;
    let mut stale = Vec::new();
    for entry in repo.index()?.iter() {
        if entry.flags & STAGE_MASK != 0 {
            continue;
        }
        let Ok(path) = String::from_utf8(entry.path.clone()) else {
            continue;
        };
        if paths.is_some_and(|selected| !selected.contains(path.as_str())) {
            continue;
        }
        if !owned_by_driver(repo, &path, drivers) {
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

/// The oid the working copy at `path` would clean to, or `None` when git can't
/// hash it. `hash-object --path` runs the same clean filter git would, so the
/// result equals the index blob exactly when the file is clean — content, not
/// stat, which is the whole point below.
fn cleaned_oid(workdir: &Path, path: &str) -> Option<Oid> {
    let output = crate::proc::git()
        .args(["hash-object", &format!("--path={path}"), path])
        .current_dir(workdir)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    Oid::from_str(String::from_utf8(output.stdout).ok()?.trim()).ok()
}

/// Before a SAFE libgit2 checkout in a filtered repo: put the raw blob back into
/// every clean filter-owned working file.
///
/// libgit2 runs no external clean filter, so it compares the *smudged* working
/// copy against the pointer blob byte-for-byte. When the index stat cache can't
/// be trusted — a racy same-second checkout, or the stale stat a preceding
/// `checkout-index` leaves — libgit2 re-reads the file, the smudged bytes never
/// match the pointer, and it calls a clean file modified and refuses the SAFE
/// checkout with "N conflicts prevent checkout". Writing the pointer back makes
/// libgit2 agree the file matches the baseline; [`restore_filtered`] re-smudges
/// the target content afterwards.
///
/// Cleanliness is decided by `hash-object`, not `git status`/`diff-files`: those
/// trust the same racy stat cache and, right after `checkout-index`, report a
/// content-clean file as modified. Only a file whose cleaned content is
/// byte-identical to the blob is replaced, so a genuine local edit is left for
/// the checkout to guard exactly as it would without a filter.
///
/// ponytail: one `hash-object` spawn per filter-owned file, O(owned files) per
/// checkout. Fine at the rate checkouts happen; if a huge LFS repo ever feels it,
/// scope to paths that actually differ between HEAD and the checkout target.
pub fn neutralize_filtered(repo: &Repository) -> AppResult<()> {
    const STAGE_MASK: u16 = 0x3000;
    let drivers = smudge_drivers(repo);
    if drivers.is_empty() {
        return Ok(());
    }
    let Some(workdir) = repo.workdir() else {
        return Ok(());
    };
    for entry in repo.index()?.iter() {
        if entry.flags & STAGE_MASK != 0 {
            continue;
        }
        let Ok(path) = String::from_utf8(entry.path.clone()) else {
            continue;
        };
        if !owned_by_driver(repo, &path, &drivers) {
            continue;
        }
        let full = workdir.join(&path);
        if !full.is_file() {
            continue;
        }
        if cleaned_oid(workdir, &path) != Some(entry.id) {
            continue; // a genuine local edit, or unreadable — leave it be
        }
        if let Ok(blob) = repo.find_blob(entry.id) {
            let _ = std::fs::write(&full, blob.content());
        }
    }
    Ok(())
}

/// Rewrite every path libgit2 wrote raw through git's filter chain. Safe to
/// call after anything that touches the working copy.
pub fn restore_filtered(repo: &Repository) -> AppResult<()> {
    restore_filtered_in(repo, None)
}

fn restore_filtered_in(repo: &Repository, paths: Option<&HashSet<&str>>) -> AppResult<()> {
    let drivers = smudge_drivers(repo);
    if drivers.is_empty() {
        return Ok(());
    }
    let Some(workdir) = repo.workdir() else {
        return Ok(());
    };
    let stale = stale_paths(repo, workdir, &drivers, paths)?;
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
        Ok(()) => {
            // checkout-index refreshes the on-disk stat cache after smudging;
            // libgit2 may still hold the index from before the external write.
            repo.index()?.read(true)?;
            Ok(())
        }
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
        .args(["checkout-index", "--force", "--index", "-z", "--stdin"])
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

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    /// Calls that put bytes in the working copy. libgit2 runs no external filter
    /// for any of them, so a function that makes one has to repair afterwards.
    const WORKTREE_WRITES: &[&str] = &[
        ".checkout_tree(",
        ".checkout_index(",
        ".checkout_head(",
        "ResetType::Hard",
        ".cherrypick(",
        ".revert(",
        "RepoBuilder",
        ".worktree(",
    ];

    /// Either of these leaves the function in the clear.
    const REPAIRS: &[&str] = &[
        "restore_filtered",
        "checkout::finish",
        "checkout::smudged",
        // For a function whose caller repairs once for the whole batch, so that
        // the sweep does not run per item.
        "filters: repaired by the caller",
    ];

    /// Crude, and deliberately so: top-level `fn` lines start at column zero, and
    /// every call site this guards is a free function. A method inside an `impl`
    /// would fold into the chunk above it.
    fn functions(text: &str) -> Vec<String> {
        let mut chunks = vec![String::new()];
        for line in text.lines() {
            if line.starts_with("fn ")
                || line.starts_with("pub fn ")
                || line.starts_with("pub(crate) fn ")
            {
                chunks.push(String::new());
            }
            let last = chunks.last_mut().expect("seeded above");
            last.push_str(line);
            last.push('\n');
        }
        chunks
    }

    fn rust_sources(dir: &Path, out: &mut Vec<PathBuf>) {
        for entry in std::fs::read_dir(dir).expect("read src dir").flatten() {
            let path = entry.path();
            if path.is_dir() {
                rust_sources(&path, out);
            } else if path.extension().is_some_and(|ext| ext == "rs") {
                out.push(path);
            }
        }
    }

    /// Grepping for `checkout_tree` is how the rebase and clone paths got missed,
    /// and a file-level version of this test then passed `stash_restore_files`
    /// because its module repaired somewhere else. Hence per function.
    #[test]
    fn every_function_that_writes_the_worktree_repairs_filters() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut files = Vec::new();
        rust_sources(&src, &mut files);

        let mut offenders = Vec::new();
        for file in files {
            if file.file_name().is_some_and(|name| name == "checkout.rs") {
                continue;
            }
            let text = std::fs::read_to_string(&file).expect("read source");
            for chunk in functions(&text) {
                // Writing a blob straight out of the object database is the same
                // hazard without any of the calls above: `stash_restore_files`.
                let raw_blob_write = chunk.contains("find_blob") && chunk.contains("fs::write(");
                let writes: Vec<&str> = WORKTREE_WRITES
                    .iter()
                    .copied()
                    .filter(|call| chunk.contains(call))
                    .collect();
                if writes.is_empty() && !raw_blob_write {
                    continue;
                }
                if REPAIRS.iter().any(|repair| chunk.contains(repair)) {
                    continue;
                }
                let name = chunk
                    .lines()
                    .find(|line| line.contains("fn "))
                    .unwrap_or("<module header>");
                offenders.push(format!("{}: {}", file.display(), name.trim()));
            }
        }
        assert!(
            offenders.is_empty(),
            "writes the working copy without applying smudge filters \
             (an LFS repository silently gets pointer files): {}",
            offenders.join("; ")
        );
    }
}
