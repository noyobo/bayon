use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};

use git2::{
    build::CheckoutBuilder, AutotagOption, Cred, CredentialType, Direction, FetchOptions,
    PushOptions, RemoteCallbacks, RemoteRedirect, Repository,
};

use crate::error::{AppError, AppResult};

use super::types::{GeneratedKey, OpOutcome, RemoteInfo};

static CREDENTIAL_PREFS: OnceLock<RwLock<CredentialPrefs>> = OnceLock::new();

const DEFAULT_SSH_KEYS: [&str; 2] = ["id_ed25519", "id_rsa"];

#[derive(Clone)]
pub struct CredentialPrefs {
    pub ssh_key_path: Option<String>,
    pub use_agent: bool,
    pub use_credential_helper: bool,
}

impl Default for CredentialPrefs {
    fn default() -> Self {
        Self {
            ssh_key_path: None,
            use_agent: true,
            use_credential_helper: true,
        }
    }
}

fn credential_prefs() -> &'static RwLock<CredentialPrefs> {
    CREDENTIAL_PREFS.get_or_init(|| RwLock::new(CredentialPrefs::default()))
}

pub fn set_credential_prefs(
    ssh_key_path: Option<String>,
    use_agent: bool,
    use_credential_helper: bool,
) {
    let cleaned = ssh_key_path
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    if let Ok(mut slot) = credential_prefs().write() {
        *slot = CredentialPrefs {
            ssh_key_path: cleaned,
            use_agent,
            use_credential_helper,
        };
    }
}

fn prefs_snapshot() -> CredentialPrefs {
    credential_prefs()
        .read()
        .map(|prefs| prefs.clone())
        .unwrap_or_default()
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

pub(crate) fn expand_home(path: &str, home: Option<&Path>) -> PathBuf {
    let trimmed = path.trim();
    if let Some(rest) = trimmed.strip_prefix("~/") {
        if let Some(home) = home {
            return home.join(rest);
        }
    }
    PathBuf::from(trimmed)
}

const MAX_SSH_KEYS: usize = 5;

pub(crate) fn ssh_key_candidates(
    configured: Option<&str>,
    home: Option<&Path>,
    discovered: &[PathBuf],
) -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let push = |path: PathBuf, candidates: &mut Vec<PathBuf>| {
        if !candidates.contains(&path) && candidates.len() < MAX_SSH_KEYS {
            candidates.push(path);
        }
    };
    if let Some(configured) = configured.map(str::trim).filter(|value| !value.is_empty()) {
        push(expand_home(configured, home), &mut candidates);
    }
    if let Some(home) = home {
        for name in DEFAULT_SSH_KEYS {
            push(home.join(".ssh").join(name), &mut candidates);
        }
    }
    for path in discovered {
        push(path.clone(), &mut candidates);
    }
    candidates
}

fn discover_ssh_keys(home: Option<&Path>) -> Vec<PathBuf> {
    let Some(dir) = home.map(|home| home.join(".ssh")) else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut found: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "pub"))
        .map(|path| PathBuf::from(path.display().to_string().trim_end_matches(".pub")))
        .filter(|path| path.is_file())
        .collect();
    found.sort();
    found
}

fn resolved_key_path(path: &str) -> AppResult<PathBuf> {
    let resolved = expand_home(path, home_dir().as_deref());
    if resolved.as_os_str().is_empty() {
        return Err(AppError::other("choose a path for the key"));
    }
    Ok(resolved)
}

pub fn ssh_public_key(path: &str) -> AppResult<String> {
    let private = resolved_key_path(path)?;
    let public = PathBuf::from(format!("{}.pub", private.display()));
    if !public.exists() {
        return Err(AppError::other(format!(
            "no public key next to {} — expected {}",
            private.display(),
            public.display()
        )));
    }
    Ok(std::fs::read_to_string(public)?.trim().to_string())
}

pub(crate) fn free_key_path(base: &Path, taken: impl Fn(&Path) -> bool) -> Option<PathBuf> {
    let candidate = base.to_path_buf();
    if !taken(&candidate) {
        return Some(candidate);
    }
    (2..100).find_map(|suffix| {
        let candidate = PathBuf::from(format!("{}_{suffix}", base.display()));
        (!taken(&candidate)).then_some(candidate)
    })
}

fn path_in_use(path: &Path) -> bool {
    path.exists() || PathBuf::from(format!("{}.pub", path.display())).exists()
}

pub fn ssh_key_generate(base: &str, comment: &str) -> AppResult<GeneratedKey> {
    let requested = resolved_key_path(base)?;
    let private = free_key_path(&requested, path_in_use).ok_or_else(|| {
        AppError::other(format!(
            "could not find a free name next to {} — remove some old keys first",
            requested.display()
        ))
    })?;
    if let Some(parent) = private.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let output = crate::proc::hidden("ssh-keygen")
        .args(["-t", "ed25519", "-N", "", "-C", comment, "-f"])
        .arg(&private)
        .output()
        .map_err(|e| AppError::other(format!("could not run ssh-keygen: {e}")))?;
    if !output.status.success() {
        return Err(AppError::other(format!(
            "ssh-keygen failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }
    let path = private.to_string_lossy().to_string();
    Ok(GeneratedKey {
        public_key: ssh_public_key(&path)?,
        path,
    })
}

pub fn credential_approve(host: &str, username: &str, password: &str) -> AppResult<()> {
    use std::io::Write;
    use std::process::Stdio;

    let mut child = crate::proc::git()
        .args(["credential", "approve"])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()?;
    let input =
        format!("protocol=https\nhost={host}\nusername={username}\npassword={password}\n\n");
    child
        .stdin
        .as_mut()
        .ok_or_else(|| AppError::other("could not write to git credential"))?
        .write_all(input.as_bytes())?;
    let status = child.wait()?;
    if !status.success() {
        return Err(AppError::other(
            "git credential approve failed — is a credential helper configured?",
        ));
    }
    Ok(())
}

fn credentials_from_git_cli(url: &str, username: Option<&str>) -> Option<(String, String)> {
    use std::io::Write;
    use std::process::Stdio;

    let mut input = format!("url={url}\n");
    if let Some(user) = username {
        input.push_str(&format!("username={user}\n"));
    }
    input.push('\n');

    let mut child = crate::proc::git()
        .args(["credential", "fill"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    child.stdin.as_mut()?.write_all(input.as_bytes()).ok()?;
    let output = child.wait_with_output().ok()?;
    if !output.status.success() {
        return None;
    }

    let text = String::from_utf8_lossy(&output.stdout);
    let mut user = None;
    let mut pass = None;
    for line in text.lines() {
        if let Some(v) = line.strip_prefix("username=") {
            user = Some(v.to_string());
        } else if let Some(v) = line.strip_prefix("password=") {
            pass = Some(v.to_string());
        }
    }
    Some((user?, pass?))
}

thread_local! {
    static REPO_ACCOUNT_BINDINGS: RefCell<HashMap<String, String>> =
        RefCell::new(HashMap::new());
}

pub(crate) fn parse_account_bindings(raw: &str) -> HashMap<String, String> {
    raw.split(',')
        .filter_map(|pair| pair.trim().split_once('='))
        .map(|(host, user)| (host.trim().to_lowercase(), user.trim().to_string()))
        .filter(|(host, user)| !host.is_empty() && !user.is_empty())
        .collect()
}

pub(crate) fn read_account_bindings(repo: &Repository) -> HashMap<String, String> {
    repo.config()
        .ok()
        .and_then(|c| c.get_string("angkorgit.accounts").ok())
        .map(|raw| parse_account_bindings(&raw))
        .unwrap_or_default()
}

fn prime_account_bindings(repo: Option<&Repository>) {
    let map = repo.map(read_account_bindings).unwrap_or_default();
    REPO_ACCOUNT_BINDINGS.with(|slot| *slot.borrow_mut() = map);
}

fn bound_account(host: &str) -> Option<String> {
    REPO_ACCOUNT_BINDINGS.with(|slot| slot.borrow().get(host).cloned())
}

fn refused_account_hint(offered: &Mutex<Option<(String, String)>>) -> String {
    let Some((host, username)) = offered.lock().ok().and_then(|guard| guard.clone()) else {
        return String::new();
    };
    let _ = super::accounts::mark_unverified(&host, &username);
    format!(
        " The connected {host} account '{username}' was refused — its token may have expired \
         or been revoked. Reconnect it in Settings → Authentication."
    )
}

pub(crate) fn make_callbacks<'a>() -> RemoteCallbacks<'a> {
    let mut callbacks = RemoteCallbacks::new();
    let attempts = AtomicUsize::new(0);
    let offered_account: Mutex<Option<(String, String)>> = Mutex::new(None);
    let offered_usernames: Mutex<HashSet<String>> = Mutex::new(HashSet::new());
    callbacks.credentials(move |url, username_from_url, allowed| {
        let attempt = attempts.fetch_add(1, Ordering::SeqCst);
        if attempt > 6 {
            return Err(git2::Error::from_str(&format!(
                "authentication rejected for {url} — the server refused the credentials \
                 offered by your SSH agent / git credential helper.{}",
                refused_account_hint(&offered_account)
            )));
        }
        let prefs = prefs_snapshot();
        if allowed.contains(CredentialType::SSH_KEY) {
            let user = username_from_url.unwrap_or("git");
            if attempt == 0 && prefs.use_agent {
                if let Ok(cred) = Cred::ssh_key_from_agent(user) {
                    return Ok(cred);
                }
            }
            let home = home_dir();
            let discovered = discover_ssh_keys(home.as_deref());
            let usable: Vec<PathBuf> =
                ssh_key_candidates(prefs.ssh_key_path.as_deref(), home.as_deref(), &discovered)
                    .into_iter()
                    .filter(|path| path.exists())
                    .collect();
            let index = if prefs.use_agent {
                attempt.saturating_sub(1)
            } else {
                attempt
            };
            if let Some(private) = usable.get(index) {
                let pubkey = PathBuf::from(format!("{}.pub", private.display()));
                let pubkey = if pubkey.exists() { Some(pubkey) } else { None };
                if let Ok(cred) = Cred::ssh_key(user, pubkey.as_deref(), private, None) {
                    return Ok(cred);
                }
            }
        }
        if allowed.contains(CredentialType::USER_PASS_PLAINTEXT) {
            if let Some(host) = super::accounts::host_of_url(url) {
                let preferred = bound_account(&host);
                let candidates = super::accounts::candidates(&host, preferred.as_deref());
                if let Ok(mut offered) = offered_usernames.lock() {
                    if let Some((user, token)) = candidates
                        .into_iter()
                        .find(|(user, _)| !offered.contains(user))
                    {
                        if let Ok(cred) = Cred::userpass_plaintext(&user, &token) {
                            offered.insert(user.clone());
                            if let Ok(mut guard) = offered_account.lock() {
                                *guard = Some((host, user));
                            }
                            return Ok(cred);
                        }
                    }
                }
            }
            if prefs.use_credential_helper {
                if let Some((user, pass)) = credentials_from_git_cli(url, username_from_url) {
                    if let Ok(cred) = Cred::userpass_plaintext(&user, &pass) {
                        return Ok(cred);
                    }
                }
                if let Ok(config) = git2::Config::open_default() {
                    if let Ok(cred) = Cred::credential_helper(&config, url, username_from_url) {
                        return Ok(cred);
                    }
                }
            }
        }
        if allowed.contains(CredentialType::DEFAULT) {
            if let Ok(cred) = Cred::default() {
                return Ok(cred);
            }
        }
        Err(git2::Error::from_str(&format!(
            "no usable authentication for {url} — tried SSH agent, ~/.ssh keys and git \
             credential helpers. Check `git credential fill` works for this remote, or add \
             your key to the SSH agent (ssh-add).{}",
            refused_account_hint(&offered_account)
        )))
    });
    callbacks
}

#[derive(Default)]
struct PushRejections {
    refs: Vec<(String, String)>,
    remote_output: Vec<u8>,
}

impl PushRejections {
    fn record_output(&mut self, chunk: &[u8]) {
        const LIMIT: usize = 32 * 1024;
        let chunk = &chunk[chunk.len().saturating_sub(LIMIT)..];
        self.remote_output.extend_from_slice(chunk);
        if self.remote_output.len() > LIMIT {
            self.remote_output.drain(..self.remote_output.len() - LIMIT);
        }
    }
}

type SharedPushRejections = Arc<Mutex<PushRejections>>;

/// Credentials plus a `push_update_reference` collector. libgit2 can return `Ok`
/// from `Remote::push` even when the server rejected one or more refs — without
/// this callback those rejections look like a successful push.
fn make_push_callbacks<'a>() -> (RemoteCallbacks<'a>, SharedPushRejections) {
    let rejections = Arc::new(Mutex::new(PushRejections::default()));
    let mut callbacks = make_callbacks();
    let output_store = Arc::clone(&rejections);
    callbacks.sideband_progress(move |chunk| {
        if let Ok(mut guard) = output_store.lock() {
            guard.record_output(chunk);
        }
        true
    });
    let store = Arc::clone(&rejections);
    callbacks.push_update_reference(move |refname, status| {
        if let Some(msg) = status {
            if let Ok(mut guard) = store.lock() {
                guard.refs.push((refname.to_string(), msg.to_string()));
            }
        }
        Ok(())
    });
    (callbacks, rejections)
}

fn check_push_rejections(rejections: &Mutex<PushRejections>) -> AppResult<()> {
    let list = rejections
        .lock()
        .map_err(|_| AppError::other("push rejection lock poisoned"))?;
    if list.refs.is_empty() {
        return Ok(());
    }
    let mut detail = list
        .refs
        .iter()
        .map(|(refname, msg)| format!("! [rejected] {refname} ({msg})"))
        .collect::<Vec<_>>()
        .join("\n");
    let output = String::from_utf8_lossy(&list.remote_output);
    if !output.trim().is_empty() {
        detail.push_str("\nRemote response:\n");
        detail.push_str(output.trim());
    }
    Err(AppError::other(detail))
}

pub fn list(path: &str) -> AppResult<Vec<RemoteInfo>> {
    let repo = super::repo::open(path)?;
    let names = repo.remotes()?;
    let mut result = Vec::new();
    for name in names.iter().flatten() {
        if let Ok(remote) = repo.find_remote(name) {
            result.push(RemoteInfo {
                name: name.to_string(),
                url: remote.url().unwrap_or("").to_string(),
            });
        }
    }
    Ok(result)
}

pub fn edit(path: &str, name: &str, new_name: &str, url: &str) -> AppResult<()> {
    let new_name = new_name.trim();
    let url = url.trim();
    if new_name.is_empty() || url.is_empty() {
        return Err(crate::error::AppError::other(
            "remote name and URL are both required",
        ));
    }
    let repo = super::repo::open(path)?;
    match repo.find_remote(name) {
        Ok(_) => {
            let mut current = name.to_string();
            if new_name != name {
                let _ = repo.remote_rename(name, new_name)?;
                current = new_name.to_string();
            }
            repo.remote_set_url(&current, url)?;
            ensure_fetch_refspec(&repo, &current)?;
        }
        Err(_) => {
            repo.remote(new_name, url)?;
            ensure_fetch_refspec(&repo, new_name)?;
        }
    }
    Ok(())
}

fn ensure_fetch_refspec(repo: &git2::Repository, remote_name: &str) -> AppResult<()> {
    let remote = repo.find_remote(remote_name)?;
    if remote.fetch_refspecs()?.iter().flatten().next().is_some() {
        return Ok(());
    }
    let mut config = repo.config()?;
    config.set_str(
        &format!("remote.{remote_name}.fetch"),
        &format!("+refs/heads/*:refs/remotes/{remote_name}/*"),
    )?;
    Ok(())
}

pub fn remove(path: &str, name: &str) -> AppResult<()> {
    let repo = super::repo::open(path)?;
    repo.remote_delete(name)?;

    let mut config = repo.config()?;
    let section = format!("remote.{}", name);
    if config.remove_multivar(&section, ".*").is_ok() {
        let _ = config.remove(&format!("{}.url", section));
        let _ = config.remove(&format!("{}.fetch", section));
        let _ = config.remove(&format!("{}.pushurl", section));
        let _ = config.remove(&format!("{}.push", section));
        let _ = config.remove(&format!("{}.tagopt", section));
    }

    Ok(())
}

pub fn fetch(path: &str, remote_name: &str, tags: bool, prune: bool) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    prime_account_bindings(Some(&repo));
    let mut remote = repo.find_remote(remote_name)?;

    let received_objects = std::cell::Cell::new(0usize);
    let mut callbacks = make_callbacks();
    callbacks.transfer_progress(|stats| {
        received_objects.set(stats.received_objects());
        true
    });

    let mut opts = FetchOptions::new();
    opts.remote_callbacks(callbacks);
    if tags {
        opts.download_tags(AutotagOption::All);
    }
    if prune {
        opts.prune(git2::FetchPrune::On);
    }
    remote.fetch(&[] as &[&str], Some(&mut opts), None)?;

    // Desktop: after fetch, FF non-HEAD tracking locals (`git fetch . upstream:local`).
    let ff = fast_forward_tracking_branches(&repo)?;

    if received_objects.get() == 0 && ff == 0 {
        Ok(OpOutcome {
            status: "up_to_date".into(),
            message: format!("Already up to date with {remote_name}"),
        })
    } else if ff > 0 {
        Ok(OpOutcome {
            status: "ok".into(),
            message: format!("Fetched {remote_name} (fast-forwarded {ff} branch(es))"),
        })
    } else {
        Ok(OpOutcome {
            status: "ok".into(),
            message: format!("Fetched {remote_name}"),
        })
    }
}

/// Fast-forward local tracking branches that are strictly behind their upstream.
///
/// Skips HEAD (Desktop `getBranchesDifferingFromUpstream`) and branches checked
/// out in another worktree. Does not touch the worktree.
fn fast_forward_tracking_branches(repo: &Repository) -> AppResult<usize> {
    let head_branch = repo
        .head()
        .ok()
        .filter(|h| h.is_branch())
        .and_then(|h| h.shorthand().map(|s| s.to_string()));

    let mut advanced = 0usize;
    let branches: Vec<_> = repo
        .branches(Some(git2::BranchType::Local))?
        .filter_map(|entry| entry.ok())
        .collect();

    for (branch, _) in branches {
        let Some(name) = branch.name()?.map(|s| s.to_string()) else {
            continue;
        };
        if head_branch.as_deref() == Some(name.as_str()) {
            continue;
        }
        if super::worktree::checked_out_elsewhere(repo, &name).is_some() {
            continue;
        }
        let Ok(upstream) = branch.upstream() else {
            continue;
        };
        let Some(local_oid) = branch.get().target() else {
            continue;
        };
        let Some(up_oid) = upstream.get().target() else {
            continue;
        };
        if local_oid == up_oid {
            continue;
        }
        // Upstream tip is a descendant of local → pure fast-forward.
        if !repo.graph_descendant_of(up_oid, local_oid)? {
            continue;
        }
        let mut reference = branch.into_reference();
        reference.set_target(up_oid, "pull: Fast-forward")?;
        advanced += 1;
    }
    Ok(advanced)
}

struct PullPolicy {
    rebase: bool,
    ff_only: bool,
    autostash: bool,
}

impl PullPolicy {
    fn from_config(repo: &Repository) -> AppResult<Self> {
        let config = repo.config()?;
        let rebase = config.get_bool("pull.rebase").ok().unwrap_or(false);
        let ff_only = config
            .get_string("pull.ff")
            .ok()
            .map(|v| v == "only")
            .unwrap_or(false);
        let autostash = if rebase {
            config.get_bool("rebase.autostash").ok().unwrap_or(false)
        } else {
            false
        };

        Ok(Self {
            rebase,
            ff_only,
            autostash,
        })
    }
}

struct AutoStash {
    stash_oid: Option<String>,
}

impl AutoStash {
    fn create_if_needed(repo: &mut Repository, should_stash: bool) -> AppResult<Self> {
        let stash_oid = if should_stash && !super::repo::is_clean(repo)? {
            let sig = repo.signature()?;
            Some(
                repo.stash_save2(&sig, Some("autostash"), Some(git2::StashFlags::DEFAULT))?
                    .to_string(),
            )
        } else {
            None
        };

        Ok(Self { stash_oid })
    }

    fn restore(self, path: &str) -> AppResult<()> {
        if let Some(stash_oid) = self.stash_oid {
            let oid = git2::Oid::from_str(&stash_oid)?;
            let mut repo = super::repo::open(path)?;
            let index = find_stash_index(&mut repo, oid).ok_or_else(|| {
                AppError::other(format!("autostash {stash_oid} could not be found"))
            })?;
            drop(repo);
            super::misc::stash_pop(path, index).map_err(|error| {
                AppError::other(format!(
                    "could not restore autostash {stash_oid}: {error}. The stash was kept for manual recovery."
                ))
            })?;
        }
        Ok(())
    }
}

fn finish_with_autostash<T>(path: &str, stash: AutoStash, operation: AppResult<T>) -> AppResult<T> {
    match (operation, stash.restore(path)) {
        (Ok(value), Ok(())) => Ok(value),
        (Err(error), Ok(())) => Err(error),
        (Ok(_), Err(restore_error)) => Err(restore_error),
        (Err(error), Err(restore_error)) => Err(AppError::other(format!(
            "{error}; additionally, {restore_error}"
        ))),
    }
}

fn apply_pull_policy(
    path: &str,
    upstream_name: &str,
    policy: &PullPolicy,
    is_head: bool,
) -> AppResult<OpOutcome> {
    if policy.rebase {
        super::branch::rebase(path, upstream_name)
    } else if policy.ff_only {
        let repo = super::repo::open(path)?;
        let target_oid = super::branch::resolve_branch_ref(&repo, upstream_name)?
            .peel_to_commit()?
            .id();
        let head_oid = repo.head()?.peel_to_commit()?.id();

        if target_oid == head_oid {
            Ok(OpOutcome {
                status: "up_to_date".into(),
                message: format!("Already up to date with {upstream_name}"),
            })
        } else if repo.graph_descendant_of(target_oid, head_oid)? {
            drop(repo);
            super::branch::merge(path, upstream_name, false, false)
        } else {
            Err(AppError::other(format!(
                "Cannot fast-forward to {upstream_name} — merge or rebase required"
            )))
        }
    } else if is_head {
        super::branch::merge(path, upstream_name, false, false)
    } else {
        Ok(OpOutcome {
            status: "fast_forward".into(),
            message: format!("Fast-forwarded to {upstream_name}"),
        })
    }
}

pub fn pull(path: &str, remote_name: &str, rebase: bool) -> AppResult<OpOutcome> {
    pull_with_remote(path, remote_name, rebase, false)
}

pub fn pull_with_remote(
    path: &str,
    remote_name: &str,
    rebase: bool,
    explicit_remote: bool,
) -> AppResult<OpOutcome> {
    let mut repo = super::repo::open(path)?;
    let mut policy = PullPolicy::from_config(&repo)?;
    // Explicit "Pull (rebase)" overrides config; rebase also enables autostash so
    // a dirty tree does not block the replay (matches `git pull --rebase`).
    if rebase {
        policy.rebase = true;
        policy.ff_only = false;
        policy.autostash = true;
    }
    let stash = AutoStash::create_if_needed(&mut repo, policy.autostash)?;
    drop(repo);

    let result = (|| {
        fetch(path, remote_name, false, false)?;

        let repo = super::repo::open(path)?;
        let head = repo.head()?;
        let branch_name = head
            .shorthand()
            .ok_or_else(|| AppError::other("HEAD is detached; cannot pull"))?
            .to_string();
        let branch = repo.find_branch(&branch_name, git2::BranchType::Local)?;
        let upstream_name =
            pull_source(&repo, &branch, &branch_name, remote_name, explicit_remote)?;
        drop(branch);
        drop(head);
        drop(repo);

        apply_pull_policy(path, &upstream_name, &policy, true)
    })();

    finish_with_autostash(path, stash, result)
}

/// Default pull uses the configured upstream on this remote. An explicit remote
/// always uses its branch of the same name (`git pull <remote> <branch>`).
pub(super) fn pull_source(
    repo: &Repository,
    branch: &git2::Branch,
    branch_name: &str,
    remote_name: &str,
    explicit_remote: bool,
) -> AppResult<String> {
    if let Ok(upstream) = branch.upstream() {
        let tracked_remote = branch
            .get()
            .name()
            .and_then(|refname| repo.branch_upstream_remote(refname).ok())
            .and_then(|buf| buf.as_str().map(str::to_string));
        if !explicit_remote && tracked_remote.as_deref() == Some(remote_name) {
            return Ok(upstream
                .name()?
                .ok_or_else(|| AppError::other("invalid upstream name"))?
                .to_string());
        }
    }
    let same_name = format!("{remote_name}/{branch_name}");
    if repo
        .find_branch(&same_name, git2::BranchType::Remote)
        .is_ok()
    {
        return Ok(same_name);
    }
    Err(AppError::other(format!(
        "{remote_name} has no branch {branch_name}"
    )))
}

/// Whether `pull.rebase` is configured. Mirrors `PullPolicy::from_config` so the
/// pull preview predicts the same merge/rebase choice the default pull will make.
pub(super) fn pull_rebase_configured(repo: &Repository) -> bool {
    repo.config()
        .ok()
        .and_then(|config| config.get_bool("pull.rebase").ok())
        .unwrap_or(false)
}

fn find_stash_index(repo: &mut Repository, oid: git2::Oid) -> Option<usize> {
    let mut found = None;
    let _ = repo.stash_foreach(|index, _, stash_oid| {
        if *stash_oid == oid {
            found = Some(index);
            false
        } else {
            true
        }
    });
    found
}

fn local_tag_names(repo: &Repository) -> AppResult<Vec<String>> {
    let mut names = Vec::new();
    repo.tag_foreach(|_oid, name_bytes| {
        let full = String::from_utf8_lossy(name_bytes);
        if git_ref_ok(&full) {
            if let Some(name) = full.strip_prefix("refs/tags/") {
                names.push(name.to_string());
            }
        }
        true
    })?;
    Ok(names)
}

/// libgit2 `Remote::push` does not expand globs (`refs/tags/*`). Name each tag.
pub(crate) fn push_refspecs(branch: &str, force: bool, tags: &[String]) -> Vec<String> {
    let prefix = if force { "+" } else { "" };
    let mut refspecs = vec![format!("{prefix}refs/heads/{branch}:refs/heads/{branch}")];
    for tag in tags {
        refspecs.push(format!("refs/tags/{tag}:refs/tags/{tag}"));
    }
    refspecs
}

fn pending_push_refspecs(
    repo: &Repository,
    refspecs: Vec<String>,
    advertised: &HashMap<String, git2::Oid>,
) -> AppResult<Vec<String>> {
    let mut pending = Vec::new();
    for spec in refspecs {
        let (source, destination) = spec
            .trim_start_matches('+')
            .split_once(':')
            .ok_or_else(|| AppError::other("Invalid push refspec"))?;
        let local_oid = repo.refname_to_id(source)?;
        match advertised.get(destination) {
            Some(remote_oid) if *remote_oid == local_oid => {}
            Some(_) if destination.starts_with("refs/tags/") => {
                return Err(AppError::other(format!(
                    "! [rejected] {destination} (already exists with a different tag object)"
                )));
            }
            _ => pending.push(spec),
        }
    }
    Ok(pending)
}

fn advertised_push_oids(
    repo: &Repository,
    remote_name: &str,
) -> AppResult<HashMap<String, git2::Oid>> {
    let mut remote = repo.find_remote(remote_name)?;
    let connection = remote.connect_auth(Direction::Push, Some(make_callbacks()), None)?;
    Ok(connection
        .list()?
        .iter()
        .map(|head| (head.name().to_string(), head.oid()))
        .collect())
}

pub(crate) fn delete_push_refspec(git_ref: &str) -> String {
    format!(":{git_ref}")
}

fn git_ref_ok(git_ref: &str) -> bool {
    let Some(name) = git_ref
        .strip_prefix("refs/heads/")
        .or_else(|| git_ref.strip_prefix("refs/tags/"))
    else {
        return false;
    };
    !name.is_empty() && !name.contains(':') && !name.contains('\0') && !name.contains('\n')
}

fn advertised_oid(
    repo: &Repository,
    remote_name: &str,
    git_ref: &str,
) -> AppResult<Option<git2::Oid>> {
    let mut remote = repo.find_remote(remote_name)?;
    let connection = remote.connect_auth(Direction::Fetch, Some(make_callbacks()), None)?;
    Ok(connection
        .list()?
        .iter()
        .find(|head| head.name() == git_ref)
        .map(|head| head.oid()))
}

pub fn remote_has_ref(path: &str, remote_name: &str, git_ref: &str) -> AppResult<bool> {
    if !git_ref_ok(git_ref) {
        return Err(AppError::other("Invalid ref"));
    }
    let repo = super::repo::open(path)?;
    prime_account_bindings(Some(&repo));
    Ok(advertised_oid(&repo, remote_name, git_ref)?.is_some())
}

pub fn push_delete(path: &str, remote_name: &str, git_ref: &str) -> AppResult<OpOutcome> {
    if !git_ref_ok(git_ref) {
        return Err(AppError::other("Invalid ref"));
    }
    let repo = super::repo::open(path)?;
    prime_account_bindings(Some(&repo));

    if advertised_oid(&repo, remote_name, git_ref)?.is_none() {
        return Ok(OpOutcome {
            status: "up_to_date".into(),
            message: format!("{git_ref} is already absent from {remote_name}"),
        });
    }

    let mut remote = repo.find_remote(remote_name)?;
    let mut opts = PushOptions::new();
    let (callbacks, rejections) = make_push_callbacks();
    opts.remote_callbacks(callbacks);
    let spec = delete_push_refspec(git_ref);
    let result = remote.push(&[&spec], Some(&mut opts));
    check_push_rejections(&rejections)?;
    result?;
    Ok(OpOutcome {
        status: "ok".into(),
        message: format!("Deleted {git_ref} from {remote_name}"),
    })
}

pub fn push(
    path: &str,
    remote_name: &str,
    branch: Option<&str>,
    force: bool,
    with_tags: bool,
    set_upstream: bool,
    no_verify: bool,
) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    let branch_name = match branch {
        Some(name) => name.to_string(),
        None => repo
            .head()?
            .shorthand()
            .ok_or_else(|| AppError::other("HEAD is detached; cannot push"))?
            .to_string(),
    };

    let local_oid = {
        let local = repo.find_branch(&branch_name, git2::BranchType::Local)?;
        local
            .get()
            .target()
            .ok_or_else(|| AppError::other(format!("branch {branch_name} has no target")))?
    };

    prime_account_bindings(Some(&repo));
    let git_ref = format!("refs/heads/{branch_name}");

    let advertised = advertised_push_oids(&repo, remote_name)?;
    if force {
        if let Some(remote_oid) = advertised.get(&git_ref) {
            let expected_remote = repo
                .find_reference(&format!("refs/remotes/{remote_name}/{branch_name}"))
                .ok()
                .and_then(|reference| reference.target());
            if let Some(expected) = expected_remote {
                if *remote_oid != local_oid && *remote_oid != expected {
                    return Err(AppError::other(format!(
                        "Remote branch {branch_name} has moved unexpectedly \
                         (expected {}, found {}) — fetch first or use a fresh push",
                        &expected.to_string()[..8],
                        &remote_oid.to_string()[..8]
                    )));
                }
            }
        }
    }

    let tags = if with_tags {
        local_tag_names(&repo)?
    } else {
        Vec::new()
    };
    let refspecs = pending_push_refspecs(
        &repo,
        push_refspecs(&branch_name, force, &tags),
        &advertised,
    )?;
    if refspecs.is_empty() {
        if set_upstream {
            ensure_upstream(&repo, remote_name, &branch_name, local_oid)?;
        }
        return Ok(OpOutcome {
            status: "up_to_date".into(),
            message: "Everything up-to-date".into(),
        });
    }

    let remote_url = repo
        .find_remote(remote_name)?
        .url()
        .unwrap_or("")
        .to_string();
    if !no_verify {
        super::hooks::run_pre_push(&repo, remote_name, &remote_url, &refspecs)?;
    }

    let mut remote = repo.find_remote(remote_name)?;
    let mut opts = PushOptions::new();
    let (callbacks, rejections) = make_push_callbacks();
    opts.remote_callbacks(callbacks);
    let specs: Vec<&str> = refspecs.iter().map(String::as_str).collect();
    let result = remote.push(&specs, Some(&mut opts));
    check_push_rejections(&rejections)?;
    result?;

    if set_upstream {
        ensure_upstream(&repo, remote_name, &branch_name, local_oid)?;
    }

    Ok(OpOutcome {
        status: "ok".into(),
        message: format!(
            "Pushed {branch_name} to {remote_name}{}",
            if force { " (forced)" } else { "" }
        ),
    })
}

fn ensure_upstream(
    repo: &git2::Repository,
    remote_name: &str,
    branch_name: &str,
    oid: git2::Oid,
) -> AppResult<()> {
    ensure_fetch_refspec(repo, remote_name)?;
    let tracking = format!("refs/remotes/{remote_name}/{branch_name}");
    repo.reference(&tracking, oid, true, &format!("update by push: {tracking}"))?;
    let mut config = repo.config()?;
    config.set_str(&format!("branch.{branch_name}.remote"), remote_name)?;
    config.set_str(
        &format!("branch.{branch_name}.merge"),
        &format!("refs/heads/{branch_name}"),
    )?;
    Ok(())
}

pub fn pull_branch(path: &str, branch_name: &str) -> AppResult<OpOutcome> {
    let (upstream_name, remote_name, is_head) = {
        let repo = super::repo::open(path)?;
        let branch = repo.find_branch(branch_name, git2::BranchType::Local)?;
        let upstream = branch.upstream().map_err(|_| {
            AppError::other(format!("branch {branch_name} has no upstream to pull from"))
        })?;
        let upstream_name = upstream
            .name()?
            .ok_or_else(|| AppError::other("invalid upstream name"))?
            .to_string();
        let remote_name = upstream_name
            .split('/')
            .next()
            .unwrap_or("origin")
            .to_string();
        let is_head = repo
            .head()
            .ok()
            .and_then(|h| h.shorthand().map(String::from))
            .as_deref()
            == Some(branch_name);
        (upstream_name, remote_name, is_head)
    };

    let mut repo = super::repo::open(path)?;
    let policy = PullPolicy::from_config(&repo)?;
    let stash = AutoStash::create_if_needed(&mut repo, policy.autostash && is_head)?;
    drop(repo);

    let result = (|| {
        fetch(path, &remote_name, false, false)?;

        let repo = super::repo::open(path)?;
        let branch = repo.find_branch(branch_name, git2::BranchType::Local)?;
        let upstream = branch.upstream()?;
        let local_oid = branch
            .get()
            .target()
            .ok_or_else(|| AppError::other("branch has no target"))?;
        let upstream_oid = upstream
            .get()
            .target()
            .ok_or_else(|| AppError::other("upstream has no target"))?;

        if local_oid == upstream_oid {
            return Ok(OpOutcome {
                status: "up_to_date".into(),
                message: format!("{branch_name} is already up to date"),
            });
        }
        let (ahead, behind) = repo.graph_ahead_behind(local_oid, upstream_oid)?;
        if behind == 0 {
            return Ok(OpOutcome {
                status: "up_to_date".into(),
                message: format!("{branch_name} is ahead of {upstream_name} — nothing to pull"),
            });
        }
        if ahead > 0 && !is_head {
            return Err(AppError::other(format!(
                "{branch_name} has diverged from {upstream_name} — check it out to merge"
            )));
        }
        drop(upstream);
        drop(branch);
        drop(repo);

        if !is_head {
            let repo = super::repo::open(path)?;
            let mut reference = repo.find_reference(&format!("refs/heads/{branch_name}"))?;
            reference.set_target(
                upstream_oid,
                &format!("pull: fast-forward to {upstream_name}"),
            )?;
            Ok(OpOutcome {
                status: "fast_forward".into(),
                message: format!("Fast-forwarded {branch_name} to {upstream_name}"),
            })
        } else {
            apply_pull_policy(path, &upstream_name, &policy, is_head)
        }
    })();

    finish_with_autostash(path, stash, result)
}

const PR_HEAD_TMP_REF: &str = "refs/angkorgit/pr-head";

pub fn checkout_remote_ref(
    path: &str,
    remote_name: &str,
    source_ref: &str,
    local_branch: &str,
    track: bool,
) -> AppResult<()> {
    if !source_ref.starts_with("refs/") {
        return Err(AppError::other(
            "the source ref must be fully qualified (refs/…)",
        ));
    }
    let branch_ref = format!("refs/heads/{local_branch}");
    if !git2::Reference::is_valid_name(&branch_ref) {
        return Err(AppError::other(format!(
            "'{local_branch}' is not a valid branch name"
        )));
    }

    let repo = super::repo::open(path)?;
    prime_account_bindings(Some(&repo));

    if track {
        let refspec = format!("+{source_ref}:refs/remotes/{remote_name}/{local_branch}");
        let mut remote = repo.find_remote(remote_name)?;
        let mut opts = FetchOptions::new();
        opts.remote_callbacks(make_callbacks());
        remote.fetch(&[refspec.as_str()], Some(&mut opts), None)?;
        drop(remote);
        let target = repo
            .find_reference(&format!("refs/remotes/{remote_name}/{local_branch}"))?
            .peel_to_commit()?
            .id();
        point_branch_and_checkout(&repo, local_branch, target)?;
        let mut branch = repo.find_branch(local_branch, git2::BranchType::Local)?;
        branch.set_upstream(Some(&format!("{remote_name}/{local_branch}")))?;
        return Ok(());
    }

    {
        let refspec = format!("+{source_ref}:{PR_HEAD_TMP_REF}");
        let mut remote = repo.find_remote(remote_name)?;
        let mut opts = FetchOptions::new();
        opts.remote_callbacks(make_callbacks());
        remote.fetch(&[refspec.as_str()], Some(&mut opts), None)?;
    }
    let target = repo.find_reference(PR_HEAD_TMP_REF)?.peel_to_commit()?.id();
    let result = point_branch_and_checkout(&repo, local_branch, target);
    if let Ok(mut tmp) = repo.find_reference(PR_HEAD_TMP_REF) {
        let _ = tmp.delete();
    }
    result
}

fn point_branch_and_checkout(
    repo: &Repository,
    local_branch: &str,
    target: git2::Oid,
) -> AppResult<()> {
    let branch_ref = format!("refs/heads/{local_branch}");
    if let Some(current) = repo
        .find_reference(&branch_ref)
        .ok()
        .and_then(|reference| reference.target())
    {
        if current != target && !repo.graph_descendant_of(target, current)? {
            return Err(AppError::other(format!(
                "local branch {local_branch} has commits that are not on the pull request — \
                 delete or rename it first"
            )));
        }
    }
    let previous = repo.head().ok().and_then(|head| head.target());
    let commit = repo.find_commit(target)?;
    let mut builder = CheckoutBuilder::new();
    builder.safe();
    repo.checkout_tree(commit.as_object(), Some(&mut builder))?;
    repo.reference(&branch_ref, target, true, "pull request checkout")?;
    repo.set_head(&branch_ref)?;
    super::checkout::finish(repo, previous, true)
}

pub fn push_tag(path: &str, remote_name: &str, tag: &str) -> AppResult<OpOutcome> {
    let repo = super::repo::open(path)?;
    prime_account_bindings(Some(&repo));
    let refspecs = pending_push_refspecs(
        &repo,
        vec![format!("refs/tags/{tag}:refs/tags/{tag}")],
        &advertised_push_oids(&repo, remote_name)?,
    )?;
    if refspecs.is_empty() {
        return Ok(OpOutcome {
            status: "up_to_date".into(),
            message: format!("Tag {tag} is already up to date on {remote_name}"),
        });
    }

    let mut remote = repo.find_remote(remote_name)?;
    let mut opts = PushOptions::new();
    let (callbacks, rejections) = make_push_callbacks();
    opts.remote_callbacks(callbacks);
    let result = remote.push(
        &[&format!("refs/tags/{tag}:refs/tags/{tag}")],
        Some(&mut opts),
    );
    check_push_rejections(&rejections)?;
    result?;
    Ok(OpOutcome {
        status: "ok".into(),
        message: format!("Pushed tag {tag} to {remote_name}"),
    })
}

/// Local tag names whose tip is missing or differs on `remote_name` (one ls-remote).
///
/// Matches GitHub Desktop's tags-to-push inventory (`push --dry-run --follow-tags`
/// spirit): compare local `refs/tags/*` to advertised remote tips, not a commit walk.
pub fn unpushed_tags(path: &str, remote_name: &str) -> AppResult<Vec<String>> {
    let repo = super::repo::open(path)?;
    repo.find_remote(remote_name)?;
    prime_account_bindings(Some(&repo));

    let mut remote = repo.find_remote(remote_name)?;
    let connection = remote.connect_auth(Direction::Fetch, Some(make_callbacks()), None)?;
    let mut advertised: HashMap<String, HashSet<git2::Oid>> = HashMap::new();
    for head in connection.list()? {
        let Some(rest) = head.name().strip_prefix("refs/tags/") else {
            continue;
        };
        let name = rest.strip_suffix("^{}").unwrap_or(rest);
        if name.is_empty() {
            continue;
        }
        advertised
            .entry(name.to_string())
            .or_default()
            .insert(head.oid());
    }
    drop(connection);

    let mut out = Vec::new();
    repo.tag_foreach(|oid, name_bytes| {
        let full = String::from_utf8_lossy(name_bytes);
        let Some(name) = full.strip_prefix("refs/tags/") else {
            return true;
        };
        let mut local_oids = HashSet::from([oid]);
        if let Ok(reference) = repo.find_reference(&format!("refs/tags/{name}")) {
            if let Some(target) = reference.target() {
                local_oids.insert(target);
            }
            if let Ok(commit) = reference.peel_to_commit() {
                local_oids.insert(commit.id());
            }
        }
        match advertised.get(name) {
            Some(remote_oids) if remote_oids.intersection(&local_oids).next().is_some() => {}
            _ => out.push(name.to_string()),
        }
        true
    })?;
    out.sort();
    Ok(out)
}

fn saved_clone_url(
    account: &super::accounts::AccountInfo,
    raw_url: &str,
) -> AppResult<reqwest::Url> {
    let origin = super::accounts::https_origin(&account.host);
    reqwest::Url::parse(raw_url)
        .ok()
        .filter(|url| {
            origin
                .as_ref()
                .is_some_and(|origin| origin.origin() == url.origin())
                && url.username().is_empty()
                && url.password().is_none()
                && url.query().is_none()
                && url.fragment().is_none()
        })
        .ok_or_else(|| {
            AppError::other("The clone URL does not match the selected account's HTTPS host.")
        })
}

pub fn clone(
    url: &str,
    into: &str,
    branch: Option<&str>,
    on_progress: impl FnMut(u32, bool) -> bool + Send,
) -> AppResult<String> {
    clone_with_account(url, into, branch, None, on_progress)
}

pub fn clone_with_account(
    url: &str,
    into: &str,
    branch: Option<&str>,
    account: Option<&super::accounts::AccountRef>,
    mut on_progress: impl FnMut(u32, bool) -> bool + Send,
) -> AppResult<String> {
    prime_account_bindings(None);
    let cancelled = Arc::new(AtomicBool::new(false));
    let callback_cancelled = Arc::clone(&cancelled);
    let mut builder = git2::build::RepoBuilder::new();
    let mut opts = FetchOptions::new();
    let mut callbacks = if let Some(selected) = account {
        let (account, token) = selected.with_token()?;
        let url = saved_clone_url(&account, url)?;
        let host = super::accounts::host_of_url(url.as_str())
            .ok_or_else(|| AppError::other("The selected clone URL has no host."))?;
        let binding = format!("{host}={}", account.username);
        builder.remote_create(move |repo, name, url| {
            repo.config()?
                .open_level(git2::ConfigLevel::Local)?
                .set_str("angkorgit.accounts", &binding)?;
            repo.remote(name, url)
        });
        opts.follow_redirects(RemoteRedirect::None);
        let username = if account.provider == "bitbucket" {
            "x-bitbucket-api-token-auth".to_owned()
        } else {
            account.username
        };
        let mut callbacks = RemoteCallbacks::new();
        let mut offered = false;
        callbacks.credentials(move |target, _, allowed| {
            if !offered && allowed.contains(CredentialType::USER_PASS_PLAINTEXT)
                && reqwest::Url::parse(target).is_ok_and(|target| target.origin() == url.origin())
            {
                offered = true;
                return Cred::userpass_plaintext(&username, &token);
            }
            Err(git2::Error::new(
                git2::ErrorCode::Auth,
                git2::ErrorClass::Http,
                "The selected account could not authenticate. Check its repository access in Settings → Authentication.",
            ))
        });
        callbacks
    } else {
        make_callbacks()
    };
    let mut last_pct: Option<u32> = None;
    callbacks.transfer_progress(move |stats| {
        let total = stats.total_objects().max(1);
        let pct = (stats.received_objects() * 100 / total) as u32;
        let changed = last_pct != Some(pct);
        if changed {
            last_pct = Some(pct);
        }
        let keep_going = on_progress(pct, changed);
        if !keep_going {
            callback_cancelled.store(true, Ordering::Relaxed);
        }
        keep_going
    });
    opts.remote_callbacks(callbacks);
    builder.fetch_options(opts);

    if let Some(branch) = branch.filter(|branch| !branch.trim().is_empty()) {
        builder.branch(branch);
    }

    let repo = match builder.clone(url, std::path::Path::new(into)) {
        Ok(repo) => repo,
        Err(_) if cancelled.load(Ordering::Relaxed) => {
            if Path::new(into).exists() {
                std::fs::remove_dir_all(into)?;
            }
            return Err(AppError::other("clone cancelled"));
        }
        Err(error) => return Err(error.into()),
    };
    // A fresh clone is the worst case for the raw-blob problem: without this the
    // user's first look at the repository is nothing but pointer files.
    super::checkout::finish(&repo, None, true)?;
    let root = repo
        .workdir()
        .unwrap_or_else(|| repo.path())
        .to_string_lossy()
        .trim_end_matches('/')
        .to_string();
    Ok(root)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_clone_matches_the_exact_https_host_and_port() {
        let account = super::super::accounts::AccountInfo {
            host: "git.example.test:8443".into(),
            username: "work".into(),
            provider: "gitlab-self".into(),
            verified: true,
            email: None,
            verified_at: None,
            expires_at: None,
            is_default: true,
        };
        assert!(saved_clone_url(&account, "https://git.example.test:8443/team/repo.git").is_ok());
        for url in [
            "http://git.example.test:8443/team/repo.git",
            "https://git.example.test/team/repo.git",
            "https://elsewhere.example.test:8443/team/repo.git",
            "https://work@git.example.test:8443/team/repo.git",
            "git@git.example.test:team/repo.git",
        ] {
            assert!(saved_clone_url(&account, url).is_err(), "{url}");
        }
    }

    fn home() -> PathBuf {
        PathBuf::from("/Users/tester")
    }

    #[test]
    fn parses_account_bindings_from_repo_config() {
        let map = parse_account_bindings("github.com=dara-work, gitlab.com=dara");
        assert_eq!(map.get("github.com"), Some(&"dara-work".to_string()));
        assert_eq!(map.get("gitlab.com"), Some(&"dara".to_string()));
    }

    #[test]
    fn ignores_malformed_account_bindings() {
        let map = parse_account_bindings("nonsense,=user,host=, GitHub.com=Dara ");
        assert_eq!(map.len(), 1);
        assert_eq!(map.get("github.com"), Some(&"Dara".to_string()));
    }

    #[test]
    fn generation_uses_the_base_name_when_it_is_free() {
        let base = PathBuf::from("/Users/tester/.ssh/angkorgit_rsa");
        assert_eq!(free_key_path(&base, |_| false), Some(base.clone()));
    }

    #[test]
    fn generation_never_targets_an_existing_key() {
        let base = PathBuf::from("/Users/tester/.ssh/angkorgit_rsa");
        let taken = |p: &Path| p == base || p.ends_with("angkorgit_rsa_2");
        assert_eq!(
            free_key_path(&base, taken),
            Some(PathBuf::from("/Users/tester/.ssh/angkorgit_rsa_3"))
        );
    }

    #[test]
    fn expands_a_leading_tilde() {
        assert_eq!(
            expand_home("~/.ssh/work_key", Some(&home())),
            PathBuf::from("/Users/tester/.ssh/work_key")
        );
    }

    #[test]
    fn leaves_absolute_paths_alone() {
        assert_eq!(
            expand_home("/etc/keys/deploy", Some(&home())),
            PathBuf::from("/etc/keys/deploy")
        );
    }

    #[test]
    fn configured_key_is_tried_before_the_defaults() {
        let candidates = ssh_key_candidates(Some("~/.ssh/id_ed25519_work"), Some(&home()), &[]);
        assert_eq!(
            candidates[0],
            PathBuf::from("/Users/tester/.ssh/id_ed25519_work")
        );
        assert_eq!(candidates.len(), 3);
    }

    #[test]
    fn defaults_are_used_when_nothing_is_configured() {
        let candidates = ssh_key_candidates(None, Some(&home()), &[]);
        assert_eq!(
            candidates,
            vec![
                PathBuf::from("/Users/tester/.ssh/id_ed25519"),
                PathBuf::from("/Users/tester/.ssh/id_rsa"),
            ]
        );
    }

    #[test]
    fn a_configured_default_is_not_offered_twice() {
        let candidates = ssh_key_candidates(Some("~/.ssh/id_rsa"), Some(&home()), &[]);
        assert_eq!(candidates.len(), 2);
        assert_eq!(candidates[0], PathBuf::from("/Users/tester/.ssh/id_rsa"));
        assert_eq!(
            candidates[1],
            PathBuf::from("/Users/tester/.ssh/id_ed25519")
        );
    }

    #[test]
    fn other_keys_in_dot_ssh_are_tried_after_the_defaults() {
        let discovered = vec![
            PathBuf::from("/Users/tester/.ssh/id_ed25519"),
            PathBuf::from("/Users/tester/.ssh/work_gitlab"),
        ];
        let candidates = ssh_key_candidates(None, Some(&home()), &discovered);
        assert_eq!(
            candidates,
            vec![
                PathBuf::from("/Users/tester/.ssh/id_ed25519"),
                PathBuf::from("/Users/tester/.ssh/id_rsa"),
                PathBuf::from("/Users/tester/.ssh/work_gitlab"),
            ]
        );
    }

    #[test]
    fn the_candidate_list_is_capped() {
        let discovered: Vec<PathBuf> = (0..10)
            .map(|n| PathBuf::from(format!("/Users/tester/.ssh/key_{n}")))
            .collect();
        assert_eq!(
            ssh_key_candidates(Some("~/.ssh/chosen"), Some(&home()), &discovered).len(),
            5
        );
    }

    #[test]
    fn blank_configuration_is_ignored() {
        assert_eq!(ssh_key_candidates(Some("   "), Some(&home()), &[]).len(), 2);
    }

    #[test]
    fn plain_push_refspecs_have_no_force_prefix() {
        assert_eq!(
            push_refspecs("main", false, &["v1".into()]),
            vec![
                "refs/heads/main:refs/heads/main".to_string(),
                "refs/tags/v1:refs/tags/v1".to_string(),
            ]
        );
    }

    #[test]
    fn force_push_forces_only_the_branch_refspec() {
        assert_eq!(
            push_refspecs("main", true, &["v1".into()]),
            vec![
                "+refs/heads/main:refs/heads/main".to_string(),
                "refs/tags/v1:refs/tags/v1".to_string(),
            ]
        );
    }

    #[test]
    fn push_without_tags_sends_only_the_branch() {
        assert_eq!(
            push_refspecs("feature/x", true, &[]),
            vec!["+refs/heads/feature/x:refs/heads/feature/x".to_string()]
        );
    }

    #[test]
    fn delete_push_refspec_is_a_destination_only_delete() {
        assert_eq!(
            delete_push_refspec("refs/heads/feature/x"),
            ":refs/heads/feature/x"
        );
        assert_eq!(delete_push_refspec("refs/tags/v1.2.3"), ":refs/tags/v1.2.3");
    }

    #[test]
    fn check_push_rejections_formats_git_style_lines() {
        let store = Mutex::new(PushRejections {
            refs: vec![
                ("refs/tags/v1.0.0".to_string(), "already exists".to_string()),
                (
                    "refs/heads/main".to_string(),
                    "non-fast-forward".to_string(),
                ),
            ],
            ..PushRejections::default()
        });
        let err = check_push_rejections(&store).unwrap_err().to_string();
        assert!(err.contains("! [rejected] refs/tags/v1.0.0 (already exists)"));
        assert!(err.contains("! [rejected] refs/heads/main (non-fast-forward)"));
    }

    #[test]
    fn check_push_rejections_ok_when_empty() {
        let store = Mutex::new(PushRejections::default());
        assert!(check_push_rejections(&store).is_ok());
    }

    #[test]
    fn push_rejection_keeps_chunked_remote_explanation() {
        let mut rejection = PushRejections::default();
        rejection
            .refs
            .push(("refs/heads/main".into(), "pre-receive hook declined".into()));
        rejection.record_output(b"GH013: Repository rule violations\nChanges must be ");
        rejection.record_output(b"made through a pull request.\n");
        let error = check_push_rejections(&Mutex::new(rejection))
            .unwrap_err()
            .to_string();
        assert!(error.contains("pre-receive hook declined"));
        assert!(error.contains("Changes must be made through a pull request."));
    }

    #[test]
    fn push_remote_output_is_bounded_and_keeps_the_latest_reason() {
        let mut rejection = PushRejections::default();
        rejection.record_output(&vec![b'x'; 40 * 1024]);
        rejection.record_output(b"\nProtected branch update failed\n");
        assert_eq!(rejection.remote_output.len(), 32 * 1024);
        assert!(rejection
            .remote_output
            .ends_with(b"Protected branch update failed\n"));
        assert!(check_push_rejections(&Mutex::new(rejection)).is_ok());
    }
}
