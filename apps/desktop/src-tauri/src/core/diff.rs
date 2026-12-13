use base64::Engine;
use git2::{Delta, Diff, DiffOptions, Patch, Repository};

use crate::error::{AppError, AppResult};

use super::types::{CommitFileInfo, DiffHunk, DiffLine, FileDiff};

const IMAGE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg", "avif", "tif", "tiff", "heic", "heif",
];

const PDF_EXTENSIONS: &[&str] = &["pdf"];

const FONT_EXTENSIONS: &[&str] = &["ttf", "otf", "woff", "woff2"];

fn has_extension(path: &str, extensions: &[&str]) -> bool {
    path.rsplit('.')
        .next()
        .map(|ext| extensions.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn is_image_path(path: &str) -> bool {
    has_extension(path, IMAGE_EXTENSIONS)
}

pub fn is_pdf_path(path: &str) -> bool {
    has_extension(path, PDF_EXTENSIONS)
}

pub fn is_font_path(path: &str) -> bool {
    has_extension(path, FONT_EXTENSIONS)
}

#[derive(Clone, Copy, PartialEq)]
pub enum DiffTarget {
    Unstaged,
    Staged,
}

pub(crate) fn base_opts(
    file: Option<&str>,
    context_lines: u32,
    ignore_whitespace: bool,
) -> DiffOptions {
    let mut opts = DiffOptions::new();
    let context_lines = context_lines.min(10_000_000);
    opts.context_lines(context_lines)
        .include_untracked(true)
        .show_untracked_content(true)
        .recurse_untracked_dirs(true);
    if ignore_whitespace {
        opts.ignore_whitespace(true);
    }
    if let Some(f) = file {
        opts.pathspec(f);
    }
    opts
}

fn make_diff<'a>(
    repo: &'a Repository,
    target: DiffTarget,
    file: Option<&str>,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<Diff<'a>> {
    let mut opts = base_opts(file, context_lines, ignore_whitespace);
    let diff = match target {
        DiffTarget::Unstaged => repo.diff_index_to_workdir(None, Some(&mut opts))?,
        DiffTarget::Staged => {
            let head_tree = repo.head().ok().and_then(|h| h.peel_to_tree().ok());
            repo.diff_tree_to_index(head_tree.as_ref(), None, Some(&mut opts))?
        }
    };
    Ok(diff)
}

fn hunks_from_patch(patch: &Patch) -> AppResult<(Vec<DiffHunk>, u32, u32)> {
    let mut hunks = Vec::with_capacity(patch.num_hunks());
    let mut additions = 0u32;
    let mut deletions = 0u32;
    for h in 0..patch.num_hunks() {
        let (hunk, line_count) = patch.hunk(h)?;
        let mut lines = Vec::with_capacity(line_count);
        for l in 0..line_count {
            let line = patch.line_in_hunk(h, l)?;
            if matches!(line.origin(), '<' | '>' | '=') {
                continue; // "\ No newline at end of file" markers — not real lines
            }
            let kind = match line.origin() {
                '+' => {
                    additions += 1;
                    "addition"
                }
                '-' => {
                    deletions += 1;
                    "deletion"
                }
                _ => "context",
            };
            lines.push(DiffLine {
                kind: kind.to_string(),
                old_line_no: line.old_lineno(),
                new_line_no: line.new_lineno(),
                content: String::from_utf8_lossy(line.content())
                    .trim_end_matches('\n')
                    .to_string(),
            });
        }
        hunks.push(DiffHunk {
            header: String::from_utf8_lossy(hunk.header())
                .trim_end()
                .to_string(),
            old_start: hunk.old_start(),
            old_lines: hunk.old_lines(),
            new_start: hunk.new_start(),
            new_lines: hunk.new_lines(),
            lines,
        });
    }
    Ok((hunks, additions, deletions))
}

const MAX_IMAGE_BYTES: usize = 10 * 1024 * 1024;

/// Smudged, because in a Git LFS repository the blob is pointer text and would
/// reach the webview as an image that cannot decode.
fn blob_base64(repo: &Repository, path: &str, oid: git2::Oid) -> Option<String> {
    if oid.is_zero() {
        return None;
    }
    let bytes = super::checkout::smudged_capped(repo, path, oid, MAX_IMAGE_BYTES).ok()??;
    Some(base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn workdir_base64(repo: &Repository, path: &str) -> Option<String> {
    let full = repo.workdir()?.join(path);
    let meta = std::fs::metadata(&full).ok()?;
    if meta.len() > MAX_IMAGE_BYTES as u64 {
        return None;
    }
    std::fs::read(full)
        .ok()
        .map(|bytes| base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn delta_summary(delta: &git2::DiffDelta) -> (String, Option<String>, String) {
    let new_path = delta
        .new_file()
        .path()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let old_path = delta
        .old_file()
        .path()
        .map(|p| p.to_string_lossy().to_string())
        .filter(|p| *p != new_path && delta.status() == Delta::Renamed);
    let status = match delta.status() {
        Delta::Added | Delta::Copied | Delta::Untracked => "new",
        Delta::Deleted => "deleted",
        Delta::Renamed => "renamed",
        _ => "modified",
    }
    .to_string();
    (new_path, old_path, status)
}

/// Bytes for one side of a delta. Workdir side reads the file on disk; otherwise blob/size.
fn side_bytes(repo: &Repository, file: &git2::DiffFile, from_workdir: bool) -> Option<u64> {
    if from_workdir {
        let path = file.path()?;
        return std::fs::metadata(repo.workdir()?.join(path))
            .ok()
            .map(|m| m.len());
    }
    if file.id().is_zero() {
        return None;
    }
    let reported = file.size();
    if reported > 0 {
        return Some(reported);
    }
    repo.find_blob(file.id()).ok().map(|b| b.size() as u64)
}

pub(crate) fn file_diff_from(
    repo: &Repository,
    diff: &Diff,
    delta_index: usize,
    workdir_new: bool,
) -> AppResult<FileDiff> {
    let delta = diff
        .get_delta(delta_index)
        .ok_or_else(|| AppError::other("delta out of range"))?;
    let (new_path, old_path, status) = delta_summary(&delta);

    let is_image = is_image_path(&new_path);
    let is_pdf = is_pdf_path(&new_path);
    let is_font = is_font_path(&new_path);
    let is_audio = super::audio::is_audio_path(&new_path);
    let is_video = super::audio::is_video_path(&new_path);
    // Every media preview is binary by nature, even when libgit2's content sniff
    // would not flag it (e.g. an ASCII-heavy MP3). Force the flag so the front
    // end never treats an audio/video/PDF/font file as an empty text diff.
    let is_binary =
        delta.flags().is_binary() || is_image || is_pdf || is_font || is_audio || is_video;
    // Audio and video are binary too, but their bytes are fetched on demand for
    // playback rather than shipped as base64, so they are excluded from preload.
    let is_media = is_image || is_pdf || is_font;

    let (hunks, additions, deletions) = if is_binary || is_media || is_audio || is_video {
        (Vec::new(), 0, 0)
    } else {
        match Patch::from_diff(diff, delta_index)? {
            Some(patch) => hunks_from_patch(&patch)?,
            None => (Vec::new(), 0, 0),
        }
    };

    let (old_image, new_image) = if is_media {
        let old_side = old_path.as_deref().unwrap_or(&new_path);
        let old = blob_base64(repo, old_side, delta.old_file().id());
        let new = if workdir_new {
            workdir_base64(repo, &new_path)
        } else {
            blob_base64(repo, &new_path, delta.new_file().id())
        };
        (old, new)
    } else {
        (None, None)
    };

    let old_bytes = side_bytes(repo, &delta.old_file(), false);
    let new_bytes = side_bytes(repo, &delta.new_file(), workdir_new);

    Ok(FileDiff {
        path: new_path,
        old_path,
        status,
        hunks,
        is_binary,
        is_image,
        is_pdf,
        is_font,
        is_audio,
        is_video,
        old_image,
        new_image,
        additions,
        deletions,
        old_bytes,
        new_bytes,
    })
}

pub fn file_diff(path: &str, file: &str, staged: bool, context_lines: u32) -> AppResult<FileDiff> {
    file_diff_with(path, file, staged, context_lines, false)
}

pub fn file_diff_with(
    path: &str,
    file: &str,
    staged: bool,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<FileDiff> {
    let repo = super::repo::open(path)?;
    let target = if staged {
        DiffTarget::Staged
    } else {
        DiffTarget::Unstaged
    };
    let diff = make_diff(&repo, target, Some(file), context_lines, ignore_whitespace)?;
    if diff.deltas().len() == 0 {
        let is_audio = super::audio::is_audio_path(file);
        let is_video = super::audio::is_video_path(file);
        return Ok(FileDiff {
            path: file.to_string(),
            old_path: None,
            status: "modified".into(),
            hunks: Vec::new(),
            is_binary: is_image_path(file)
                || is_pdf_path(file)
                || is_font_path(file)
                || is_audio
                || is_video,
            is_image: is_image_path(file),
            is_pdf: is_pdf_path(file),
            is_font: is_font_path(file),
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
    file_diff_from(&repo, &diff, 0, !staged)
}

fn commit_tree_diff<'a>(
    repo: &'a Repository,
    oid: &str,
    file: Option<&str>,
    old_path: Option<&str>,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<Diff<'a>> {
    let commit = repo.find_commit(git2::Oid::from_str(oid)?)?;
    let tree = commit.tree()?;
    let parent_tree = commit.parent(0).ok().map(|p| p.tree()).transpose()?;

    let mut opts = base_opts(file, context_lines, ignore_whitespace);
    if let Some(old) = old_path {
        opts.pathspec(old);
    }
    let mut diff = repo.diff_tree_to_tree(parent_tree.as_ref(), Some(&tree), Some(&mut opts))?;
    find_renames(&mut diff)?;
    Ok(diff)
}

fn find_renames(diff: &mut Diff<'_>) -> AppResult<()> {
    let mut options = git2::DiffFindOptions::new();
    options.renames(true);
    diff.find_similar(Some(&mut options))?;
    Ok(())
}

pub fn commit_diff_with(
    path: &str,
    oid: &str,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<Vec<FileDiff>> {
    let repo = super::repo::open(path)?;
    let diff = commit_tree_diff(&repo, oid, None, None, context_lines, ignore_whitespace)?;
    let count = diff.deltas().len();
    let mut result = Vec::with_capacity(count);
    for i in 0..count {
        result.push(file_diff_from(&repo, &diff, i, false)?);
    }
    Ok(result)
}

pub fn commit_files(path: &str, oid: &str) -> AppResult<Vec<CommitFileInfo>> {
    let repo = super::repo::open(path)?;
    files_of_commit(&repo, oid)
}

pub fn files_of_commit(repo: &Repository, oid: &str) -> AppResult<Vec<CommitFileInfo>> {
    let diff = commit_tree_diff(repo, oid, None, None, 0, false)?;
    let count = diff.deltas().len();
    let mut result = Vec::with_capacity(count);
    for i in 0..count {
        let delta = diff
            .get_delta(i)
            .ok_or_else(|| AppError::other("delta out of range"))?;
        let (new_path, old_path, status) = delta_summary(&delta);
        let is_binary = delta.flags().is_binary();
        let is_image = is_image_path(&new_path);
        let (additions, deletions) = if is_binary || is_image {
            (0, 0)
        } else {
            match Patch::from_diff(&diff, i)? {
                Some(patch) => {
                    let (_, adds, dels) = patch.line_stats()?;
                    (adds as u32, dels as u32)
                }
                None => (0, 0),
            }
        };
        result.push(CommitFileInfo {
            path: new_path,
            old_path,
            status,
            is_binary,
            is_image,
            additions,
            deletions,
            source_oid: None,
        });
    }
    Ok(result)
}

pub fn commit_file_diff(
    path: &str,
    oid: &str,
    file: &str,
    old_path: Option<&str>,
    context_lines: u32,
) -> AppResult<FileDiff> {
    commit_file_diff_with(path, oid, file, old_path, context_lines, false)
}

pub fn commit_file_diff_with(
    path: &str,
    oid: &str,
    file: &str,
    old_path: Option<&str>,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<FileDiff> {
    let repo = super::repo::open(path)?;
    let diff = commit_tree_diff(
        &repo,
        oid,
        Some(file),
        old_path,
        context_lines,
        ignore_whitespace,
    )?;
    let count = diff.deltas().len();
    for i in 0..count {
        let delta = diff
            .get_delta(i)
            .ok_or_else(|| AppError::other("delta out of range"))?;
        let matches_file = delta
            .new_file()
            .path()
            .map(|p| p.to_string_lossy() == file)
            .unwrap_or(false);
        if matches_file {
            return file_diff_from(&repo, &diff, i, false);
        }
    }
    let is_audio = super::audio::is_audio_path(file);
    let is_video = super::audio::is_video_path(file);
    Ok(FileDiff {
        path: file.to_string(),
        old_path: None,
        status: "modified".into(),
        hunks: Vec::new(),
        is_binary: is_image_path(file)
            || is_pdf_path(file)
            || is_font_path(file)
            || is_audio
            || is_video,
        is_image: is_image_path(file),
        is_pdf: is_pdf_path(file),
        is_font: is_font_path(file),
        is_audio,
        is_video,
        old_image: None,
        new_image: None,
        additions: 0,
        deletions: 0,
        old_bytes: None,
        new_bytes: None,
    })
}

pub fn range_diff_with(
    path: &str,
    from_oid: &str,
    to_oid: &str,
    context_lines: u32,
    ignore_whitespace: bool,
) -> AppResult<Vec<FileDiff>> {
    let repo = super::repo::open(path)?;
    let from_commit = repo.find_commit(git2::Oid::from_str(from_oid)?)?;
    let to_commit = repo.find_commit(git2::Oid::from_str(to_oid)?)?;
    let from_tree = from_commit.tree()?;
    let to_tree = to_commit.tree()?;

    let mut opts = base_opts(None, context_lines, ignore_whitespace);
    let mut diff = repo.diff_tree_to_tree(Some(&from_tree), Some(&to_tree), Some(&mut opts))?;
    find_renames(&mut diff)?;

    let count = diff.deltas().len();
    let mut result = Vec::with_capacity(count);
    for i in 0..count {
        result.push(file_diff_from(&repo, &diff, i, false)?);
    }
    Ok(result)
}

pub fn staged_patch_text(path: &str) -> AppResult<String> {
    let repo = super::repo::open(path)?;
    let diff = make_diff(&repo, DiffTarget::Staged, None, 3, false)?;
    let mut text = String::new();
    diff.print(git2::DiffFormat::Patch, |_d, _h, line| {
        match line.origin() {
            '+' | '-' | ' ' => text.push(line.origin()),
            _ => {}
        }
        text.push_str(&String::from_utf8_lossy(line.content()));
        true
    })?;
    Ok(text)
}

/// Both sides of a playable-media diff, as base64. `None` per side when that
/// side is missing or over the cap.
#[derive(serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaBytes {
    pub old: Option<String>,
    pub new: Option<String>,
}

/// Read both sides of a working-copy media diff (staged or unstaged) for
/// playback. Audio and video reuse the same on-demand byte channel.
pub fn media_bytes(path: &str, file: &str, staged: bool) -> AppResult<MediaBytes> {
    let repo = super::repo::open(path)?;
    let target = if staged {
        DiffTarget::Staged
    } else {
        DiffTarget::Unstaged
    };
    let diff = make_diff(&repo, target, Some(file), 3, false)?;
    let Some(delta) = diff.get_delta(0) else {
        return Ok(MediaBytes {
            old: None,
            new: None,
        });
    };
    let new_path = delta
        .new_file()
        .path()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let old_side = delta
        .old_file()
        .path()
        .map(|p| p.to_string_lossy().to_string())
        .filter(|p| p != &new_path)
        .unwrap_or_else(|| new_path.clone());

    let old = super::audio::media_base64(&repo, &old_side, delta.old_file().id());
    let new = if staged {
        super::audio::media_base64(&repo, &new_path, delta.new_file().id())
    } else {
        super::audio::media_base64_workdir(&repo, &new_path)
    };

    Ok(MediaBytes { old, new })
}

const MAX_EXPAND_BYTES: usize = 1024 * 1024;

fn looks_binary(bytes: &[u8]) -> bool {
    bytes.iter().take(8000).any(|b| *b == 0)
}

fn decode_expand_text(bytes: &[u8]) -> Option<String> {
    if bytes.len() > MAX_EXPAND_BYTES || looks_binary(bytes) {
        return None;
    }
    String::from_utf8(bytes.to_vec()).ok()
}

fn blob_text(repo: &Repository, path: &str, oid: git2::Oid) -> Option<String> {
    let bytes = super::checkout::smudged_capped(repo, path, oid, MAX_EXPAND_BYTES).ok()??;
    decode_expand_text(&bytes)
}

/// New-side file text for Expand / Show whole file. `None` if missing, binary, or >1MB.
pub fn file_text(
    path: &str,
    file: &str,
    rev: Option<&str>,
    staged: bool,
) -> AppResult<Option<String>> {
    let repo = super::repo::open(path)?;
    if let Some(rev) = rev {
        let commit = repo.find_commit(git2::Oid::from_str(rev)?)?;
        let Ok(entry) = commit.tree()?.get_path(std::path::Path::new(file)) else {
            return Ok(None);
        };
        return Ok(blob_text(&repo, file, entry.id()));
    }
    if staged {
        let index = repo.index()?;
        let Some(entry) = index.get_path(std::path::Path::new(file), 0) else {
            return Ok(None);
        };
        return Ok(blob_text(&repo, file, entry.id));
    }
    let Some(workdir) = repo.workdir() else {
        return Ok(None);
    };
    let full = workdir.join(file);
    let Ok(meta) = std::fs::metadata(&full) else {
        return Ok(None);
    };
    if meta.len() > MAX_EXPAND_BYTES as u64 {
        return Ok(None);
    }
    let bytes = std::fs::read(&full)?;
    Ok(decode_expand_text(&bytes))
}

/// Whether a path holds something a preview can read: absent, over the expand
/// cap, or present. Existence and size only — the previews ask this before
/// reading a megabyte, and to tell "deleted" apart from "binary" or "too large"
/// once a read comes back empty.
///
/// Size is the stored blob size (the working-tree length when reading the
/// worktree), so an LFS pointer reports the pointer, not its smudged content.
pub fn file_state(
    path: &str,
    file: &str,
    rev: Option<&str>,
    staged: bool,
) -> AppResult<&'static str> {
    let repo = super::repo::open(path)?;
    let size = if let Some(rev) = rev {
        let commit = repo.find_commit(git2::Oid::from_str(rev)?)?;
        let Ok(entry) = commit.tree()?.get_path(std::path::Path::new(file)) else {
            return Ok("missing");
        };
        let Ok(blob) = repo.find_blob(entry.id()) else {
            return Ok("missing");
        };
        blob.size() as u64
    } else if staged {
        let index = repo.index()?;
        let Some(entry) = index.get_path(std::path::Path::new(file), 0) else {
            return Ok("missing");
        };
        repo.find_blob(entry.id)?.size() as u64
    } else {
        let Some(workdir) = repo.workdir() else {
            return Ok("missing");
        };
        let Ok(meta) = std::fs::metadata(workdir.join(file)) else {
            return Ok("missing");
        };
        if !meta.is_file() {
            return Ok("missing");
        }
        meta.len()
    };
    Ok(if size > MAX_EXPAND_BYTES as u64 {
        "too_large"
    } else {
        "present"
    })
}

/// Cheap change detector for a working-tree file: modification time and length.
/// The HTML preview cannot re-serve an open page on every repository event, so
/// it asks whether *this* file moved before it reloads the iframe.
pub fn file_stamp(path: &str, file: &str) -> AppResult<Option<String>> {
    let repo = super::repo::open(path)?;
    let Some(workdir) = repo.workdir() else {
        return Ok(None);
    };
    let Ok(meta) = std::fs::metadata(workdir.join(file)) else {
        return Ok(None);
    };
    if !meta.is_file() {
        return Ok(None);
    }
    let mtime = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|since| since.as_nanos())
        .unwrap_or(0);
    Ok(Some(format!("{mtime}:{}", meta.len())))
}
