use serde::{Deserialize, Serialize};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryInfo {
    pub path: String,
    pub name: String,
    pub head_branch: Option<String>,
    pub head_oid: Option<String>,
    pub is_detached: bool,
    pub is_bare: bool,
    pub state: String,
    pub is_worktree: bool,
    pub main_path: Option<String>,
}

/// First-frame payload injected before the bundle runs. `dirty` is null when the
/// cheap probe failed — the webview then waits for real status instead of guessing.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootStamp {
    pub path: String,
    pub recents: Vec<RecentRepository>,
    pub info: RepositoryInfo,
    pub tip: Option<CommitInfo>,
    pub dirty: Option<bool>,
    /// Workspace tabs Rust used to pick `path`. Frontend seeds zustand from this
    /// so the no-stamp fallback and the tip agree on the same list.
    pub tabs: Option<Vec<String>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeInfo {
    pub name: String,
    pub path: String,
    pub branch: Option<String>,
    pub head_oid: Option<String>,
    pub is_main: bool,
    pub is_current: bool,
    pub is_locked: bool,
    pub is_detached: bool,
    pub is_missing: bool,
    pub is_dirty: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeAddRequest {
    pub directory: String,
    pub branch: String,
    pub create_branch: bool,
    #[serde(default)]
    pub base: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RecentRepository {
    pub path: String,
    pub name: String,
    pub last_opened_at: u64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SignatureInfo {
    pub name: String,
    pub email: String,
    pub time: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RefInfo {
    pub kind: String,
    pub name: String,
    pub shorthand: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CommitInfo {
    pub oid: String,
    pub short_oid: String,
    pub summary: String,
    pub body: String,
    pub author: SignatureInfo,
    pub committer: SignatureInfo,
    pub parents: Vec<String>,
    pub refs: Vec<RefInfo>,
    pub is_head: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage {
    pub commits: Vec<CommitInfo>,
    pub has_more: bool,
    pub total: Option<usize>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPosition {
    pub index: usize,
    pub oid: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistorySearch {
    pub matches: Vec<HistoryPosition>,
    pub truncated: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistorySearchQuery {
    pub search: String,
    #[serde(default)]
    pub author: Option<String>,
    /// Walk tips. Empty walks every ref.
    #[serde(default)]
    pub refs: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RebaseTodoEntry {
    pub oid: String,
    pub action: String,
    #[serde(default)]
    pub message: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryQuery {
    pub skip: usize,
    pub limit: usize,
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub author: Option<String>,
    /// Walk tips. Empty walks every ref (heads, remotes, tags, stashes).
    #[serde(default)]
    pub refs: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BranchInfo {
    pub name: String,
    pub is_head: bool,
    pub is_remote: bool,
    pub upstream: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    pub target_oid: String,
    pub target_time: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TagInfo {
    pub name: String,
    pub target_oid: String,
    pub message: Option<String>,
    pub is_annotated: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StashInfo {
    pub index: usize,
    pub message: String,
    pub oid: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RemoteInfo {
    pub name: String,
    pub url: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SubmoduleInfo {
    pub name: String,
    pub path: String,
    pub url: Option<String>,
    pub head_oid: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileStatus {
    pub path: String,
    pub orig_path: Option<String>,
    pub staged: Option<String>,
    pub unstaged: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_submodule: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub submodule_pointer_changed: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub submodule_has_changes: Option<bool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusSummary {
    pub files: Vec<FileStatus>,
    pub branch: Option<String>,
    pub ahead: usize,
    pub behind: usize,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiffLine {
    pub kind: String,
    pub old_line_no: Option<u32>,
    pub new_line_no: Option<u32>,
    pub content: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiffHunk {
    pub header: String,
    pub old_start: u32,
    pub old_lines: u32,
    pub new_start: u32,
    pub new_lines: u32,
    pub lines: Vec<DiffLine>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileDiff {
    pub path: String,
    pub old_path: Option<String>,
    pub status: String,
    pub hunks: Vec<DiffHunk>,
    pub is_binary: bool,
    pub is_image: bool,
    pub is_pdf: bool,
    pub is_font: bool,
    pub is_audio: bool,
    pub is_video: bool,
    /// Base64 media bytes. Shared by image, PDF and font previews; `None` when
    /// the side is missing, binary without a preview, or over the byte cap.
    /// Audio and video do not populate these — their bytes are fetched on demand.
    pub old_image: Option<String>,
    pub new_image: Option<String>,
    pub additions: u32,
    pub deletions: u32,
    pub old_bytes: Option<u64>,
    pub new_bytes: Option<u64>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CommitFileInfo {
    pub path: String,
    pub old_path: Option<String>,
    pub status: String,
    pub is_binary: bool,
    pub is_image: bool,
    pub additions: u32,
    pub deletions: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_oid: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictFile {
    pub path: String,
    pub content: String,
    pub has_markers: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PullPreview {
    pub source: String,
    pub ahead: usize,
    pub behind: usize,
    pub rebase: bool,
    pub conflicts: Vec<String>,
    pub local_changes: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[derive(Debug)]
pub struct OpOutcome {
    pub status: String, // "ok" | "conflicts" | "up_to_date" | "fast_forward"
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedKey {
    pub path: String,
    pub public_key: String,
}
