use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;

use git2::{Oid, Repository, RepositoryState, ResetType};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

use super::types::OpOutcome;

const JOURNAL_FILE: &str = "ANGKORGIT_OPERATION";
const JOURNAL_VERSION: u8 = 1;

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
enum OperationKind {
    CherryPick,
    Revert,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct OperationJournal {
    version: u8,
    kind: OperationKind,
    original_head: String,
    head_ref: Option<String>,
    expected_head: String,
    pending: Vec<String>,
    completed: usize,
    total: usize,
    record_origin: bool,
    prepared_head: Option<String>,
    needs_cleanup: bool,
}

impl OperationJournal {
    fn start(
        repo: &Repository,
        kind: OperationKind,
        pending: Vec<String>,
        record_origin: bool,
    ) -> AppResult<Self> {
        if repo.state() != RepositoryState::Clean {
            return Err(AppError::other("another Git operation is already in progress"));
        }
        if !super::repo::is_clean(repo)? {
            return Err(AppError::other(
                "working tree has uncommitted changes — commit or stash them first",
            ));
        }
        if pending.is_empty() {
            return Err(AppError::other("no commits were selected"));
        }
        for oid in &pending {
            repo.find_commit(Oid::from_str(oid)?)?;
        }
        super::commit::default_signature(repo)?;

        let head = repo.head()?;
        let head_oid = head
            .target()
            .ok_or_else(|| AppError::other("HEAD has no target"))?
            .to_string();
        let head_ref = (!repo.head_detached()?)
            .then(|| head.name().map(str::to_string))
            .flatten();
        let total = pending.len();
        Ok(Self {
            version: JOURNAL_VERSION,
            kind,
            original_head: head_oid.clone(),
            head_ref,
            expected_head: head_oid,
            pending,
            completed: 0,
            total,
            record_origin,
            prepared_head: None,
            needs_cleanup: false,
        })
    }
}

fn journal_path(repo: &Repository) -> PathBuf {
    repo.path().join(JOURNAL_FILE)
}

fn encode_journal(journal: &OperationJournal) -> AppResult<Vec<u8>> {
    serde_json::to_vec(journal)
        .map_err(|error| AppError::other(format!("could not encode operation state: {error}")))
}

fn create_journal(repo: &Repository, journal: &OperationJournal) -> AppResult<()> {
    let bytes = encode_journal(journal)?;
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(journal_path(repo))
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::AlreadyExists {
                AppError::other("another AngKorGit operation is already in progress")
            } else {
                error.into()
            }
        })?;
    file.write_all(&bytes)?;
    file.sync_all()?;
    Ok(())
}

fn save_journal(repo: &Repository, journal: &OperationJournal) -> AppResult<()> {
    let path = journal_path(repo);
    let temporary = path.with_extension("tmp");
    let mut file = fs::File::create(&temporary)?;
    file.write_all(&encode_journal(journal)?)?;
    file.sync_all()?;
    if let Err(error) = fs::rename(&temporary, &path) {
        if cfg!(windows) && path.exists() {
            fs::remove_file(&path)?;
            fs::rename(&temporary, &path)?;
        } else {
            return Err(error.into());
        }
    }
    Ok(())
}

fn load_journal(repo: &Repository) -> AppResult<OperationJournal> {
    let bytes = fs::read(journal_path(repo))
        .map_err(|_| AppError::other("no cherry-pick or revert operation is in progress"))?;
    let journal: OperationJournal = serde_json::from_slice(&bytes)
        .map_err(|error| AppError::other(format!("invalid operation state: {error}")))?;
    if journal.version != JOURNAL_VERSION {
        return Err(AppError::other("unsupported AngKorGit operation state"));
    }
    Ok(journal)
}

pub(crate) fn clear(repo: &Repository) -> AppResult<()> {
    match fs::remove_file(journal_path(repo)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

pub(crate) fn state_name(repo: &Repository) -> AppResult<Option<&'static str>> {
    if !journal_path(repo).exists() {
        return Ok(None);
    }
    Ok(Some(match load_journal(repo)?.kind {
        OperationKind::CherryPick => "cherrypick",
        OperationKind::Revert => "revert",
    }))
}

fn verify_head(repo: &Repository, journal: &OperationJournal) -> AppResult<Oid> {
    let detached = repo.head_detached()?;
    match (&journal.head_ref, detached) {
        (Some(expected), false) if repo.head()?.name() == Some(expected) => {}
        (None, true) => {}
        _ => {
            return Err(AppError::other(
                "HEAD moved to another branch — return to the operation branch first",
            ));
        }
    }
    repo.head()?
        .target()
        .ok_or_else(|| AppError::other("HEAD has no target"))
}

fn install_head(repo: &Repository, journal: &OperationJournal, oid: Oid) -> AppResult<()> {
    let current = verify_head(repo, journal)?;
    let expected = Oid::from_str(&journal.expected_head)?;
    if current != expected {
        return Err(AppError::other(
            "HEAD changed during the operation — refusing to overwrite it",
        ));
    }
    let log = match journal.kind {
        OperationKind::CherryPick => "cherry-pick: continue",
        OperationKind::Revert => "revert: continue",
    };
    match &journal.head_ref {
        Some(name) => {
            repo.find_reference(name)?.set_target(oid, log)?;
        }
        None => repo.set_head_detached(oid)?,
    }
    Ok(())
}

fn is_trailer_line(line: &str) -> bool {
    if line.starts_with(' ') || line.starts_with('\t') {
        return true;
    }
    if line.starts_with("(cherry picked from commit ") && line.trim_end().ends_with(')') {
        return true;
    }
    match line.split_once(':') {
        Some((key, _)) => {
            !key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        }
        None => false,
    }
}

fn append_pick_origin(message: &str, oid: Oid) -> String {
    let mut result = message.to_string();
    if !result.is_empty() && !result.ends_with('\n') {
        result.push('\n');
    }
    let trimmed = result.trim_end_matches('\n');
    let has_trailers = trimmed
        .rsplit_once("\n\n")
        .map(|(_, footer)| {
            let mut lines = footer.lines().filter(|line| !line.trim().is_empty());
            lines
                .next()
                .map(|first| is_trailer_line(first) && lines.all(is_trailer_line))
                .unwrap_or(false)
        })
        .unwrap_or(false);
    if !has_trailers {
        result.push('\n');
    }
    result.push_str(&format!("(cherry picked from commit {oid})\n"));
    result
}

fn operation_message(journal: &OperationJournal, target: &git2::Commit<'_>) -> String {
    match journal.kind {
        OperationKind::CherryPick => {
            let message = target.message().unwrap_or("cherry-pick");
            if journal.record_origin {
                append_pick_origin(message, target.id())
            } else {
                message.to_string()
            }
        }
        OperationKind::Revert => format!(
            "Revert \"{}\"\n\nThis reverts commit {}.",
            target.summary().unwrap_or(""),
            target.id()
        ),
    }
}

fn prepare_commit(
    repo: &mut Repository,
    journal: &mut OperationJournal,
) -> AppResult<()> {
    if repo.index()?.has_conflicts() {
        return Err(AppError::Conflict(
            "resolve all files before continuing".into(),
        ));
    }
    let target_oid = Oid::from_str(
        journal
            .pending
            .first()
            .ok_or_else(|| AppError::other("operation has no pending commit"))?,
    )?;
    let target = repo.find_commit(target_oid)?;
    let parent = repo.find_commit(Oid::from_str(&journal.expected_head)?)?;
    let mut index = repo.index()?;
    let tree_oid = index.write_tree()?;
    let tree = repo.find_tree(tree_oid)?;
    let committer = super::commit::default_signature(repo)?;
    let author = match journal.kind {
        OperationKind::CherryPick => target.author().to_owned(),
        OperationKind::Revert => committer.clone(),
    };
    let message = operation_message(journal, &target);
    let oid = super::sign::create_commit(
        repo,
        None,
        &author,
        &committer,
        &message,
        &tree,
        &[&parent],
    )?;
    journal.prepared_head = Some(oid.to_string());
    save_journal(repo, journal)
}

fn apply_current(repo: &mut Repository, journal: &OperationJournal) -> AppResult<()> {
    let target = repo.find_commit(Oid::from_str(
        journal
            .pending
            .first()
            .ok_or_else(|| AppError::other("operation has no pending commit"))?,
    )?)?;
    match journal.kind {
        OperationKind::CherryPick => repo.cherrypick(&target, None)?,
        OperationKind::Revert => {
            let mut options = git2::RevertOptions::new();
            if target.parent_count() > 1 {
                options.mainline(1);
            }
            repo.revert(&target, Some(&mut options))?;
        }
    }
    super::checkout::restore_filtered(repo)
}

fn conflict_outcome(journal: &OperationJournal) -> OpOutcome {
    if journal.total == 1 {
        return OpOutcome {
            status: "conflicts".into(),
            message: match journal.kind {
                OperationKind::CherryPick => "Cherry-pick has conflicts to resolve".into(),
                OperationKind::Revert => "Revert has conflicts to resolve".into(),
            },
        };
    }
    let short = journal
        .pending
        .first()
        .map(|oid| &oid[..8.min(oid.len())])
        .unwrap_or("");
    let remaining = journal.pending.len().saturating_sub(1);
    let suffix = match remaining {
        0 => String::new(),
        1 => "; 1 more commit is waiting".into(),
        count => format!("; {count} more commits are waiting"),
    };
    OpOutcome {
        status: "conflicts".into(),
        message: format!(
            "Cherry-picked {} of {} commits. {short} has conflicts to resolve{suffix}",
            journal.completed, journal.total
        ),
    }
}

fn complete_outcome(journal: &OperationJournal) -> OpOutcome {
    let operation = match journal.kind {
        OperationKind::CherryPick => "Cherry-picked",
        OperationKind::Revert => "Reverted",
    };
    OpOutcome {
        status: "ok".into(),
        message: if journal.total == 1 {
            operation.into()
        } else {
            format!("{operation} {} commits", journal.total)
        },
    }
}

fn drive(repo: &mut Repository, journal: &mut OperationJournal) -> AppResult<OpOutcome> {
    loop {
        if journal.needs_cleanup {
            repo.cleanup_state()?;
            journal.needs_cleanup = false;
            save_journal(repo, journal)?;
        }

        if let Some(prepared) = journal.prepared_head.clone() {
            let prepared_oid = Oid::from_str(&prepared)?;
            let head_oid = verify_head(repo, journal)?;
            let expected_oid = Oid::from_str(&journal.expected_head)?;
            if head_oid == expected_oid {
                install_head(repo, journal, prepared_oid)?;
            } else if head_oid != prepared_oid {
                return Err(AppError::other(
                    "HEAD changed during the operation — refusing to continue",
                ));
            }
            journal.expected_head = prepared;
            journal.prepared_head = None;
            journal.pending.remove(0);
            journal.completed += 1;
            journal.needs_cleanup = true;
            save_journal(repo, journal)?;
            continue;
        }

        if journal.pending.is_empty() {
            repo.cleanup_state()?;
            let outcome = complete_outcome(journal);
            clear(repo)?;
            return Ok(outcome);
        }

        verify_head(repo, journal)?;
        if repo.index()?.has_conflicts() {
            return Ok(conflict_outcome(journal));
        }
        if repo.state() == RepositoryState::Clean {
            apply_current(repo, journal)?;
            if repo.index()?.has_conflicts() {
                return Ok(conflict_outcome(journal));
            }
        }
        prepare_commit(repo, journal)?;
    }
}

pub fn cherry_pick(path: &str, oids: &[String], record_origin: bool) -> AppResult<OpOutcome> {
    let mut repo = super::repo::open(path)?;
    let mut journal = OperationJournal::start(
        &repo,
        OperationKind::CherryPick,
        oids.to_vec(),
        record_origin,
    )?;
    create_journal(&repo, &journal)?;
    drive(&mut repo, &mut journal)
}

pub fn revert(path: &str, oid: &str) -> AppResult<OpOutcome> {
    let mut repo = super::repo::open(path)?;
    let mut journal =
        OperationJournal::start(&repo, OperationKind::Revert, vec![oid.to_string()], false)?;
    create_journal(&repo, &journal)?;
    drive(&mut repo, &mut journal)
}

pub fn continue_operation(path: &str) -> AppResult<OpOutcome> {
    let mut repo = super::repo::open(path)?;
    let mut journal = load_journal(&repo)?;
    drive(&mut repo, &mut journal)
}

pub fn abort_operation(path: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    let journal = load_journal(&repo)?;
    let current = verify_head(&repo, &journal)?;
    let expected = Oid::from_str(&journal.expected_head)?;
    let prepared = journal
        .prepared_head
        .as_deref()
        .map(Oid::from_str)
        .transpose()?;
    if current != expected && Some(current) != prepared {
        return Err(AppError::other(
            "HEAD changed during the operation — refusing to abort",
        ));
    }
    let original = repo.find_object(Oid::from_str(&journal.original_head)?, None)?;
    repo.reset(&original, ResetType::Hard, None)?;
    repo.cleanup_state()?;
    super::checkout::restore_filtered(&repo)?;
    clear(&repo)
}
