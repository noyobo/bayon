use std::collections::{HashMap, HashSet};

use git2::{Oid, Repository, Sort};

use crate::error::AppResult;

use super::types::{
    CommitInfo, HistoryPage, HistoryPosition, HistoryQuery, HistorySearch, HistorySearchQuery,
    RefInfo, SignatureInfo,
};

pub const SEARCH_MATCH_CAP: usize = 1000;

fn signature_info(sig: &git2::Signature) -> SignatureInfo {
    SignatureInfo {
        name: sig.name().unwrap_or("").to_string(),
        email: sig.email().unwrap_or("").to_string(),
        time: sig.when().seconds(),
    }
}

struct StashEntry {
    oid: Oid,
    index: usize,
    message: String,
}

fn stash_entries(repo: &Repository) -> Vec<StashEntry> {
    let Ok(reflog) = repo.reflog("refs/stash") else {
        return Vec::new();
    };
    reflog
        .iter()
        .enumerate()
        .map(|(index, entry)| StashEntry {
            oid: entry.id_new(),
            index,
            message: entry.message().unwrap_or("").to_string(),
        })
        .collect()
}

struct StashWalk {
    commits: HashSet<Oid>,
    skipped: HashSet<Oid>,
}

fn push_stashes(repo: &Repository, walk: &mut git2::Revwalk) -> StashWalk {
    let mut commits = HashSet::new();
    let mut skipped = HashSet::new();
    for entry in stash_entries(repo) {
        let Ok(commit) = repo.find_commit(entry.oid) else {
            continue;
        };
        if walk.push(entry.oid).is_err() {
            continue;
        }
        commits.insert(entry.oid);
        skipped.extend(commit.parent_ids().skip(1));
    }
    StashWalk { commits, skipped }
}

fn ref_decorations(repo: &Repository) -> HashMap<Oid, Vec<RefInfo>> {
    let mut map: HashMap<Oid, Vec<RefInfo>> = HashMap::new();
    for entry in stash_entries(repo) {
        map.entry(entry.oid).or_default().push(RefInfo {
            kind: "stash".to_string(),
            name: format!("stash@{{{}}}", entry.index),
            shorthand: entry.message,
        });
    }
    if let Ok(refs) = repo.references() {
        for reference in refs.flatten() {
            let name = reference.name().unwrap_or("").to_string();
            let shorthand = reference.shorthand().unwrap_or("").to_string();
            let kind = if name.starts_with("refs/heads/") {
                "localBranch"
            } else if name.starts_with("refs/remotes/") {
                "remoteBranch"
            } else if name.starts_with("refs/tags/") {
                "tag"
            } else {
                continue;
            };
            let target = reference
                .peel_to_commit()
                .ok()
                .map(|c| c.id())
                .or_else(|| reference.target());
            if let Some(oid) = target {
                map.entry(oid).or_default().push(RefInfo {
                    kind: kind.to_string(),
                    name,
                    shorthand,
                });
            }
        }
    }
    map
}

pub fn commit_info(
    repo: &Repository,
    commit: &git2::Commit,
    decorations: &HashMap<Oid, Vec<RefInfo>>,
    head_oid: Option<Oid>,
) -> CommitInfo {
    let oid = commit.id();
    let _ = repo;
    CommitInfo {
        oid: oid.to_string(),
        short_oid: oid.to_string()[..8.min(oid.to_string().len())].to_string(),
        summary: commit.summary().unwrap_or("").to_string(),
        body: commit.body().unwrap_or("").to_string(),
        author: signature_info(&commit.author()),
        committer: signature_info(&commit.committer()),
        parents: commit.parent_ids().map(|p| p.to_string()).collect(),
        refs: decorations.get(&oid).cloned().unwrap_or_default(),
        is_head: head_oid == Some(oid),
    }
}

/// Walk tips for `refs`, mirroring Cursor's SCM graph: the caller picks the refs
/// (current branch + upstream + base), and an empty list means every ref.
///
/// Unresolvable refs are skipped — a stale upstream should not blank the graph —
/// but a list where nothing resolves propagates the error instead of silently
/// falling back to every ref. The unborn HEAD tip is an empty walk, not an error.
fn open_walk<'r>(
    repo: &'r Repository,
    refs: &[String],
) -> AppResult<(git2::Revwalk<'r>, StashWalk)> {
    open_walk_sorted(repo, refs, true)
}

fn open_walk_sorted<'r>(
    repo: &'r Repository,
    refs: &[String],
    sorted: bool,
) -> AppResult<(git2::Revwalk<'r>, StashWalk)> {
    let mut walk = repo.revwalk()?;
    if sorted {
        walk.set_sorting(Sort::TOPOLOGICAL | Sort::TIME)?;
    }
    if refs.is_empty() {
        let _ = walk.push_glob("refs/heads/*");
        let _ = walk.push_glob("refs/remotes/*");
        let _ = walk.push_glob("refs/tags/*");
        let _ = walk.push_head();
        let stashes = push_stashes(repo, &mut walk);
        return Ok((walk, stashes));
    }

    let mut last_error = None;
    let mut pushed = false;
    for name in refs {
        match resolve_tip(repo, name) {
            Ok(oid) => {
                walk.push(oid)?;
                pushed = true;
            }
            Err(_) if is_unborn_tip(repo, name) => {}
            Err(error) => last_error = Some(error),
        }
    }
    if let (false, Some(error)) = (pushed, last_error) {
        return Err(error);
    }
    Ok((
        walk,
        StashWalk {
            commits: HashSet::new(),
            skipped: HashSet::new(),
        },
    ))
}

fn is_unborn_tip(repo: &Repository, name: &str) -> bool {
    if !matches!(repo.head(), Err(error) if error.code() == git2::ErrorCode::UnbornBranch) {
        return false;
    }
    if name == "HEAD" {
        return true;
    }
    let Ok(head) = repo.find_reference("HEAD") else {
        return false;
    };
    head.symbolic_target().is_some_and(|target| {
        name == target || target.strip_prefix("refs/heads/") == Some(name)
    })
}

fn resolve_tip(repo: &Repository, name: &str) -> AppResult<Oid> {
    if name == "HEAD" {
        return Ok(repo.head()?.peel_to_commit()?.id());
    }
    let reference = match super::branch::resolve_branch_ref(repo, name) {
        Ok(r) => r,
        Err(_) => repo.find_reference(name)?,
    };
    Ok(reference.peel_to_commit()?.id())
}

fn text_matches(commit: &git2::Commit, oid: Oid, needle: &str) -> bool {
    let hay = format!(
        "{} {} {}",
        commit.summary().unwrap_or(""),
        commit.body().unwrap_or(""),
        oid
    )
    .to_lowercase();
    hay.contains(needle)
}

fn author_matches(commit: &git2::Commit, needle: &str) -> bool {
    let sig = commit.author();
    let hay = format!("{} {}", sig.name().unwrap_or(""), sig.email().unwrap_or("")).to_lowercase();
    hay.contains(needle)
}

fn non_empty_lowercase(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_lowercase)
}

pub fn list(path: &str, query: HistoryQuery) -> AppResult<HistoryPage> {
    let repo = super::repo::open(path)?;
    let (walk, stashes) = open_walk(&repo, &query.refs)?;

    let decorations = ref_decorations(&repo);
    let head_oid = repo.head().ok().and_then(|h| h.target());

    let search = non_empty_lowercase(query.search.as_deref());
    let author = non_empty_lowercase(query.author.as_deref());
    let filtered = search.is_some() || author.is_some();

    let mut commits = Vec::with_capacity(query.limit);
    let mut matched = 0usize;
    let mut has_more = false;

    for oid in walk.flatten() {
        if stashes.skipped.contains(&oid) {
            continue;
        }
        if !filtered && matched < query.skip {
            matched += 1;
            continue;
        }

        let commit = match repo.find_commit(oid) {
            Ok(c) => c,
            Err(_) => continue,
        };

        if filtered {
            if let Some(q) = &search {
                if !text_matches(&commit, oid, q) {
                    continue;
                }
            }
            if let Some(a) = &author {
                if !author_matches(&commit, a) {
                    continue;
                }
            }
        }

        matched += 1;
        if matched <= query.skip {
            continue;
        }
        if commits.len() >= query.limit {
            has_more = true;
            break;
        }
        let mut info = commit_info(&repo, &commit, &decorations, head_oid);
        if stashes.commits.contains(&oid) {
            info.parents.truncate(1);
        }
        commits.push(info);
    }

    Ok(HistoryPage {
        commits,
        has_more,
        total: None,
    })
}

/// How many commits the same walk as `list` would yield (no sort — count only).
pub fn count(path: &str, refs: &[String]) -> AppResult<usize> {
    let repo = super::repo::open(path)?;
    let (walk, stashes) = open_walk_sorted(&repo, refs, false)?;
    Ok(walk
        .flatten()
        .filter(|oid| !stashes.skipped.contains(oid))
        .count())
}

/// Row index of `rev` in the same walk `list` builds — pass the scope's refs or
/// the index will not match the rendered list.
pub fn position(path: &str, rev: &str, refs: &[String]) -> AppResult<Option<HistoryPosition>> {
    let repo = super::repo::open(path)?;
    let Ok(object) = repo.revparse_single(rev) else {
        return Ok(None);
    };
    let Ok(commit) = object.peel_to_commit() else {
        return Ok(None);
    };
    let target = commit.id();

    let (walk, stashes) = open_walk(&repo, refs)?;

    for (index, oid) in walk
        .flatten()
        .filter(|oid| !stashes.skipped.contains(oid))
        .enumerate()
    {
        if oid == target {
            return Ok(Some(HistoryPosition {
                index,
                oid: oid.to_string(),
            }));
        }
    }
    Ok(None)
}

pub fn search(path: &str, query: HistorySearchQuery) -> AppResult<HistorySearch> {
    let repo = super::repo::open(path)?;
    let mut matches = Vec::new();
    let mut truncated = false;
    let needle = non_empty_lowercase(Some(query.search.as_str()));
    let author = non_empty_lowercase(query.author.as_deref());
    if needle.is_none() && author.is_none() {
        return Ok(HistorySearch { matches, truncated });
    }
    let (walk, stashes) = open_walk(&repo, &query.refs)?;

    for (index, oid) in walk
        .flatten()
        .filter(|oid| !stashes.skipped.contains(oid))
        .enumerate()
    {
        let Ok(commit) = repo.find_commit(oid) else {
            continue;
        };
        let text_ok = match &needle {
            Some(q) => text_matches(&commit, oid, q),
            None => true,
        };
        let author_ok = match &author {
            Some(a) => author_matches(&commit, a),
            None => true,
        };
        if text_ok && author_ok {
            if matches.len() >= SEARCH_MATCH_CAP {
                truncated = true;
                break;
            }
            matches.push(HistoryPosition {
                index,
                oid: oid.to_string(),
            });
        }
    }
    Ok(HistorySearch { matches, truncated })
}

pub fn file_history(path: &str, file: &str, limit: usize, skip: usize) -> AppResult<HistoryPage> {
    let repo = super::repo::open(path)?;
    let mut walk = repo.revwalk()?;
    walk.set_sorting(Sort::TOPOLOGICAL | Sort::TIME)?;
    walk.push_head()?;

    let decorations = ref_decorations(&repo);
    let head_oid = repo.head().ok().and_then(|h| h.target());
    let file_path = std::path::Path::new(file);
    let blob_of = |commit: &git2::Commit| -> Option<Oid> {
        commit
            .tree()
            .ok()?
            .get_path(file_path)
            .ok()
            .map(|entry| entry.id())
    };

    let mut commits = Vec::new();
    let mut has_more = false;
    let mut matched = 0usize;
    for oid in walk.flatten() {
        let Ok(commit) = repo.find_commit(oid) else {
            continue;
        };
        let current = blob_of(&commit);
        let parent_commit = commit.parent(0).ok();
        let parent = parent_commit.as_ref().and_then(&blob_of);
        let changed = match (current, parent) {
            (Some(c), Some(p)) => c != p,
            (Some(_), None) => true, // added here (or root commit)
            (None, Some(_)) => true, // deleted here
            (None, None) => false,
        };
        if !changed {
            continue;
        }
        matched += 1;
        if matched <= skip {
            continue;
        }
        if commits.len() >= limit {
            has_more = true;
            break;
        }
        commits.push(commit_info(&repo, &commit, &decorations, head_oid));
    }

    Ok(HistoryPage {
        commits,
        has_more,
        total: None,
    })
}

pub fn single(path: &str, oid: &str) -> AppResult<CommitInfo> {
    let repo = super::repo::open(path)?;
    let parsed = match git2::Oid::from_str(oid) {
        Ok(oid) => oid,
        Err(e) => {
            crate::logger::error(
                "git",
                "cmd",
                "history_commit invalid oid",
                Some(serde_json::json!({ "path": path, "oid": oid, "error": e.message() })),
            );
            return Err(e.into());
        }
    };
    let commit = match repo.find_commit(parsed) {
        Ok(commit) => commit,
        Err(e) => {
            crate::logger::error(
                "git",
                "cmd",
                "history_commit object not found",
                Some(serde_json::json!({
                    "path": path,
                    "oid": oid,
                    "error": e.message(),
                    "code": format!("{:?}", e.code()),
                })),
            );
            return Err(e.into());
        }
    };
    let decorations = ref_decorations(&repo);
    let head_oid = repo.head().ok().and_then(|h| h.target());
    Ok(commit_info(&repo, &commit, &decorations, head_oid))
}

/// Commits reachable from HEAD but not published on a remote.
///
/// Matches GitHub Desktop `localCommitSHAs` (`git-store.loadLocalCommits`):
/// - with upstream: `git log <upstream>..<branch>`
/// - without upstream, but remotes exist: `git log HEAD --not --remotes`
/// - no remotes: empty (Desktop `isLocalRepository`)
pub fn unpushed_oids(path: &str) -> AppResult<Vec<String>> {
    let repo = super::repo::open(path)?;
    let head = match repo.head() {
        Ok(h) if h.is_branch() => h,
        _ => return Ok(Vec::new()),
    };
    let local_oid = match head.target() {
        Some(oid) => oid,
        None => return Ok(Vec::new()),
    };
    let Some(name) = head.shorthand() else {
        return Ok(Vec::new());
    };
    let branch = match repo.find_branch(name, git2::BranchType::Local) {
        Ok(b) => b,
        Err(_) => return Ok(Vec::new()),
    };

    let mut walk = repo.revwalk()?;
    walk.set_sorting(Sort::TOPOLOGICAL | Sort::TIME)?;
    walk.push(local_oid)?;

    match branch.upstream() {
        Ok(upstream) => {
            let Some(upstream_oid) = upstream.get().target() else {
                return Ok(Vec::new());
            };
            if local_oid == upstream_oid {
                return Ok(Vec::new());
            }
            walk.hide(upstream_oid)?;
        }
        Err(_) => {
            if !hide_remote_tips(&repo, &mut walk)? {
                return Ok(Vec::new());
            }
        }
    }

    // ponytail: Desktop paginates local commits; a few hundred covers any realistic tip.
    const CAP: usize = 500;
    let mut out = Vec::new();
    for oid in walk {
        out.push(oid?.to_string());
        if out.len() >= CAP {
            break;
        }
    }
    Ok(out)
}

/// Each oid is HEAD or an ancestor of HEAD. A missing oid is not contained.
pub fn contained_in_head(path: &str, oids: &[String]) -> AppResult<Vec<bool>> {
    let repo = super::repo::open(path)?;
    let Ok(head_ref) = repo.head() else {
        return Ok(vec![false; oids.len()]);
    };
    let Ok(head_commit) = head_ref.peel_to_commit() else {
        return Ok(vec![false; oids.len()]);
    };
    let head = head_commit.id();
    let mut out = Vec::with_capacity(oids.len());
    for raw in oids {
        let Ok(oid) = Oid::from_str(raw) else {
            out.push(false);
            continue;
        };
        if oid == head {
            out.push(true);
            continue;
        }
        out.push(repo.graph_descendant_of(head, oid).unwrap_or(false));
    }
    Ok(out)
}

/// Hide every remote-tracking tip (`--not --remotes`). Returns false when there
/// are no remotes to hide (local-only repo → no Unpushed marks).
fn hide_remote_tips(repo: &Repository, walk: &mut git2::Revwalk<'_>) -> AppResult<bool> {
    let mut any = false;
    for entry in repo.branches(Some(git2::BranchType::Remote))? {
        let (branch, _) = entry?;
        if branch.name()?.is_some_and(|n| n.ends_with("/HEAD")) {
            continue;
        }
        if let Some(oid) = branch.get().target() {
            walk.hide(oid)?;
            any = true;
        }
    }
    Ok(any)
}
