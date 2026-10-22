// Native system menu following GitHub Desktop's grouping model
// Adapted for Bayon's capabilities and keyboard shortcuts
//
// Accelerator ownership: if the frontend already binds a combo in useShortcuts,
// the matching MenuItem MUST use None. Native + JS both fire on the same key;
// toggles cancel out, one-shots can double (open URL twice, zoom twice, …).
// Same rule as Push/Pull/Fetch. Demo mode only has the JS path.
//
// Shortcut conflicts with Bayon (deliberately NOT matching Desktop):
// - Cmd+Shift+W: Bayon = close all tabs; Desktop = new worktree
//   → New Worktree keeps menu entry, no conflicting shortcut
// - Cmd+Shift+O: Desktop = clone; Bayon leaves unbound for now
// - Cmd+I: Desktop = create issue; Bayon leaves unbound (forge-dependent)
// - Cmd+Alt+W: Desktop = show worktrees; Bayon leaves unbound

#[cfg(debug_assertions)]
use tauri::Manager;
use tauri::{
    menu::{Menu, MenuBuilder, MenuItem, PredefinedMenuItem, SubmenuBuilder},
    AppHandle, Emitter, Runtime,
};

const IS_MACOS: bool = cfg!(target_os = "macos");

/// Edit menu command. Not a predefined item: those run a webview selector
/// (`copy:`, `selectAll:`, …) that ignores the page's `preventDefault`.
fn edit_menu_item<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    label: &str,
    accelerator: &str,
) -> tauri::Result<MenuItem<R>> {
    // Control chords belong to the PTY on Windows/Linux. The frontend owns edit keys there.
    let accelerator = if IS_MACOS { Some(accelerator) } else { None };
    MenuItem::with_id(app, id, label, true, accelerator)
}

pub fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let mut builder = MenuBuilder::new(app);

    // macOS Application menu
    if IS_MACOS {
        // Settings: frontend owns mod+,
        let settings_item = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
        let quit_item = MenuItem::with_id(app, "quit", "Quit Bayon", true, Some("CmdOrCtrl+Q"))?;

        let app_menu = SubmenuBuilder::new(app, "Bayon")
            .text("about", "About Bayon")
            .separator()
            .item(&settings_item)
            .separator()
            .text("install-cli", "Install Command Line Tool…")
            .separator()
            .item(&PredefinedMenuItem::services(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::hide(app, None)?)
            .item(&PredefinedMenuItem::hide_others(app, None)?)
            .item(&PredefinedMenuItem::show_all(app, None)?)
            .separator()
            .item(&quit_item)
            .build()?;
        builder = builder.item(&app_menu);
    }

    // File menu
    let open_repo = MenuItem::with_id(
        app,
        "open-repo",
        if IS_MACOS {
            "Open Repository…"
        } else {
            "&Open repository…"
        },
        true,
        Some("CmdOrCtrl+O"),
    )?;
    let mut file_menu = SubmenuBuilder::new(app, if IS_MACOS { "File" } else { "&File" })
        .item(&open_repo)
        .separator()
        .text(
            "clone-repo",
            if IS_MACOS {
                "Clone Repository…"
            } else {
                "Clo&ne repository…"
            },
        );

    if !IS_MACOS {
        // Settings: frontend owns mod+,
        let settings_item = MenuItem::with_id(app, "settings", "&Options…", true, None::<&str>)?;
        let quit_item = MenuItem::with_id(app, "quit", "E&xit", true, Some("CmdOrCtrl+Q"))?;
        file_menu = file_menu
            .separator()
            .item(&settings_item)
            .separator()
            .item(&quit_item);
    }
    builder = builder.item(&file_menu.build()?);

    // Edit menu — Find: frontend owns mod+f (CommitGraph)
    let find_item = MenuItem::with_id(
        app,
        "find",
        if IS_MACOS { "Find" } else { "&Find" },
        true,
        None::<&str>,
    )?;
    // Shell performs these once. A matching keydown and this menu event share a dedup.
    let undo = edit_menu_item(
        app,
        "undo",
        if IS_MACOS { "Undo" } else { "&Undo" },
        "CmdOrCtrl+Z",
    )?;
    let redo = edit_menu_item(
        app,
        "redo",
        if IS_MACOS { "Redo" } else { "&Redo" },
        "CmdOrCtrl+Shift+Z",
    )?;
    let cut = edit_menu_item(
        app,
        "cut",
        if IS_MACOS { "Cut" } else { "Cu&t" },
        "CmdOrCtrl+X",
    )?;
    let copy = edit_menu_item(
        app,
        "copy",
        if IS_MACOS { "Copy" } else { "&Copy" },
        "CmdOrCtrl+C",
    )?;
    let paste = edit_menu_item(
        app,
        "paste",
        if IS_MACOS { "Paste" } else { "&Paste" },
        "CmdOrCtrl+V",
    )?;
    let select_all = edit_menu_item(
        app,
        "select-all",
        if IS_MACOS {
            "Select All"
        } else {
            "Select &all"
        },
        "CmdOrCtrl+A",
    )?;
    let edit_menu = SubmenuBuilder::new(app, if IS_MACOS { "Edit" } else { "&Edit" })
        .item(&undo)
        .item(&redo)
        .separator()
        .item(&cut)
        .item(&copy)
        .item(&paste)
        .item(&select_all)
        .separator()
        .item(&find_item)
        .build()?;
    builder = builder.item(&edit_menu);

    // View menu — show-branches / go-summary / zoom: frontend owns mod+b / mod+g / mod+=|-|0
    let show_tabs = MenuItem::with_id(
        app,
        "show-tabs",
        if IS_MACOS {
            "Repository Tabs"
        } else {
            "Repository &tabs"
        },
        true,
        Some("CmdOrCtrl+T"),
    )?;
    let show_branches = MenuItem::with_id(
        app,
        "show-branches",
        if IS_MACOS {
            "Switch Branch…"
        } else {
            "Switch &branch…"
        },
        true,
        None::<&str>,
    )?;
    let go_summary = MenuItem::with_id(
        app,
        "go-summary",
        if IS_MACOS {
            "Go to Commit Summary"
        } else {
            "Go to commit &summary"
        },
        true,
        None::<&str>,
    )?;
    // Terminal: frontend owns ctrl+`
    let toggle_terminal = MenuItem::with_id(
        app,
        "toggle-terminal",
        if IS_MACOS {
            "Toggle Terminal"
        } else {
            "Toggle t&erminal"
        },
        true,
        None::<&str>,
    )?;
    let zoom_in = MenuItem::with_id(
        app,
        "zoom-in",
        if IS_MACOS { "Zoom In" } else { "Zoom in" },
        true,
        None::<&str>,
    )?;
    let zoom_out = MenuItem::with_id(
        app,
        "zoom-out",
        if IS_MACOS { "Zoom Out" } else { "Zoom out" },
        true,
        None::<&str>,
    )?;
    let zoom_reset = MenuItem::with_id(
        app,
        "zoom-reset",
        if IS_MACOS { "Reset Zoom" } else { "Reset zoom" },
        true,
        None::<&str>,
    )?;
    let dev_tools = MenuItem::with_id(
        app,
        "dev-tools",
        if IS_MACOS {
            "Toggle Developer Tools"
        } else {
            "Toggle &developer tools"
        },
        true,
        Some(if IS_MACOS {
            "Alt+Cmd+I"
        } else {
            "Ctrl+Shift+I"
        }),
    )?;

    let view_menu = SubmenuBuilder::new(app, if IS_MACOS { "View" } else { "&View" })
        // Note: Cmd+1/Cmd+2 are reserved for tab switching in Bayon (multi-repo feature)
        // Desktop uses these for Changes/History views, but we have tabs instead
        .text(
            "show-changes",
            if IS_MACOS {
                "Show Working Copy"
            } else {
                "&Working copy"
            },
        )
        .text(
            "show-history",
            if IS_MACOS {
                "Show Commit Graph"
            } else {
                "&Commit graph"
            },
        )
        .separator()
        .item(&show_tabs)
        .item(&show_branches)
        .text(
            "show-worktrees",
            if IS_MACOS {
                "Manage Worktrees…"
            } else {
                "Manage &worktrees…"
            },
        )
        .separator()
        .item(&go_summary)
        .item(&toggle_terminal)
        .separator()
        .item(&zoom_in)
        .item(&zoom_out)
        .item(&zoom_reset)
        .separator()
        .item(&PredefinedMenuItem::fullscreen(app, None)?)
        .separator()
        .item(&dev_tools)
        .build()?;
    builder = builder.item(&view_menu);

    // Repository menu
    // Push/Pull/Fetch, view-on-forge, refresh, close-all-tabs: frontend owns the combos.
    let push_item = MenuItem::with_id(
        app,
        "push",
        if IS_MACOS { "Push" } else { "P&ush" },
        true,
        None::<&str>,
    )?;
    let pull_item = MenuItem::with_id(
        app,
        "pull",
        if IS_MACOS { "Pull" } else { "Pu&ll" },
        true,
        None::<&str>,
    )?;
    let fetch_item = MenuItem::with_id(
        app,
        "fetch",
        if IS_MACOS { "Fetch" } else { "&Fetch" },
        true,
        None::<&str>,
    )?;
    let open_terminal = MenuItem::with_id(
        app,
        "open-in-terminal",
        if IS_MACOS {
            "Open in Terminal"
        } else {
            "Open in &terminal"
        },
        true,
        None::<&str>,
    )?;
    let open_finder = MenuItem::with_id(
        app,
        "open-in-finder",
        if IS_MACOS {
            "Show in Finder"
        } else {
            if cfg!(windows) {
                "Show in E&xplorer"
            } else {
                "Show in file manager"
            }
        },
        true,
        Some("CmdOrCtrl+Shift+F"),
    )?;
    let open_editor = MenuItem::with_id(
        app,
        "open-in-editor",
        if IS_MACOS {
            "Open in External Editor"
        } else {
            "Open in e&xternal editor"
        },
        true,
        Some("CmdOrCtrl+Shift+A"),
    )?;
    let view_forge = MenuItem::with_id(
        app,
        "view-on-forge",
        if IS_MACOS {
            "View on Remote"
        } else {
            "View on &remote"
        },
        true,
        None::<&str>,
    )?;
    let refresh_item = MenuItem::with_id(
        app,
        "refresh",
        if IS_MACOS { "Refresh" } else { "&Refresh" },
        true,
        None::<&str>,
    )?;
    let close_all_tabs = MenuItem::with_id(
        app,
        "close-all-tabs",
        if IS_MACOS {
            "Close All Tabs"
        } else {
            "Close all &tabs"
        },
        true,
        None::<&str>,
    )?;

    let repo_menu = SubmenuBuilder::new(
        app,
        if IS_MACOS {
            "Repository"
        } else {
            "&Repository"
        },
    )
    .item(&push_item)
    .item(&pull_item)
    .item(&fetch_item)
    .separator()
    .item(&open_terminal)
    .item(&open_finder)
    .item(&open_editor)
    .separator()
    .item(&view_forge)
    .separator()
    .text(
        "new-worktree",
        if IS_MACOS {
            "New Worktree…"
        } else {
            "New work&tree…"
        },
    )
    .separator()
    .item(&refresh_item)
    .item(&close_all_tabs)
    .build()?;
    builder = builder.item(&repo_menu);

    // Branch menu — new-branch / stash: frontend owns mod+shift+n / mod+shift+s
    let new_branch = MenuItem::with_id(
        app,
        "new-branch",
        if IS_MACOS {
            "New Branch…"
        } else {
            "New &branch…"
        },
        true,
        None::<&str>,
    )?;
    let rename_branch = MenuItem::with_id(
        app,
        "rename-branch",
        if IS_MACOS {
            "Rename Branch…"
        } else {
            "&Rename branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+R"),
    )?;
    let delete_branch = MenuItem::with_id(
        app,
        "delete-branch",
        if IS_MACOS {
            "Delete Branch…"
        } else {
            "&Delete branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+D"),
    )?;
    let stash_changes = MenuItem::with_id(
        app,
        "stash-changes",
        if IS_MACOS {
            "Stash Changes…"
        } else {
            "&Stash changes…"
        },
        true,
        None::<&str>,
    )?;
    let merge_branch = MenuItem::with_id(
        app,
        "merge-branch",
        if IS_MACOS {
            "Merge into Current Branch…"
        } else {
            "&Merge into current branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+M"),
    )?;
    let squash_merge = MenuItem::with_id(
        app,
        "squash-merge",
        if IS_MACOS {
            "Squash and Merge into Current Branch…"
        } else {
            "Squash and merge into current branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+H"),
    )?;
    let rebase_branch = MenuItem::with_id(
        app,
        "rebase-branch",
        if IS_MACOS {
            "Rebase Current Branch…"
        } else {
            "R&ebase current branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+E"),
    )?;
    let discard_all = MenuItem::with_id(
        app,
        "discard-all",
        if IS_MACOS {
            "Discard All Changes…"
        } else {
            "Discard all changes…"
        },
        true,
        Some("CmdOrCtrl+Shift+Backspace"),
    )?;
    let update_from_default = MenuItem::with_id(
        app,
        "update-from-default",
        if IS_MACOS {
            "Update from Default Branch"
        } else {
            "Update from default branch"
        },
        true,
        Some("CmdOrCtrl+Shift+U"),
    )?;
    let compare_to_branch = MenuItem::with_id(
        app,
        "compare-to-branch",
        if IS_MACOS {
            "Compare to Branch…"
        } else {
            "Compare to branch…"
        },
        true,
        Some("CmdOrCtrl+Shift+B"),
    )?;
    let compare_on_remote = MenuItem::with_id(
        app,
        "compare-on-remote",
        if IS_MACOS {
            "Compare on Remote"
        } else {
            "Compare on remote"
        },
        true,
        Some("CmdOrCtrl+Shift+C"),
    )?;
    let preview_pr = MenuItem::with_id(
        app,
        "preview-pr",
        if IS_MACOS {
            "Preview Pull Request"
        } else {
            "Preview pull request"
        },
        true,
        Some(if IS_MACOS { "Alt+Cmd+P" } else { "Ctrl+Alt+P" }),
    )?;

    let branch_menu = SubmenuBuilder::new(app, if IS_MACOS { "Branch" } else { "&Branch" })
        .item(&new_branch)
        .item(&rename_branch)
        .item(&delete_branch)
        .separator()
        .item(&discard_all)
        .item(&stash_changes)
        .separator()
        .item(&update_from_default)
        .item(&compare_to_branch)
        .item(&merge_branch)
        .item(&squash_merge)
        .item(&rebase_branch)
        .separator()
        .item(&compare_on_remote)
        .separator()
        .item(&preview_pr)
        .text(
            "create-pr",
            if IS_MACOS {
                "Create Pull Request"
            } else {
                "Create &pull request"
            },
        )
        .build()?;
    builder = builder.item(&branch_menu);

    // Window menu (macOS) — frontend owns mod+w and mod+shift+w
    if IS_MACOS {
        let close_all_tabs_win =
            MenuItem::with_id(app, "close-all-tabs", "Close All Tabs", true, None::<&str>)?;
        let window_menu = SubmenuBuilder::new(app, "Window")
            .item(&PredefinedMenuItem::minimize(app, None)?)
            .item(&PredefinedMenuItem::maximize(app, None)?)
            .item(&MenuItem::with_id(
                app,
                "close-tab",
                "Close Tab",
                true,
                None::<&str>,
            )?)
            .separator()
            .item(&close_all_tabs_win)
            .build()?;
        builder = builder.item(&window_menu);
    }

    // Help menu
    let mut help_menu = SubmenuBuilder::new(app, if IS_MACOS { "Help" } else { "&Help" })
        .text(
            "show-docs",
            if IS_MACOS {
                "Documentation"
            } else {
                "&Documentation"
            },
        )
        .text(
            "show-shortcuts",
            if IS_MACOS {
                "Keyboard Shortcuts"
            } else {
                "&Keyboard shortcuts"
            },
        )
        .separator()
        .text(
            "open-today-log",
            if IS_MACOS {
                "Open Today's Log"
            } else {
                "Open today's &log"
            },
        )
        .text(
            "open-logs-folder",
            if IS_MACOS {
                "Show Logs Folder"
            } else {
                "Show &logs folder"
            },
        )
        .text(
            "clear-logs",
            if IS_MACOS { "Clear Logs" } else { "Clear logs" },
        )
        .separator()
        .text(
            "report-issue",
            if IS_MACOS {
                "Report Issue…"
            } else {
                "Report &issue…"
            },
        );

    if !IS_MACOS {
        help_menu = help_menu.separator().text("about", "&About Bayon");
    }
    builder = builder.item(&help_menu.build()?);

    builder.build()
}

pub fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    // Handle system-level actions directly
    match id {
        "quit" => {
            app.exit(0);
        }
        "open-today-log" => {
            if let Err(e) = crate::logger::open_today_log() {
                eprintln!("Failed to open today's log: {}", e);
            }
        }
        "open-logs-folder" => {
            if let Err(e) = crate::logger::open_logs_folder() {
                eprintln!("Failed to open logs folder: {}", e);
            }
        }
        "clear-logs" => {
            if let Err(e) = crate::logger::clear_logs() {
                eprintln!("Failed to clear logs: {}", e);
            }
        }
        "dev-tools" => {
            #[cfg(debug_assertions)]
            {
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_devtools_open() {
                        window.close_devtools();
                    } else {
                        window.open_devtools();
                    }
                }
            }
        }
        // All other events forwarded to frontend via menu-event
        _ => {
            let _ = app.emit("menu-event", id);
        }
    }
}
