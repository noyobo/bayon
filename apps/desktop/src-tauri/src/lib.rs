#![allow(non_snake_case)] // command args mirror camelCase IPC payloads

mod account_check;
mod ai_cli;
mod cli;
mod commands;
mod core;
mod editors;
mod error;
mod forge;
mod forge_repositories;
mod http;
mod logger;
mod menu;
mod proc;
mod state;
mod terminal;
mod terminals;
mod watcher;
mod window_boot;

pub mod test_api {
    pub use crate::core::blame::blame_file;
    pub use crate::core::branch::{
        ahead_behind, can_fast_forward, checkout_branch, checkout_detached, cherry_pick,
        cherry_pick_many, create as branch_create, delete as branch_delete,
        delete_local_and_remote as branch_delete_local_and_remote,
        delete_remote_branches as branch_delete_remote_branches, diverged_is_local_rewrite,
        list as branches, merge, merged_remote_branches, rebase, rebase_base_ok, rebase_commits,
        rebase_continue, rebase_interactive, recent as branch_recent, reset, squash_merge,
    };
    pub use crate::core::commit::{
        amend, commit, merge_message, revert, reword, unstage_file as unstage_file_from_commit,
    };
    pub use crate::core::commit_selection::{
        commit as commit_selected, discard_line as discard_commit_line,
        file_diff as commit_selection_diff, patch as commit_selection_patch, SelectionFile,
    };
    pub use crate::core::conflict::{
        list as conflict_list, read as conflict_read, resolve as conflict_resolve,
        resolve_checked as conflict_resolve_checked,
    };
    pub use crate::core::diff::{
        commit_file_diff, commit_files, file_diff, file_diff_with, file_stamp, file_state,
        file_text, range_diff_with,
    };
    pub use crate::core::history::{
        contained_in_head, count as history_count, file_history, list as history,
        position as history_position, search as history_search, unpushed_oids,
    };
    pub use crate::core::hooks::{set_post_hook_warning_reporter, PostHookWarning};
    pub use crate::core::html_preview::{
        clear_target as html_preview_clear_target, serve as html_preview_serve,
        set_target as html_preview_set_target,
    };
    pub use crate::core::misc::{
        stash_create, stash_files, stash_list, stash_pop, stash_pop_oid, stash_restore_files,
        tag_create, tag_delete, tag_delete_local_and_remote, tag_list,
    };
    pub use crate::core::operation::{
        abort_operation as operation_abort, continue_operation as operation_continue,
    };
    pub use crate::core::pull_preview::pull_preview;
    pub use crate::core::remote::{
        checkout_remote_ref, clone as clone_repository, edit as remote_edit, fetch, pull,
        pull_branch, pull_with_remote, push, push_delete, push_tag, remote_has_ref, unpushed_tags,
    };
    pub use crate::core::repo::{
        cleanup_state, discover, info as repo_info, init, ref_fingerprint, set_config, status,
    };
    pub use crate::core::stage::{
        discard_all, discard_file, discard_files, discard_line, discard_staged_all,
        discard_staged_file, stage_all, stage_file, stage_hunk, stage_line, unstage_all,
        unstage_file, unstage_hunk, unstage_line, DiscardFileRequest,
    };
    pub use crate::core::types::FileDiff;
    pub use crate::core::types::HistoryQuery;
    pub use crate::core::types::HistorySearchQuery;
    pub use crate::core::types::PullPreview;
    pub use crate::core::types::RebaseTodoEntry;
    pub use crate::core::types::WorktreeAddRequest;
    pub use crate::core::worktree::{
        add as worktree_add, list as worktree_list, prune as worktree_prune,
        remove as worktree_remove,
    };
}

pub fn run() {
    // Native half of the startup timeline; the webview logs its own marks against
    // navigation start (see bootTheme.ts).
    let launch = std::time::Instant::now();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            cli::on_second_instance(app, argv, cwd);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // macOS close hides the window; omit VISIBLE so a hidden quit does not
        // restore as an invisible window on the next launch. Main is create:false;
        // window_boot sizes it from .window-state.json; tip shell / React reveal raises.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED
                        | tauri_plugin_window_state::StateFlags::FULLSCREEN,
                )
                .skip_initial_state("main")
                .build(),
        )
        .register_uri_scheme_protocol("bayon-html", |_ctx, request| {
            core::html_preview::serve(request)
        })
        .setup(move |app| {
            use tauri::{Emitter, Manager};
            let hook_events = app.handle().clone();
            core::hooks::set_post_hook_warning_reporter(move |warning| {
                let _ = hook_events.emit("post-hook-warning", warning);
            });
            if let Ok(dir) = app.path().app_config_dir() {
                logger::init_logger(dir.clone());
                let _ = core::accounts::CONFIG_DIR.set(dir);
            }
            let args: Vec<String> = std::env::args().collect();
            if let Some(request) = cli::parse_args(&args, None) {
                cli::queue(request);
            }
            window_boot::create_main_window(app, launch)?;
            let menu = menu::build_menu(app.handle())?;
            app.set_menu(menu)?;
            app.on_menu_event(|app, event| {
                menu::handle_menu_event(app, event.id().as_ref());
            });
            Ok(())
        })
        .manage(terminal::TerminalState::default())
        .manage(watcher::WatcherState::default())
        .invoke_handler(tauri::generate_handler![
            commands::repo_open,
            commands::repo_info,
            commands::repo_ref_fingerprint,
            commands::repo_init,
            commands::repo_status,
            commands::state_cleanup,
            commands::repo_clone,
            commands::repo_clone_cancel,
            commands::recent_repositories,
            commands::recent_remove,
            commands::config_get,
            commands::config_set,
            commands::stage_file,
            commands::unstage_file,
            commands::stage_all,
            commands::unstage_all,
            commands::discard_file,
            commands::discard_files,
            commands::discard_all,
            commands::discard_staged_file,
            commands::discard_staged_all,
            commands::stage_hunk,
            commands::unstage_hunk,
            commands::stage_line,
            commands::unstage_line,
            commands::discard_line,
            commands::open_path,
            commands::open_in_editor,
            commands::editors_detect,
            commands::open_in_terminal,
            commands::terminals_detect,
            commands::read_file,
            commands::write_file,
            commands::reveal_path,
            commands::paths_exist,
            commands::delete_file,
            commands::commit_create,
            commands::commit_selection_diff,
            commands::commit_selection_discard_line,
            commands::commit_selection_patch,
            commands::commit_selected,
            commands::commit_amend,
            commands::commit_reword,
            commands::commit_unstage_file,
            commands::merge_message,
            commands::branch_ahead_behind,
            commands::commits_contained,
            commands::branch_diverged_is_local_rewrite,
            commands::commit_revert,
            commands::history_list,
            commands::history_count,
            commands::history_unpushed,
            commands::history_position,
            commands::history_search,
            commands::history_commit,
            commands::history_file,
            commands::repo_files,
            commands::branch_list,
            commands::branch_recent,
            commands::branch_create,
            commands::branch_delete,
            commands::branch_delete_local_and_remote,
            commands::branch_merged_remotes,
            commands::branch_delete_remote_branches,
            commands::branch_rename,
            commands::branch_checkout,
            commands::checkout_detached,
            commands::branch_merge,
            commands::branch_squash_merge,
            commands::merge_abort,
            commands::branch_rebase,
            commands::rebase_continue,
            commands::rebase_abort,
            commands::rebase_commits,
            commands::rebase_base_ok,
            commands::rebase_interactive,
            commands::cherry_pick,
            commands::cherry_pick_many,
            commands::operation_continue,
            commands::operation_abort,
            commands::reset_to,
            commands::remote_list,
            commands::remote_edit,
            commands::remote_remove,
            commands::remote_fetch,
            commands::remote_pull,
            commands::pull_preview,
            commands::remote_pull_branch,
            commands::remote_push,
            commands::remote_push_tag,
            commands::remote_unpushed_tags,
            commands::remote_has_ref,
            commands::stash_list,
            commands::stash_create,
            commands::stash_apply,
            commands::stash_pop,
            commands::stash_pop_oid,
            commands::stash_drop,
            commands::stash_files,
            commands::stash_restore_files,
            commands::tag_list,
            commands::tag_create,
            commands::tag_delete,
            commands::tag_delete_local_and_remote,
            commands::submodule_list,
            commands::submodule_update,
            commands::worktree_list,
            commands::worktree_add,
            commands::worktree_remove,
            commands::worktree_prune,
            commands::diff_file,
            commands::diff_media_bytes,
            commands::diff_commit,
            commands::diff_commit_files,
            commands::diff_commit_file,
            commands::diff_range,
            commands::diff_file_text,
            commands::file_state,
            commands::file_stamp,
            commands::staged_patch,
            commands::file_blame,
            commands::conflict_list,
            commands::conflict_read,
            commands::conflict_resolve,
            commands::term_create,
            commands::term_write,
            commands::term_resize,
            commands::term_kill,
            commands::watch_repo,
            commands::watch_stop,
            commands::credential_store,
            commands::credential_prefs_set,
            commands::ssh_public_key,
            commands::ssh_key_generate,
            commands::account_list,
            commands::account_repository_request,
            commands::account_add,
            commands::account_remove,
            commands::account_set_default,
            commands::account_check,
            commands::ai_key_get,
            commands::ai_key_set,
            commands::ai_key_delete,
            commands::http_request,
            commands::browser_view_open,
            commands::html_preview_set_target,
            commands::html_preview_clear_target,
            commands::forge_request,
            commands::pr_checkout,
            commands::ai_cli_detect,
            commands::ai_cli_run,
            commands::cli_pending_open,
            commands::cli_status,
            commands::git_install,
            commands::cli_install,
            commands::cli_uninstall,
            commands::log_write,
            commands::log_set_enabled,
            commands::open_logs_folder,
            commands::open_today_log,
            commands::reveal_main_window,
            commands::system_theme,
            commands::highlight_lines,
            commands::syntax_languages,
            commands::window_chrome_set,
            commands::window_layout_set,
            commands::boot_tabs_set,
            commands::play_system_sound,
        ])
        .build(tauri::generate_context!())
        .expect("error while running Bayon");

    app.run(|_app, event| match event {
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Opened { urls } => {
            for url in urls {
                if let Ok(path) = url.to_file_path() {
                    cli::request_open(_app, path.to_string_lossy().into_owned());
                }
            }
        }
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen { .. } => cli::focus_main(_app),
        #[cfg(target_os = "macos")]
        tauri::RunEvent::WindowEvent {
            event: tauri::WindowEvent::CloseRequested { api, .. },
            ..
        } => {
            api.prevent_close();
            cli::hide_main(_app);
        }
        _ => {}
    });
}
