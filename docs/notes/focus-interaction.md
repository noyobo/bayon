# Focus and selection

[中文](./focus-interaction-zh.md)

Repository tabs show an amber dot for uncommitted changes; pinned tabs place it on the icon. Hover and the accessible description report the unique changed-file count, including untracked and conflicted files. Unknown or failed status never reports a clean repository. Active status follows the existing watcher; background tabs are checked serially every five seconds while the document is visible and on window activation. Closed tabs discard late results. Pinned and unpinned repository marks share a 20px size so the initials have room around them. Active repository marks boost saturation through a dedicated tab-family token without changing Graph colors. Inactive marks are desaturated and dimmed; names and change dots retain their normal contrast in light/dark and island/line chrome. In the browser demo, open notes alongside another repository, right-click its inactive tab and choose Simulate external change; repeat to restore a clean tab.

Terminal input owns Esc and Control chords, including Ctrl+C, Ctrl+A and Ctrl+Z. Workspace shortcuts yield inside xterm unless explicitly allowed (Ctrl+` visibility, settings, panel navigation and zoom). macOS keeps Command editing, Command+K clear, Command+1–9 terminal tabs and Command+W close; Windows/Linux keep Control input with the terminal, with clipboard actions available from its context menu. Esc first dismisses an active application overlay; otherwise it reaches the foreground terminal program. Hide terminal and Ctrl+` preserve sessions; closing a tab ends its session. In `bun run dev`, enter `agent-demo`: Esc cancels a simulated request, Ctrl+C returns to the demo shell, and hiding/reopening retains the agent. Use `bun tauri:dev` with `sleep 60` or an AI CLI to verify real PTY interruption.

Status: design settled 2026-09-27. Who owns arrows stays [ADR 0015](../adr/0015-semantic-workspace-focus.md). This note is how that focus is painted, and what a pointer may select.

## One frame

Cmd+W closes the active terminal tab when DOM focus is anywhere inside the terminal panel, including its header controls. Closing its last tab disposes the session, collapses the panel, and requests Graph focus. Elsewhere, Cmd+W closes the current repository tab; the last repository returns to Welcome. On Welcome, Cmd+W hides the desktop window. Holding the key does not repeatedly close tabs. The native Close Tab menu uses the same action; the window's traffic-light close still hides the window.

Keyboard control shows one frame. Pointer control does not.

The frame is `:focus-visible` on the element that has DOM focus. A key marks the page as keyboard; a pointer marks it as pointer. Paint the frame on `:focus-visible` only. A `:focus` ring also appears on a mouse click.

A text field, textarea, or contenteditable always shows a frame. The caret has to stay visible. A terminal's caret is that frame. A compound editor draws one `focus-within` border around the shell, not a ring on each inner node.

One frame at a time. When focus moves, the previous frame leaves.

## Where the frame sits

- **Tab / Shift+Tab** lands on a tab stop, and that stop draws the frame.
- **Arrow keys that call `focus()`** draw the frame on that control. Toolbar buttons, surface tabs, and the welcome list do this.
- **Arrow keys in Graph or a file list** do not focus the row. The frame is an inset stroke in the list padding the rows do not paint into, so a row wash cannot cover it. That padding is the list plate ([List style](./list-style.md)): `px-2` plus the scrollport's vertical inset. The stroke is painted on the scrollport. Focus stays on the shell. The row is a selection wash. The wash is the cursor inside the list. It is not proof that Tab arrived, and a pointer click does not turn it into a frame. A sticky group header still fills the top edge when Group by change is on, so that one stroke sits under the header.
- **Arrow keys onto a title** focus that title. Group headers (Modified, Added, Deleted, Renamed) and folder names are controls: `tabIndex={-1}` buttons. Tab does not stop on each of them. `mousedown` does not focus them, so a click leaves no frame. When the arrow cursor lands on one, `focus({ preventScroll: true })` moves the frame onto that button and off the shell. The title does not also keep the row wash. When the cursor returns to a file row, focus returns to the shell and the row keeps the wash.
- **A pointer click** on a button, checkbox, tab, or list focuses it and draws no frame. The next key draws the frame on whatever still holds focus.
- **A Hint** shows when keyboard focus is on the control inside it. A mouse click does not show it.

Graph rows and ordinary file rows stay a logical cursor. They are virtual, so they are not tab stops and they do not take a frame. Do not put a roving-focus group on those lists. Left and right between columns are [Column arrows](./column-arrows.md).

## Roving focus

Roving focus exists so Tab stops once inside a group: the current item is `tabIndex={0}`, the rest are `-1`, and arrows move real DOM focus.

Use it for a Radix menu, the welcome repository list, and the surface tabs. Do not use it for the toolbar. Toolbar arrows move focus, and each button stays its own tab stop.

## Menus, dialogs, selects

Search palettes (Cmd+K, Cmd+O, branch and management panels), toolbar repository/branch switchers, dropdown menus and selects add an accent-colored left bar to the current enabled row. The bar follows cmdk `data-selected` or Radix `data-highlighted`, alongside the shared `--list-bg-selected` row wash, for both keyboard and pointer navigation. It marks the list cursor rather than DOM focus, does not move row content, and remains visible in Line chrome. Tag, stash and worktree management palettes and the MultiDiff popup file picker share the same paint. The existing demo commands, recent repositories (including the missing-folder disabled row), tags, stashes, worktrees and side-lane multi-file review cover it. This treatment is limited to popup options; Graph, working-copy files and settings navigation keep their own selection paint.

Radix menus keep their keyboard flag. Opening with a pointer does not move focus into the first item. Opening with the keyboard does. The current item is a wash for both pointer and keyboard. Do not add a second frame on the item.

A dialog focuses its default control on open. A pointer-opened dialog draws no frame on that control. A keyboard-opened dialog does.

A select trigger uses `:focus-visible`. The open list uses the same wash as a menu.

## Text selection

`html` is `user-select: none`. Source text opts in. Chrome does not.

Draggable: commit subject and body, diff lines, the painted file path, graph summary / author / date, the hover card, inspector author and time, Last commit summary / short oid / time, the editor header path, blame and conflict code.

Not draggable: buttons that already copy or jump (hash, parent oid), ref chips, toolbar, status bar, branch chip, list rows, line numbers. Copy path still copies the full path. A drag on a truncated path copies the painted string.

⌘A follows the last click: the commit message block, or the diff side under the pointer. A text field still wins. The shortcut does not select every draggable node on the page. Whole-file mode must not clear that side just because the diff object was rebuilt.

## Not this

- A frame on every graph row or file row.
- A row wash and a frame on the same title.
- An island-sized focus overlay.
- A hue picked to complement the fill. Filled controls and checkboxes use the neutral ring.
