use std::collections::HashSet;
use std::io::Write;
use std::path::Path;
use std::sync::Mutex;

use git2::{Diff, DiffFormat, Index, Patch, Repository, Tree};
use serde::Deserialize;

use super::types::FileDiff;
use crate::error::{AppError, AppResult};

static COMMIT_SELECTION_LOCK: Mutex<()> = Mutex::new(());

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectionFile {
    pub file: String,
    pub old_path: Option<String>,
    pub all: bool,
    pub expected_lines: Vec<String>,
    pub selected_lines: Vec<String>,
}

fn base_tree(repo: &Repository) -> AppResult<Tree<'_>> {
    match repo.head() {
        Ok(head) => Ok(head.peel_to_tree()?),
        Err(error)
            if matches!(
                error.code(),
                git2::ErrorCode::UnbornBranch | git2::ErrorCode::NotFound
            ) =>
        {
            let oid = Index::new()?.write_tree_to(repo)?;
            Ok(repo.find_tree(oid)?)
        }
        Err(error) => Err(error.into()),
    }
}

fn working_diff<'a>(
    repo: &'a Repository,
    base: &Tree<'a>,
    file: &str,
    ignore: bool,
) -> AppResult<Diff<'a>> {
    let mut opts = super::diff::base_opts(Some(file), 3, ignore);
    opts.disable_pathspec_match(true);
    Ok(repo.diff_tree_to_workdir_with_index(Some(base), Some(&mut opts))?)
}

pub fn file_diff(path: &str, file: &str, ignore: bool) -> AppResult<FileDiff> {
    let repo = super::repo::open(path)?;
    let base = base_tree(&repo)?;
    let diff = working_diff(&repo, &base, file, ignore)?;
    if diff.deltas().len() == 0 {
        let is_audio = super::audio::is_audio_path(file);
        let is_video = super::audio::is_video_path(file);
        return Ok(FileDiff {
            path: file.into(),
            old_path: None,
            status: "modified".into(),
            hunks: vec![],
            is_binary: super::diff::is_image_path(file)
                || super::diff::is_pdf_path(file)
                || super::diff::is_font_path(file)
                || is_audio
                || is_video,
            is_image: super::diff::is_image_path(file),
            is_pdf: super::diff::is_pdf_path(file),
            is_font: super::diff::is_font_path(file),
            is_audio,
            is_video,
            old_image: None,
            new_image: None,
            additions: 0,
            deletions: 0,
            old_bytes: None,
            new_bytes: None,
        });
    }
    super::diff::file_diff_from(&repo, &diff, 0, true)
}

fn line_key(line: &git2::DiffLine<'_>) -> Option<String> {
    let (kind, number) = match line.origin() {
        '+' => ("addition", line.new_lineno()?),
        '-' => ("deletion", line.old_lineno()?),
        _ => return None,
    };
    Some(format!(
        "{kind}:{number}:{}",
        String::from_utf8_lossy(line.content()).trim_end_matches('\n')
    ))
}

fn selected_bytes(
    repo: &Repository,
    diff: &Diff<'_>,
    selection: &SelectionFile,
) -> AppResult<Vec<u8>> {
    let delta = diff
        .get_delta(0)
        .ok_or_else(|| AppError::other("Selected file no longer has changes"))?;
    if diff.deltas().len() != 1
        || delta.flags().is_binary()
        || !matches!(
            delta.status(),
            git2::Delta::Modified
                | git2::Delta::Added
                | git2::Delta::Deleted
                | git2::Delta::Untracked
        )
    {
        return Err(AppError::other("This file must be selected as a whole"));
    }
    let patch = Patch::from_diff(diff, 0)?
        .ok_or_else(|| AppError::other("No text patch for selected file"))?;
    let mut keys = Vec::new();
    for h in 0..patch.num_hunks() {
        let (_, count) = patch.hunk(h)?;
        for l in 0..count {
            if let Some(key) = line_key(&patch.line_in_hunk(h, l)?) {
                keys.push(key);
            }
        }
    }
    let selected: HashSet<_> = selection.selected_lines.iter().cloned().collect();
    if keys != selection.expected_lines
        || selected.is_empty()
        || selected.iter().any(|key| !keys.contains(key))
    {
        return Err(AppError::other(format!(
            "{} changed; select its changes again",
            selection.file
        )));
    }
    let old = if delta.old_file().id().is_zero() {
        vec![]
    } else {
        repo.find_blob(delta.old_file().id())?.content().to_vec()
    };
    let old_lines: Vec<_> = old.split_inclusive(|byte| *byte == b'\n').collect();
    let mut cursor = 0;
    let mut result = Vec::new();
    for h in 0..patch.num_hunks() {
        let (hunk, count) = patch.hunk(h)?;
        let start = hunk.old_start().saturating_sub(1) as usize;
        for line in &old_lines[cursor..start] {
            result.extend_from_slice(line);
        }
        cursor = start;
        for l in 0..count {
            let line = patch.line_in_hunk(h, l)?;
            let included = line_key(&line).is_some_and(|key| selected.contains(&key));
            match line.origin() {
                '+' if included => {
                    if !result.is_empty() && !result.ends_with(b"\n") {
                        result.push(b'\n');
                    }
                    result.extend_from_slice(line.content());
                }
                '-' => {
                    if !included {
                        result.extend_from_slice(old_lines[cursor]);
                    }
                    cursor += 1;
                }
                ' ' => {
                    result.extend_from_slice(old_lines[cursor]);
                    cursor += 1;
                }
                _ => {}
            }
        }
    }
    for line in &old_lines[cursor..] {
        result.extend_from_slice(line);
    }
    Ok(result)
}

fn selected_index(repo: &Repository, files: &[SelectionFile]) -> AppResult<Index> {
    let base = base_tree(repo)?;
    let mut index = repo.index()?;
    if index.has_conflicts() {
        return Err(AppError::other("Resolve conflicts before committing"));
    }
    index.read_tree(&base)?;
    let mut seen = HashSet::new();
    for file in files {
        let relative = Path::new(&file.file);
        if relative.is_absolute()
            || relative
                .components()
                .any(|part| !matches!(part, std::path::Component::Normal(_)))
            || !seen.insert(&file.file)
        {
            return Err(AppError::other("Invalid commit selection path"));
        }
        let metadata = repo
            .workdir()
            .ok_or_else(|| AppError::other("bare repository"))?
            .join(relative)
            .symlink_metadata();
        let exists = match metadata {
            Ok(_) => true,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => false,
            Err(error) => return Err(error.into()),
        };
        if file.all {
            if let Some(old) = file.old_path.as_deref().filter(|old| *old != file.file) {
                let old_relative = Path::new(old);
                if old_relative.is_absolute()
                    || old_relative
                        .components()
                        .any(|part| !matches!(part, std::path::Component::Normal(_)))
                {
                    return Err(AppError::other("Invalid original commit selection path"));
                }
                index.remove_path(old_relative)?;
            }
            if exists {
                index.add_path(relative)?;
            } else {
                index.remove_path(relative)?;
            }
            continue;
        }
        let diff = working_diff(repo, &base, &file.file, false)?;
        let bytes = selected_bytes(repo, &diff, file)?;
        // Use Git's worktree entry for new-file mode and the HEAD entry for deletions.
        if exists {
            index.add_path(relative)?;
        }
        let mut entry = index
            .get_path(relative, 0)
            .ok_or_else(|| AppError::other("No index entry for selected file"))?;
        entry.id = repo.blob(&bytes)?;
        entry.file_size = bytes
            .len()
            .try_into()
            .map_err(|_| AppError::other("Selected file is too large"))?;
        index.add(&entry)?;
    }
    Ok(index)
}

pub fn patch(path: &str, files: &[SelectionFile]) -> AppResult<String> {
    let repo = super::repo::open(path)?;
    let base = base_tree(&repo)?;
    let index = selected_index(&repo, files)?;
    let diff = repo.diff_tree_to_index(Some(&base), Some(&index), None)?;
    let mut bytes = Vec::new();
    diff.print(DiffFormat::Patch, |_, _, line| {
        if matches!(line.origin(), '+' | '-' | ' ') {
            bytes.push(line.origin() as u8);
        }
        bytes.extend_from_slice(line.content());
        true
    })?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn discard_line(
    path: &str,
    file: &str,
    kind: &str,
    line_no: u32,
    expected_key: &str,
) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let base = base_tree(&repo)?;
    let diff = working_diff(&repo, &base, file, false)?;
    let (hunk, line) = super::stage::locate_line(&diff, kind, line_no)?;
    let current = Patch::from_diff(&diff, 0)?
        .ok_or_else(|| AppError::other("No text patch for selected file"))?;
    if line_key(&current.line_in_hunk(hunk, line)?).as_deref() != Some(expected_key) {
        return Err(AppError::other(
            "The line changed; select it again before discarding",
        ));
    }
    let (_, count) = current.hunk(hunk)?;
    let mut selected = vec![line];
    if let Some(partner) = super::stage::pair_partner(&current, hunk, count, line)? {
        selected.push(partner);
    }
    let text = super::stage::single_line_patch(&diff, hunk, &selected, true)?;
    let patch = Diff::from_buffer(text.as_bytes())?;
    repo.apply(&patch, git2::ApplyLocation::WorkDir, None)?;
    Ok(())
}

pub fn commit(
    path: &str,
    message: Option<&str>,
    amend: bool,
    files: &[SelectionFile],
    allow_empty: bool,
) -> AppResult<String> {
    let _guard = COMMIT_SELECTION_LOCK
        .lock()
        .map_err(|_| AppError::other("Commit selection lock failed"))?;
    let repo = super::repo::open(path)?;
    if !matches!(
        repo.state(),
        git2::RepositoryState::Clean | git2::RepositoryState::Merge
    ) {
        return Err(AppError::other(
            "Use the operation's Continue action before committing selected changes",
        ));
    }
    if repo.state() == git2::RepositoryState::Merge {
        let status = super::repo::status(path)?;
        if status
            .files
            .iter()
            .filter(|entry| entry.staged.is_some())
            .any(|entry| !files.iter().any(|file| file.file == entry.path && file.all))
        {
            return Err(AppError::other(
                "Include every resolved file to complete the merge",
            ));
        }
    }
    let index_path = repo.path().join("index");
    let original = match std::fs::read(&index_path) {
        Ok(bytes) => Some(bytes),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
        Err(error) => return Err(error.into()),
    };
    let mut index = selected_index(&repo, files)?;
    if !amend
        && !allow_empty
        && repo.state() == git2::RepositoryState::Clean
        && index.write_tree()? == base_tree(&repo)?.id()
    {
        return Err(AppError::other("Select changes before committing"));
    }
    index.write()?;
    drop(index);
    let outcome = if amend {
        super::commit::amend(path, message, false)
    } else {
        super::commit::commit(path, message.unwrap_or_default(), false)
    };
    if outcome.is_err() {
        let restored = restore_index(&index_path, original.as_deref());
        if let Err(error) = restored {
            return Err(AppError::other(format!(
                "Commit failed and the original index could not be restored: {error}"
            )));
        }
    }
    outcome
}

fn restore_index(path: &Path, original: Option<&[u8]>) -> std::io::Result<()> {
    let lock_path = path.with_extension("lock");
    let mut lock = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&lock_path)?;
    let outcome = if let Some(bytes) = original {
        let written = lock.write_all(bytes).and_then(|_| lock.sync_all());
        drop(lock);
        written.and_then(|_| std::fs::rename(&lock_path, path))
    } else {
        drop(lock);
        match std::fs::remove_file(path) {
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            result => result,
        }
    };
    let _ = std::fs::remove_file(lock_path);
    outcome
}
