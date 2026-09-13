use std::collections::HashMap;
use std::path::Path;

use git2::{BlameOptions, Oid, Repository};
use serde::Serialize;

use crate::error::{AppError, AppResult};

const MAX_BLAME_BYTES: usize = 5 * 1024 * 1024;

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BlameHunk {
    pub oid: String,
    pub short_oid: String,
    pub summary: String,
    pub author_name: String,
    pub author_email: String,
    pub time: i64,
    pub start_line: usize,
    pub line_count: usize,
    pub committed: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileBlame {
    pub path: String,
    pub rev: Option<String>,
    pub lines: Vec<String>,
    pub hunks: Vec<BlameHunk>,
}

pub fn blame_file(path: &str, file: &str, rev: Option<&str>) -> AppResult<FileBlame> {
    let repo = super::repo::open(path)?;
    let (newest, blame_path, content) = match rev {
        Some(rev) => {
            let start = repo.revparse_single(rev)?.peel_to_commit()?;
            let (oid, blame_path, bytes) = last_commit_with_file(&repo, file, start)?;
            (Some(oid), blame_path, bytes)
        }
        None => match file_on_disk(&repo, file) {
            Ok(bytes) => (None, path_in_head_or_rename_source(&repo, file), bytes),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
                let head = repo.head()?.peel_to_commit()?;
                let (oid, blame_path, bytes) = last_commit_with_file(&repo, file, head)?;
                (Some(oid), blame_path, bytes)
            }
            Err(err) => return Err(err.into()),
        },
    };

    // Empty files have no lines to blame
    if content.is_empty() {
        return Ok(FileBlame {
            path: file.to_string(),
            rev: newest.map(|oid| oid.to_string()),
            lines: Vec::new(),
            hunks: Vec::new(),
        });
    }

    if content.len() > MAX_BLAME_BYTES {
        return Err(AppError::other(format!(
            "{file} is too large to blame ({} MB)",
            content.len() / (1024 * 1024)
        )));
    }
    if content.contains(&0) {
        return Err(AppError::other(format!("{file} is a binary file")));
    }

    let mut opts = BlameOptions::new();
    if let Some(oid) = newest {
        opts.newest_commit(oid);
    }
    let committed_blame = repo.blame_file(Path::new(&blame_path), Some(&mut opts))?;
    let blame = if newest.is_none() {
        committed_blame.blame_buffer(&content)?
    } else {
        committed_blame
    };

    let text = String::from_utf8_lossy(&content);
    let mut lines: Vec<String> = text.split('\n').map(str::to_string).collect();
    if lines.last().is_some_and(String::is_empty) {
        lines.pop();
    }

    // libgit2's blame_buffer splits hunks by copying the commit id and leaving
    // final_signature NULL. git2 then panics in Signature::name_bytes. Author
    // comes from the commit object instead.
    let mut authors: HashMap<Oid, (String, String, i64, String)> = HashMap::new();
    let mut hunks: Vec<BlameHunk> = blame
        .iter()
        .map(|hunk| {
            let oid = hunk.final_commit_id();
            let committed = !oid.is_zero();
            let (author_name, author_email, time, summary) = if committed {
                authors
                    .entry(oid)
                    .or_insert_with(|| match repo.find_commit(oid) {
                        Ok(commit) => {
                            let signature = commit.author();
                            (
                                signature.name().unwrap_or("").to_string(),
                                signature.email().unwrap_or("").to_string(),
                                signature.when().seconds(),
                                commit.summary().unwrap_or("").to_string(),
                            )
                        }
                        Err(_) => uncommitted_meta(),
                    })
                    .clone()
            } else {
                uncommitted_meta()
            };
            let oid_text = oid.to_string();
            BlameHunk {
                short_oid: oid_text[..7].to_string(),
                oid: oid_text,
                summary,
                author_name,
                author_email,
                time,
                start_line: hunk.final_start_line(),
                line_count: hunk.lines_in_hunk(),
                committed,
            }
        })
        .collect();
    hunks.sort_by_key(|hunk| hunk.start_line);

    Ok(FileBlame {
        path: file.to_string(),
        rev: newest.map(|oid| oid.to_string()),
        lines,
        hunks,
    })
}

fn uncommitted_meta() -> (String, String, i64, String) {
    (
        "Not committed yet".to_string(),
        String::new(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or_default(),
        "Uncommitted changes".to_string(),
    )
}

fn path_in_head_or_rename_source(repo: &Repository, file: &str) -> String {
    let Ok(head) = repo.head().and_then(|h| h.peel_to_commit()) else {
        return file.to_string();
    };
    if blob_at(repo, &head, file).is_some() {
        return file.to_string();
    }
    rename_source_from_head(repo, &head, file).unwrap_or_else(|| file.to_string())
}

fn rename_source_from_head(
    repo: &Repository,
    head: &git2::Commit<'_>,
    file: &str,
) -> Option<String> {
    let tree = head.tree().ok()?;
    let mut opts = git2::DiffOptions::new();
    opts.include_untracked(true).show_untracked_content(true);
    let mut diff = repo
        .diff_tree_to_workdir_with_index(Some(&tree), Some(&mut opts))
        .ok()?;
    find_rename_source(&mut diff, file, true)
}

fn rename_source_in_commit(
    repo: &Repository,
    commit: &git2::Commit<'_>,
    file: &str,
) -> Option<String> {
    if commit.parent_count() == 0 {
        return None;
    }
    let parent = commit.parent(0).ok()?;
    if blob_at(repo, &parent, file).is_some() || blob_at(repo, commit, file).is_none() {
        return None;
    }
    let old_tree = parent.tree().ok()?;
    let new_tree = commit.tree().ok()?;
    let mut diff = repo
        .diff_tree_to_tree(Some(&old_tree), Some(&new_tree), None)
        .ok()?;
    find_rename_source(&mut diff, file, false)
}

fn find_rename_source(diff: &mut git2::Diff<'_>, file: &str, untracked: bool) -> Option<String> {
    let mut find = git2::DiffFindOptions::new();
    find.renames(true);
    if untracked {
        find.for_untracked(true);
    }
    diff.find_similar(Some(&mut find)).ok()?;
    for delta in diff.deltas() {
        let new_path = delta.new_file().path()?;
        if new_path != Path::new(file) {
            continue;
        }
        let old_path = delta.old_file().path()?;
        if old_path != new_path {
            return Some(old_path.to_string_lossy().into_owned());
        }
    }
    None
}

fn file_on_disk(repo: &Repository, file: &str) -> std::io::Result<Vec<u8>> {
    let workdir = repo.workdir().ok_or_else(|| {
        std::io::Error::new(
            std::io::ErrorKind::NotFound,
            "bare repositories have no working copy to blame",
        )
    })?;
    std::fs::read(workdir.join(file))
}

fn blob_at(repo: &Repository, commit: &git2::Commit<'_>, file: &str) -> Option<Vec<u8>> {
    let entry = commit.tree().ok()?.get_path(Path::new(file)).ok()?;
    repo.find_blob(entry.id())
        .ok()
        .map(|blob| blob.content().to_vec())
}

/// First-parent walk from `start` to the last commit whose tree still has `file`.
/// A deleting commit does not contain the path; its parent usually does.
/// If `file` is a later name, follow whole-file renames back from a tip that still has it.
fn last_commit_with_file(
    repo: &Repository,
    file: &str,
    start: git2::Commit<'_>,
) -> AppResult<(Oid, String, Vec<u8>)> {
    if let Some(found) = walk_exact_path(repo, file, start.clone()) {
        return Ok(found);
    }
    let tip = tip_with_path(repo, file)
        .ok_or_else(|| AppError::other(format!("{file} does not exist")))?;
    let mapped = map_path_back(repo, file, &tip, &start).unwrap_or_else(|| file.to_string());
    walk_exact_path(repo, &mapped, start)
        .ok_or_else(|| AppError::other(format!("{file} does not exist")))
}

fn walk_exact_path(
    repo: &Repository,
    file: &str,
    start: git2::Commit<'_>,
) -> Option<(Oid, String, Vec<u8>)> {
    let mut commit = start;
    loop {
        if let Some(bytes) = blob_at(repo, &commit, file) {
            return Some((commit.id(), file.to_string(), bytes));
        }
        if commit.parent_count() == 0 {
            return None;
        }
        commit = commit.parent(0).ok()?;
    }
}

fn tip_with_path<'repo>(repo: &'repo Repository, file: &str) -> Option<git2::Commit<'repo>> {
    if let Ok(head) = repo.head().and_then(|h| h.peel_to_commit()) {
        if blob_at(repo, &head, file).is_some() {
            return Some(head);
        }
    }
    for reference in repo.references().ok()?.flatten() {
        let Ok(commit) = reference.peel_to_commit() else {
            continue;
        };
        if blob_at(repo, &commit, file).is_some() {
            return Some(commit);
        }
    }
    None
}

fn map_path_back(
    repo: &Repository,
    file: &str,
    tip: &git2::Commit<'_>,
    target: &git2::Commit<'_>,
) -> Option<String> {
    let mut path = file.to_string();
    let mut commit = tip.clone();
    loop {
        if commit.id() == target.id() {
            return Some(path);
        }
        if commit.parent_count() == 0 {
            return None;
        }
        if let Some(old) = rename_source_in_commit(repo, &commit, &path) {
            path = old;
        }
        commit = commit.parent(0).ok()?;
    }
}
