//! Playable media (audio and video) for the diff preview.
//!
//! Unlike images, PDFs and fonts — which preview from base64 bytes already on
//! the `FileDiff` — playable media is fetched on demand: the raw bytes travel
//! over IPC only when the viewer mounts. Both sides are read through the repo's
//! smudge filter so a Git LFS asset decodes as its real content.

use base64::Engine;
use git2::{Oid, Repository};

const AUDIO_EXTENSIONS: &[&str] = &[
    "mp3", "wav", "wave", "flac", "ogg", "oga", "opus", "m4a", "aac",
];

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "mov", "webm", "mkv", "m4v", "avi"];

/// Cap on the raw byte length before playback is refused. Base64 inflates by a
/// third over IPC, so a modest cap keeps a large video from saturating it.
const MAX_MEDIA_BYTES: usize = 25 * 1024 * 1024;

fn has_extension(path: &str, extensions: &[&str]) -> bool {
    path.rsplit('.')
        .next()
        .map(|ext| extensions.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn is_audio_path(path: &str) -> bool {
    has_extension(path, AUDIO_EXTENSIONS)
}

pub fn is_video_path(path: &str) -> bool {
    has_extension(path, VIDEO_EXTENSIONS)
}

/// Read a blob through the smudge filter and encode it as base64, `None` when
/// the blob is missing or exceeds the cap.
pub fn media_base64(repo: &Repository, path: &str, oid: Oid) -> Option<String> {
    if oid.is_zero() {
        return None;
    }
    let bytes = super::checkout::smudged_capped(repo, path, oid, MAX_MEDIA_BYTES).ok()??;
    Some(base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// Read a working-directory file and encode it as base64, `None` when missing
/// or over the cap.
pub fn media_base64_workdir(repo: &Repository, path: &str) -> Option<String> {
    let full = repo.workdir()?.join(path);
    let meta = std::fs::metadata(&full).ok()?;
    if meta.len() > MAX_MEDIA_BYTES as u64 {
        return None;
    }
    std::fs::read(full)
        .ok()
        .map(|bytes| base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognises_audio_and_video_extensions() {
        assert!(is_audio_path("song.mp3"));
        assert!(is_audio_path("clip.WAV"));
        assert!(is_audio_path("theme.ogg"));
        assert!(!is_audio_path("movie.mp4"));
        assert!(!is_audio_path("README.md"));

        assert!(is_video_path("movie.mp4"));
        assert!(is_video_path("clip.mov"));
        assert!(is_video_path("scene.webm"));
        assert!(!is_video_path("song.mp3"));
        assert!(!is_video_path("image.png"));
    }
}
