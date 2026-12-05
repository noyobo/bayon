use std::collections::{BTreeMap, HashSet};
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};

use git2::{ApplyLocation, DiffFormat, DiffOptions, Index, IndexEntry, IndexTime, Repository};

use crate::error::{AppError, AppResult};

/// Move a worktree path to the OS Trash / Recycle Bin (GitHub Desktop discard model).
/// Falls back to permanent delete when trash is unavailable (CI, immediate-delete recycle bin).
fn trash_or_remove(path: &Path) -> AppResult<()> {
    if path.symlink_metadata().is_err() {
        return Ok(());
    }
    // ponytail: trash crate is the cross-platform OS bin; permanent remove only if trash fails.
    if trash::delete(path).is_ok() {
        return Ok(());
    }
    if path.is_dir() {
        std::fs::remove_dir_all(path)?;
    } else {
        std::fs::remove_file(path)?;
    }
    Ok(())
}

fn workdir_file(repo: &Repository, file: &str) -> AppResult<PathBuf> {
    let workdir = repo
        .workdir()
        .ok_or_else(|| AppError::other("bare repository"))?;
    Ok(workdir.join(file))
}

fn is_submodule_path(repo: &Repository, path: &str) -> bool {
    repo.submodule_status(path, git2::SubmoduleIgnore::Unspecified)
        .map(|s| s.is_in_config() || s.is_in_head() || s.is_in_index())
        .unwrap_or(false)
}

/// One Finder/Trash call for the whole batch. `trash::delete` per path plays the
/// system sound once per file; `delete_all` is a single AppleScript.
fn trash_paths(repo: &Repository, files: &[String]) {
    let mut seen = HashSet::new();
    let mut paths = Vec::new();
    for file in files {
        if !seen.insert(file.clone()) || is_submodule_path(repo, file) {
            continue;
        }
        let Ok(path) = workdir_file(repo, file) else {
            continue;
        };
        if path.symlink_metadata().is_err() {
            continue;
        }
        paths.push(path);
    }
    if paths.is_empty() {
        return;
    }
    if trash::delete_all(&paths).is_ok() {
        return;
    }
    for path in &paths {
        let _ = trash_or_remove(path);
    }
}

pub fn stage_file(path: &str, file: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let mut index = repo.index()?;
    let workdir = repo
        .workdir()
        .ok_or_else(|| AppError::other("bare repository"))?;
    if workdir.join(file).symlink_metadata().is_ok() {
        index.add_path(Path::new(file))?;
    } else {
        index.remove_path(Path::new(file))?;
    }
    index.write()?;
    Ok(())
}

pub fn unstage_file(path: &str, file: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    match repo.head() {
        Ok(head) => {
            let obj = head.peel(git2::ObjectType::Commit)?;
            repo.reset_default(Some(&obj), [file])?;
        }
        Err(_) => {
            let mut index = repo.index()?;
            index.remove_path(Path::new(file))?;
            index.write()?;
        }
    }
    Ok(())
}

pub fn stage_all(path: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let mut index = repo.index()?;
    index.add_all(["*"].iter(), git2::IndexAddOption::DEFAULT, None)?;
    index.update_all(["*"].iter(), None)?;
    index.write()?;
    Ok(())
}

pub fn unstage_all(path: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    match repo.head() {
        Ok(head) => {
            let obj = head.peel(git2::ObjectType::Commit)?;
            repo.reset_default(Some(&obj), ["*"])?;
        }
        Err(_) => {
            let mut index = repo.index()?;
            index.clear()?;
            index.write()?;
        }
    }
    Ok(())
}

fn unstaged_paths(repo: &git2::Repository) -> AppResult<Vec<String>> {
    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut opts))?;
    Ok(statuses
        .iter()
        .filter(|e| {
            let s = e.status();
            s.is_wt_new()
                || s.is_wt_modified()
                || s.is_wt_deleted()
                || s.is_wt_renamed()
                || s.is_wt_typechange()
        })
        .filter_map(|e| e.path().map(String::from))
        .collect())
}

fn restore_unstaged(repo: &Repository, file: &str) -> AppResult<bool> {
    // filters: repaired by the caller — discard_file and discard_files call
    // checkout::finish after restoring, once for the whole batch.
    let tracked = {
        let index = repo.index()?;
        index.get_path(Path::new(file), 0).is_some()
    };
    if !tracked {
        return Ok(false);
    }
    let mut builder = git2::build::CheckoutBuilder::new();
    builder
        .path(file)
        .disable_pathspec_match(true)
        .force()
        .update_index(false);
    repo.checkout_index(None, Some(&mut builder))?;
    Ok(true)
}

pub fn discard_file(path: &str, file: &str) -> AppResult<bool> {
    discard_one(path, file, false)
}

pub fn discard_all(path: &str) -> AppResult<Vec<String>> {
    let repo = super::repo::open(path)?;

    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut opts))?;
    let mut rels = Vec::new();
    for entry in statuses.iter() {
        // Desktop skips already-deleted paths; trash the rest, then checkout restores HEAD/index.
        if entry.status().is_wt_deleted() {
            continue;
        }
        if let Some(rel) = entry.path() {
            rels.push(rel.to_string());
        }
    }
    drop(statuses);
    trash_paths(&repo, &rels);

    let mut builder = git2::build::CheckoutBuilder::new();
    builder.force().update_index(false);
    repo.checkout_index(None, Some(&mut builder))?;
    super::checkout::finish(&repo, None, false)?;

    unstaged_paths(&repo)
}

pub fn discard_staged_file(path: &str, file: &str) -> AppResult<bool> {
    discard_one(path, file, true)
}

pub fn discard_staged_all(path: &str) -> AppResult<Vec<String>> {
    discard_selected(path, None)
}

#[derive(serde::Deserialize)]
pub struct DiscardFileRequest {
    pub file: String,
    pub staged: bool,
}

/// Trash every requested path once, then restore. `staged` wins when both sides
/// of one path are requested (restore HEAD, which also drops unstaged edits).
pub fn discard_files(path: &str, requests: &[DiscardFileRequest]) -> AppResult<Vec<String>> {
    if requests.is_empty() {
        return Ok(Vec::new());
    }
    discard_selected(path, Some(requests))
}

fn discard_one(path: &str, file: &str, staged: bool) -> AppResult<bool> {
    let targets = [DiscardFileRequest {
        file: file.to_owned(),
        staged,
    }];
    Ok(discard_selected(path, Some(&targets))?.is_empty())
}

fn discard_selected(
    path: &str,
    requested: Option<&[DiscardFileRequest]>,
) -> AppResult<Vec<String>> {
    let repo = super::repo::open(path)?;
    let lock = DiscardIndexLock::acquire(&repo)?;
    repo.index()?.read(true)?;
    let targets = discard_targets(&repo, requested)?;
    if targets.is_empty() {
        return Ok(Vec::new());
    }
    let mut index = lock.snapshot()?;
    let head_tree = match repo.head() {
        Ok(head) => Some(head.peel_to_tree()?),
        Err(error) if error.code() == git2::ErrorCode::UnbornBranch => None,
        Err(error) => return Err(error.into()),
    };
    let mut failed = trash_discard_targets(&repo, targets.keys());
    let mut updated_index = false;
    let mut restored_paths = HashSet::new();
    // Remove staged additions before restoring HEAD files in case a staged
    // file replaced a directory, or a staged directory replaced a file.
    let mut restorations: Vec<_> = targets
        .iter()
        .map(|(file, &staged)| {
            let entry = if staged {
                head_tree
                    .as_ref()
                    .and_then(|tree| head_file_entry(tree, file))
            } else {
                None
            };
            (file, staged, entry)
        })
        .collect();
    restorations.sort_by_key(|(_, staged, entry)| !staged || entry.is_some());
    for (file, staged, entry) in restorations {
        if failed.contains(file) {
            continue;
        }
        let result = (|| {
            if entry.is_some() {
                ensure_no_index_collision(&index, file)?;
            }
            remove_empty_discard_directory(&repo, file)?;
            if staged {
                match (head_tree.as_ref(), entry.as_ref()) {
                    (Some(tree), Some(entry)) => {
                        restore_head_entry(&repo, tree, &mut index, file, entry)
                    }
                    _ => index.remove_path(Path::new(file)).map_err(AppError::from),
                }
                .map(|()| true)
            } else {
                restore_unstaged(&repo, file)
            }
        })();
        match result {
            Ok(restored) => {
                if restored {
                    restored_paths.insert(file.as_str());
                }
                updated_index |= staged;
            }
            Err(_) => {
                failed.insert(file.clone());
            }
        }
    }
    if updated_index {
        lock.publish(&mut index)?;
        repo.index()?.read(true)?;
    }
    drop(lock);
    if !restored_paths.is_empty() {
        super::checkout::finish_paths(&repo, &restored_paths)?;
    }
    let unstaged = unstaged_paths(&repo)?;
    let touched = touched_paths(&repo)?;
    Ok(targets
        .into_iter()
        .filter_map(|(file, staged)| {
            let remaining = if staged { &touched } else { &unstaged };
            (failed.contains(&file) || remaining.contains(&file)).then_some(file)
        })
        .collect())
}

fn discard_targets(
    repo: &Repository,
    requested: Option<&[DiscardFileRequest]>,
) -> AppResult<BTreeMap<String, bool>> {
    let mut targets = BTreeMap::new();
    for request in requested.unwrap_or_default() {
        *targets.entry(request.file.clone()).or_insert(false) |= request.staged;
    }
    if requested.is_some() && !targets.values().any(|&staged| staged) {
        return Ok(targets);
    }
    let mut options = git2::StatusOptions::new();
    options.include_untracked(false).renames_head_to_index(true);
    let statuses = repo.statuses(Some(&mut options))?;
    let staged = git2::Status::INDEX_NEW
        | git2::Status::INDEX_MODIFIED
        | git2::Status::INDEX_DELETED
        | git2::Status::INDEX_RENAMED
        | git2::Status::INDEX_TYPECHANGE;
    for entry in statuses
        .iter()
        .filter(|entry| entry.status().intersects(staged))
    {
        let Some(file) = entry.path() else { continue };
        let original = entry
            .head_to_index()
            .filter(|delta| delta.status() == git2::Delta::Renamed)
            .and_then(|delta| {
                delta
                    .old_file()
                    .path()
                    .and_then(Path::to_str)
                    .map(str::to_owned)
            });
        let selected = targets.get(file) == Some(&true)
            || original
                .as_ref()
                .is_some_and(|path| targets.get(path) == Some(&true));
        if requested.is_none() || selected {
            targets.insert(file.to_owned(), true);
            if let Some(original) = original {
                targets.insert(original, true);
            }
        }
    }
    Ok(targets)
}

fn head_file_entry<'tree>(
    tree: &'tree git2::Tree<'_>,
    file: &str,
) -> Option<git2::TreeEntry<'tree>> {
    tree.get_path(Path::new(file))
        .ok()
        .filter(|entry| entry.kind() != Some(git2::ObjectType::Tree))
}

fn ensure_no_index_collision(index: &Index, file: &str) -> AppResult<()> {
    // libgit2 can evict directory/file collisions when replacing an entry.
    // Only paths already removed by this batch may make room for this file.
    let collision = || AppError::other("A different staged path blocks this restore");
    match index.find_prefix(format!("{file}/")) {
        Ok(_) => return Err(collision()),
        Err(error) if error.code() == git2::ErrorCode::NotFound => {}
        Err(error) => return Err(error.into()),
    }
    for parent in Path::new(file)
        .ancestors()
        .skip(1)
        .filter(|path| !path.as_os_str().is_empty())
    {
        if (0..=3).any(|stage| index.get_path(parent, stage).is_some()) {
            return Err(collision());
        }
    }
    Ok(())
}

fn restore_head_entry(
    repo: &Repository,
    tree: &git2::Tree<'_>,
    index: &mut Index,
    file: &str,
    entry: &git2::TreeEntry<'_>,
) -> AppResult<()> {
    // filters: repaired by the caller, once per batch rather than once per file.
    if entry.kind() != Some(git2::ObjectType::Commit) {
        let mut builder = git2::build::CheckoutBuilder::new();
        builder
            .path(file)
            .disable_pathspec_match(true)
            .force()
            .update_index(false);
        repo.checkout_tree(tree.as_object(), Some(&mut builder))?;
    }
    index.add(&IndexEntry {
        ctime: IndexTime::new(0, 0),
        mtime: IndexTime::new(0, 0),
        dev: 0,
        ino: 0,
        mode: entry.filemode() as u32,
        uid: 0,
        gid: 0,
        file_size: 0,
        id: entry.id(),
        flags: 0,
        flags_extended: 0,
        path: file.as_bytes().to_vec(),
    })?;
    Ok(())
}

/// Keep scoped discards on file paths within the working tree. A missing path
/// can still need restoration if it was deleted or its parent is a staged file.
fn discard_worktree_path(
    repo: &Repository,
    file: &str,
    preparing_batch: bool,
) -> AppResult<Option<PathBuf>> {
    let relative = Path::new(file);
    let invalid = || AppError::other("Invalid discard path");
    if file.is_empty()
        || relative.components().any(
            |part| !matches!(part, Component::Normal(name) if !name.eq_ignore_ascii_case(".git")),
        )
    {
        return Err(invalid());
    }
    let mut full = repo
        .workdir()
        .ok_or_else(|| AppError::other("bare repository"))?
        .to_path_buf();
    let mut components = relative.components().peekable();
    while let Some(part) = components.next() {
        full.push(part);
        let metadata = match full.symlink_metadata() {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error.into()),
        };
        if components.peek().is_some() {
            if metadata.file_type().is_symlink() {
                return Err(invalid());
            }
            if !metadata.is_dir() {
                return if preparing_batch {
                    Ok(None)
                } else {
                    Err(AppError::other(
                        "A different working copy file blocks this restore",
                    ))
                };
            }
        }
    }
    Ok(Some(full))
}

fn trash_discard_targets<'a>(
    repo: &Repository,
    files: impl Iterator<Item = &'a String>,
) -> HashSet<String> {
    let mut paths = Vec::new();
    let mut failed = HashSet::new();
    for file in files {
        match discard_worktree_path(repo, file, true) {
            Ok(Some(path)) if !is_submodule_path(repo, file) => match path.symlink_metadata() {
                Ok(metadata) if metadata.is_file() || metadata.file_type().is_symlink() => {
                    paths.push((file, path));
                }
                Ok(metadata) if metadata.is_dir() => {}
                _ => {
                    failed.insert(file.clone());
                }
            },
            Ok(_) => {}
            Err(_) => {
                failed.insert(file.clone());
            }
        }
    }
    if !paths.is_empty() && trash::delete_all(paths.iter().map(|(_, path)| path)).is_err() {
        for (file, path) in paths {
            match std::fs::remove_file(path) {
                Ok(()) => {}
                Err(error) if error.kind() == ErrorKind::NotFound => {}
                Err(_) => {
                    failed.insert(file.clone());
                }
            }
        }
    }
    failed
}

fn remove_empty_discard_directory(repo: &Repository, file: &str) -> AppResult<()> {
    if let Some(path) = discard_worktree_path(repo, file, false)? {
        if path.symlink_metadata()?.is_dir() && !is_submodule_path(repo, file) {
            // Never remove unselected contents just because a directory now
            // occupies a tracked file's path.
            std::fs::remove_dir(path)?;
        }
    }
    Ok(())
}

struct DiscardIndexLock {
    index_path: PathBuf,
    lock_path: PathBuf,
    scratch: tempfile::TempDir,
}

impl DiscardIndexLock {
    fn acquire(repo: &Repository) -> AppResult<Self> {
        let index = repo.index()?;
        let index_path = index
            .path()
            .ok_or_else(|| AppError::other("Missing index path"))?
            .to_owned();
        let parent = index_path
            .parent()
            .ok_or_else(|| AppError::other("Missing index directory"))?;
        let scratch = tempfile::Builder::new()
            .prefix("bayon-discard-")
            .tempdir_in(parent)?;
        let mut lock_path = index_path.as_os_str().to_os_string();
        lock_path.push(".lock");
        let lock_path = PathBuf::from(lock_path);
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&lock_path)
        {
            Ok(_) => Ok(Self {
                index_path,
                lock_path,
                scratch,
            }),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                Err(AppError::other(format!(
                    "Another Git operation holds {}. No files were discarded.",
                    lock_path.display()
                )))
            }
            Err(error) => Err(error.into()),
        }
    }

    fn snapshot(&self) -> AppResult<Index> {
        let draft = self.scratch.path().join("index");
        match std::fs::copy(&self.index_path, &draft) {
            Ok(_) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        Ok(Index::open(&draft)?)
    }

    fn publish(&self, index: &mut Index) -> AppResult<()> {
        index.write()?;
        std::fs::rename(self.scratch.path().join("index"), &self.index_path)?;
        Ok(())
    }
}

impl Drop for DiscardIndexLock {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.lock_path);
    }
}

fn touched_paths(repo: &git2::Repository) -> AppResult<Vec<String>> {
    let mut opts = git2::StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut opts))?;
    Ok(statuses
        .iter()
        .filter_map(|e| e.path().map(String::from))
        .collect())
}

fn split_patch(diff: &git2::Diff) -> AppResult<(String, Vec<String>)> {
    let mut file_header = String::new();
    let mut hunks: Vec<String> = Vec::new();
    diff.print(DiffFormat::Patch, |_delta, _hunk, line| {
        let content = std::str::from_utf8(line.content()).unwrap_or("");
        match line.origin() {
            'F' => file_header.push_str(content),
            'H' => hunks.push(content.to_string()),
            '+' | '-' | ' ' => {
                if let Some(last) = hunks.last_mut() {
                    last.push(line.origin());
                    last.push_str(content);
                }
            }
            '<' | '>' | '=' => {
                if let Some(last) = hunks.last_mut() {
                    if !last.ends_with('\n') {
                        last.push('\n');
                    }
                    last.push_str("\\ No newline at end of file\n");
                }
            }
            _ => {}
        }
        true
    })?;
    Ok((file_header, hunks))
}

/// Isolated apply targets the current file (index or workdir). A later hunk's
/// `+start` still assumes earlier hunks already landed, so libgit2 looks at the
/// wrong line (`hunk at line N did not apply`). Locate at `-start` on both
/// sides — the same rewrite `single_line_patch` already does.
fn isolate_hunk_for_apply(hunk: &str) -> String {
    let Some(rest) = hunk.strip_prefix("@@ -") else {
        return hunk.to_string();
    };
    let Some((old_part, after_old)) = rest.split_once(" +") else {
        return hunk.to_string();
    };
    let Some((new_part, trailer)) = after_old.split_once(" @@") else {
        return hunk.to_string();
    };
    let old_start = old_part.split(',').next().unwrap_or(old_part);
    let new_span = match new_part.split_once(',') {
        Some((_, count)) => format!("{old_start},{count}"),
        None => old_start.to_string(),
    };
    format!("@@ -{old_part} +{new_span} @@{trailer}")
}

fn apply_one_hunk(
    repo: &Repository,
    file_header: &str,
    hunk: &str,
    location: ApplyLocation,
) -> AppResult<()> {
    let patch_text = format!("{file_header}{}", isolate_hunk_for_apply(hunk));
    let patch = git2::Diff::from_buffer(patch_text.as_bytes())?;
    repo.apply(&patch, location, None)?;
    Ok(())
}

fn file_diff_workdir_to_index<'a>(repo: &'a Repository, file: &str) -> AppResult<git2::Diff<'a>> {
    let mut opts = DiffOptions::new();
    opts.pathspec(file)
        .include_untracked(true)
        .show_untracked_content(true)
        .recurse_untracked_dirs(true)
        .context_lines(3);
    Ok(repo.diff_index_to_workdir(None, Some(&mut opts))?)
}

pub(crate) fn single_line_patch(
    diff: &git2::Diff,
    hunk_index: usize,
    selected: &[usize],
    reverse: bool,
) -> AppResult<String> {
    let (file_header, _) = split_patch(diff)?;
    let patch = git2::Patch::from_diff(diff, 0)?
        .ok_or_else(|| AppError::other("no textual diff for this file"))?;
    if hunk_index >= patch.num_hunks() {
        return Err(AppError::other(format!("hunk {hunk_index} not found")));
    }
    let (hunk, line_count) = patch.hunk(hunk_index)?;

    let mut selected: Vec<usize> = selected.to_vec();
    if !reverse {
        let noeol_del = (0..line_count).find(|&j| {
            patch
                .line_in_hunk(hunk_index, j)
                .map(|l| l.origin() == '-' && !l.content().ends_with(b"\n"))
                .unwrap_or(false)
        });
        if let Some(d) = noeol_del {
            let adds_below = selected.iter().any(|&j| {
                j > d
                    && patch
                        .line_in_hunk(hunk_index, j)
                        .map(|l| l.origin() == '+')
                        .unwrap_or(false)
            });
            if adds_below && !selected.contains(&d) {
                selected.push(d);
                if let Some(p) = pair_partner(&patch, hunk_index, line_count, d)? {
                    if !selected.contains(&p) {
                        selected.push(p);
                    }
                }
            }
        }
    }

    let mut emitted: Vec<(char, String)> = Vec::new();
    let mut old_count = 0u32;
    let mut new_count = 0u32;
    let mut selected_found = false;

    for j in 0..line_count {
        let line = patch.line_in_hunk(hunk_index, j)?;
        let content = String::from_utf8_lossy(line.content()).to_string();
        let is_selected = selected.contains(&j);
        match line.origin() {
            ' ' => {
                emitted.push((' ', content));
                old_count += 1;
                new_count += 1;
            }
            '+' => {
                if is_selected {
                    selected_found = true;
                    emitted.push((if reverse { '-' } else { '+' }, content));
                    if reverse {
                        old_count += 1;
                    } else {
                        new_count += 1;
                    }
                } else if reverse {
                    emitted.push((' ', content));
                    old_count += 1;
                    new_count += 1;
                }
            }
            '-' => {
                if is_selected {
                    selected_found = true;
                    emitted.push((if reverse { '+' } else { '-' }, content));
                    if reverse {
                        new_count += 1;
                    } else {
                        old_count += 1;
                    }
                } else if !reverse {
                    emitted.push((' ', content));
                    old_count += 1;
                    new_count += 1;
                }
            }
            _ => {} // eof-newline markers: re-derived from content below
        }
    }

    if !selected_found {
        return Err(AppError::other(
            "the selected line is not an added or removed line",
        ));
    }

    let mut body = String::new();
    for (i, (sign, content)) in emitted.iter().enumerate() {
        body.push(*sign);
        body.push_str(content);
        if !content.ends_with('\n') {
            body.push('\n');
            let last_of_side = match sign {
                '-' => emitted[i + 1..].iter().all(|(s, _)| *s == '+'),
                _ => i + 1 == emitted.len(),
            };
            if last_of_side {
                body.push_str("\\ No newline at end of file\n");
            }
        }
    }
    let start = if reverse {
        hunk.new_start()
    } else {
        hunk.old_start()
    };
    Ok(format!(
        "{file_header}@@ -{start},{old_count} +{start},{new_count} @@\n{body}"
    ))
}

pub(crate) fn pair_partner(
    patch: &git2::Patch,
    hunk_index: usize,
    line_count: usize,
    selected: usize,
) -> AppResult<Option<usize>> {
    let mut minus: Vec<usize> = Vec::new();
    let mut plus: Vec<usize> = Vec::new();
    let mut partner = None;
    let mut resolve = |minus: &mut Vec<usize>, plus: &mut Vec<usize>| {
        if let Some(k) = minus.iter().position(|&j| j == selected) {
            partner = plus.get(k).copied();
        } else if let Some(k) = plus.iter().position(|&j| j == selected) {
            partner = minus.get(k).copied();
        }
        minus.clear();
        plus.clear();
    };
    for j in 0..line_count {
        match patch.line_in_hunk(hunk_index, j)?.origin() {
            '-' => minus.push(j),
            '+' => plus.push(j),
            ' ' => resolve(&mut minus, &mut plus),
            _ => {} // eof-newline markers sit inside a block — don't split it
        }
    }
    resolve(&mut minus, &mut plus);
    Ok(partner)
}

pub(crate) fn locate_line(
    diff: &git2::Diff,
    kind: &str,
    line_no: u32,
) -> AppResult<(usize, usize)> {
    let patch = git2::Patch::from_diff(diff, 0)?
        .ok_or_else(|| AppError::other("no textual diff for this file"))?;
    let want_origin = match kind {
        "addition" => '+',
        "deletion" => '-',
        _ => {
            return Err(AppError::other(
                "only added or removed lines can be selected",
            ))
        }
    };
    for h in 0..patch.num_hunks() {
        let (_, line_count) = patch.hunk(h)?;
        for j in 0..line_count {
            let line = patch.line_in_hunk(h, j)?;
            if line.origin() != want_origin {
                continue;
            }
            let matches = match want_origin {
                '+' => line.new_lineno() == Some(line_no),
                _ => line.old_lineno() == Some(line_no),
            };
            if matches {
                return Ok((h, j));
            }
        }
    }
    Err(AppError::other(
        "that line is no longer part of the current changes — refresh and try again",
    ))
}

pub fn stage_line(path: &str, file: &str, kind: &str, line_no: u32) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let diff = file_diff_workdir_to_index(&repo, file)?;
    let (hunk_index, line_index) = locate_line(&diff, kind, line_no)?;
    let patch_text = single_line_patch(&diff, hunk_index, &[line_index], false)?;
    let patch = git2::Diff::from_buffer(patch_text.as_bytes())?;
    repo.apply(&patch, ApplyLocation::Index, None)?;
    Ok(())
}

pub fn unstage_line(path: &str, file: &str, kind: &str, line_no: u32) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let head_tree = repo.head().ok().and_then(|h| h.peel_to_tree().ok());
    let mut opts = DiffOptions::new();
    opts.pathspec(file).context_lines(3);
    let diff = repo.diff_tree_to_index(head_tree.as_ref(), None, Some(&mut opts))?;
    let (hunk_index, line_index) = locate_line(&diff, kind, line_no)?;
    let patch_text = single_line_patch(&diff, hunk_index, &[line_index], true)?;
    let patch = git2::Diff::from_buffer(patch_text.as_bytes())?;
    repo.apply(&patch, ApplyLocation::Index, None)?;
    Ok(())
}

pub fn discard_line(path: &str, file: &str, kind: &str, line_no: u32) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let diff = file_diff_workdir_to_index(&repo, file)?;
    let (hunk_index, line_index) = locate_line(&diff, kind, line_no)?;
    let patch = git2::Patch::from_diff(&diff, 0)?
        .ok_or_else(|| AppError::other("no textual diff for this file"))?;
    let (_, line_count) = patch.hunk(hunk_index)?;
    let mut selected = vec![line_index];
    if let Some(partner) = pair_partner(&patch, hunk_index, line_count, line_index)? {
        selected.push(partner);
    }
    let patch_text = single_line_patch(&diff, hunk_index, &selected, true)?;
    let patch = git2::Diff::from_buffer(patch_text.as_bytes())?;
    repo.apply(&patch, ApplyLocation::WorkDir, None)?;
    Ok(())
}

pub fn stage_hunk(path: &str, file: &str, hunk_index: usize) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let diff = file_diff_workdir_to_index(&repo, file)?;
    let (header, hunks) = split_patch(&diff)?;
    let hunk = hunks
        .get(hunk_index)
        .ok_or_else(|| AppError::other(format!("hunk {hunk_index} not found")))?;
    apply_one_hunk(&repo, &header, hunk, ApplyLocation::Index)
}

pub fn unstage_hunk(path: &str, file: &str, hunk_index: usize) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let head_tree = repo.head().ok().and_then(|h| h.peel_to_tree().ok());
    let mut opts = DiffOptions::new();
    opts.pathspec(file).context_lines(3).reverse(true);
    let diff = repo.diff_tree_to_index(head_tree.as_ref(), None, Some(&mut opts))?;
    let (header, hunks) = split_patch(&diff)?;
    let hunk = hunks
        .get(hunk_index)
        .ok_or_else(|| AppError::other(format!("hunk {hunk_index} not found")))?;
    apply_one_hunk(&repo, &header, hunk, ApplyLocation::Index)
}
