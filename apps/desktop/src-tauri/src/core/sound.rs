//! Play OS system sounds by FreeDesktop-style semantic names.
//! Failures are silent — missing themes or players must not break the UI.

use std::process::Stdio;

/// Whitelisted semantic names the frontend may request.
pub fn play(name: &str) {
    match name {
        "complete" | "dialog-warning" | "dialog-error" | "edit-copy" | "item-deleted" => {}
        _ => return,
    }
    #[cfg(target_os = "macos")]
    play_macos(name);
    #[cfg(target_os = "windows")]
    play_windows(name);
    #[cfg(all(unix, not(target_os = "macos")))]
    play_linux(name);
}

#[cfg(target_os = "macos")]
fn play_macos(name: &str) {
    let file = match name {
        "complete" => "Glass",
        "dialog-warning" => "Funk",
        "dialog-error" => "Basso",
        "edit-copy" => "Pop",
        "item-deleted" => "Bottle",
        _ => return,
    };
    let path = format!("/System/Library/Sounds/{file}.aiff");
    let _ = crate::proc::hidden("afplay")
        .arg(&path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

#[cfg(target_os = "windows")]
fn play_windows(name: &str) {
    // MB_OK / MB_ICON* — soft system beeps, no custom assets.
    let kind: u32 = match name {
        "complete" | "edit-copy" => 0x0000_0040, // MB_ICONASTERISK
        "dialog-warning" => 0x0000_0030,         // MB_ICONEXCLAMATION
        "dialog-error" | "item-deleted" => 0x0000_0010, // MB_ICONHAND
        _ => return,
    };
    // SAFETY: MessageBeep is a trivial user32 call; no pointers.
    unsafe {
        windows_message_beep(kind);
    }
}

#[cfg(target_os = "windows")]
#[link(name = "user32")]
extern "system" {
    #[link_name = "MessageBeep"]
    fn windows_message_beep(u_type: u32) -> i32;
}

#[cfg(all(unix, not(target_os = "macos")))]
fn play_linux(name: &str) {
    let id = match name {
        "complete" => "complete",
        "dialog-warning" => "dialog-warning",
        "dialog-error" => "dialog-error",
        "edit-copy" => "dialog-information",
        "item-deleted" => "item-deleted",
        _ => return,
    };
    let _ = crate::proc::hidden("canberra-gtk-play")
        .args(["-i", id])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

#[cfg(test)]
mod tests {
    use super::play;

    #[test]
    fn unknown_name_is_noop() {
        play("");
        play("not-a-sound");
    }
}
