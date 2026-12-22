# Changelog

All notable changes to Bayon are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Mac installer and Git setup.** The PKG installs Bayon in Applications and selects the CLI by default. Use Customize to opt out. Existing commands are preserved. On first launch Bayon checks Git, commit identity and CLI availability. Recheck Git, SSH and Git LFS under Settings → Git.

- **Signed macOS updates.** Install the first Bayon build with the new update key from the PKG once. Bayon downloads and verifies updates in the background at startup and every four hours. Select **Restart to update** in the status bar or on the welcome page when you are ready.

- **Manual macOS releases.** Download a universal PKG and SHA256SUMS from GitHub Releases. Builds from `main` now default to Developer ID signing and Apple notarization. Release notes show the signing status. The status bar shows the same timestamp and short commit ID as the download.

- **Sticky folders and active indent guides.** In Changes, commit files, and comparisons, up to three parent folders stay visible as you scroll. Highlighted guides trace the current file or folder back to its parents.

- **See failures from post-operation hooks.** A failed post-checkout, post-merge, or post-rewrite hook raises a warning after Git applies the change. View output opens the hook diagnostics, including stdout and stderr. (#183)

- **Swap commit comparison direction.** Reverse the two revisions from the comparison header. The file list and open file reload in the new direction, so additions and deletions trade sides. (#182)

- **Copy a file location from Diff or File History.** Right-click a line and choose Copy location to copy its repository-relative path and line number. Clicking a character also includes its column. Split view uses the clicked side, and deleted lines use the original path when a file was renamed. (#181)

- **Browse saved accounts when cloning.** Choose a GitHub, GitLab, or Bitbucket Cloud account in Clone repository, then browse its repositories or search across pages. HTTPS clone uses the selected account. Manual HTTPS and SSH URLs remain available. (#180)

- **Mermaid diagrams in Markdown preview.** Mermaid code fences render inside the document in light and dark themes. Settings → File Types lets you follow each diagram's style or choose Neo, Classic, or Hand-drawn. Source mode shows the original Markdown, and an invalid diagram keeps its source visible in place. (#176)

- **Rendered preview is a reading mode.** Preview in the file menu or the file-view header renders a document instead of diffing it. HTML (`.html` / `.htm`) loads over the app's own protocol, so the document and its relative assets load together; a device picker fixes the viewport to iPhone or iPad sizes in portrait or landscape and reports the matching user agent and safe-area insets to the page, Responsive fills the pane instead, and Reload re-runs the document. Markdown (`.md`, `.markdown`, and friends) renders in the app with GitHub-flavored tables, task lists, and syntax-highlighted fenced code, resolves a sibling image through the same protocol, opens links in the system browser, and has a Rendered / Source toggle. Raw HTML in a Markdown file is dropped, not run: a repository file is untrusted input. Preview sits beside Diff, File history, and Blame as one control on the file header, so switching reading modes — and returning to the diff — is one click, and picking another file keeps the mode you are in. Esc and the pane's close button go back to the diff. Settings → File Types → Open as preview picks which file types open in the preview instead of the diff; every type stays off until you turn it on.

- **Branch pickers order by last commit time.** After the current branch and the pinned `main` / `master`, locals and remotes in the branch switcher, graph scope menu, and worktree dialog sort by their most recent commit (newest first) instead of alphabetically, so stale topic branches sink and recently worked-on branches are one click away. Equal times fall back to alphabetical order. The PR base picker keeps pinned + alphabetical order.

- **`main` / `master` pinned at the top of branch lists.** Branch pickers (branch switcher, graph scope menu, worktree dialog, PR base picker, delete and stale-branch lists) order the default branch before alphabetical order, including remote forms like `origin/main`, so it is always the first row after the current branch.

- **Media previews in the diff view.** Alongside the existing image diff, PDF files render both versions side by side in the native viewer, and font files (`.ttf`, `.otf`, `.woff`, `.woff2`) show the same sample text shaped by each version. Audio (`.mp3`, `.wav`, `.flac`, `.ogg`, `.m4a`) and video (`.mp4`, `.mov`, `.webm`, and more) open side-by-side players for each version, fetched on demand so large files do not travel with the diff. Image preview now also recognizes TIFF and HEIC/HEIF.

- **Take a file out of an unpushed commit.** Right-click a modified file in the commit file list and choose Take out of commit: the commit is rewritten without that file and its change comes back in Changes, unstaged, so it can be edited or committed separately. Only the most recent, still-unpushed commit can be changed — another commit, a merge or the first commit, an added, deleted or renamed file, a dirty working tree, and an operation in progress all keep the entry disabled and say why on hover. A dialog explains that the hash changes before anything is rewritten. (#166)

- **Repository tab change indicators.** Open repositories show a small dot for uncommitted changes, including background repositories and pinned or worktree tabs. Hover shows the changed-file count; unknown and failed reads stay distinct from clean status. Background checks run serially every five seconds while the app is visible and refresh on window activation. Repository chips use a consistent larger size with more room around their initials. Active chips use stronger saturation, while inactive chips use quieter colors without dimming labels or change dots. The browser demo tab menu can simulate an external file change and cleanup.

- **Syntax from script headers.** Extensionless scripts infer Python, Shell, Node, Ruby and PHP from their first-line shebang, including `/usr/bin/env` and `env -S` forms. Custom file associations and known filename/extension rules stay first. Diff uses loaded file headers even outside the visible hunk and keeps old/new interpreters separate; Blame and conflict views use their own file contents. The syntax-lab demo includes extensionless Python and Node scripts. (#163)

- **File type associations and WXML.** Settings → File Types provides searchable filename rules and a searchable syntax picker backed by the active highlighter. Custom rules persist across repositories, support Plain Text, and refresh Diff, Blame, and conflicts immediately. WXML and TYML share the bundled template grammar with expressions and embedded WXS; WXSS and TYSS default to CSS, while WXS and SJS use JavaScript. (#163)

- **Context-aware Cmd+W.** Close the current repository tab, return to Welcome after the last repository, and hide the desktop window when pressed again on Welcome. With focus in the terminal, close its current tab instead; closing the last terminal tab collapses the panel, and reopening starts a fresh session.

- **Branch context on graph commits.** Hovering or selecting a commit without branch chips reveals a dashed hint for its nearest containing branch in the loaded history. Equally near branches show Shared history, with all candidates in the commit card. Context follows parent links rather than lane colors and stays hidden during reorder.

- **Automatic diff layout.** One shared toolbar button cycles through automatic, inline, and side-by-side modes with colored layout icons. Automatic follows the diff pane width; explicit choices stay fixed and existing preferences are preserved.

- **Desktop-style commit selection.** File, hunk and line checks select changes for the next commit without modifying Git's index. Working diffs compare HEAD with the complete worktree; commit counts and AI previews use the same choices. Changing whitespace filtering clears partial choices and preserves whole-file choices. Filtered views hide line/hunk selection controls. Commit and amend rebuild the index from the selected changes, restoring the previous index if the commit fails. The demo leaves unselected hunks available after a partial commit.

- **Visible whitespace in code views.** Diff, History, Blame and Conflict show subtle space dots and tab arrows while copying the original source. View options remembers Show whitespace independently of Ignore whitespace. Side-by-side diffs hatch missing-line placeholders; actual empty lines keep their normal background. Inline change markers reserve a narrower column.

- **Commit review scope and segmented controls.** Multi-file commits can switch between one-file and all-files reading while keeping the current file. Scope and inline/side-by-side controls share compact segmented icon buttons.
- **Consistent file-view context and navigation.** Diff, History and Blame identify the file and reading context; Diff and History share the Change stepper with MultiDiff. File history has a resizable, remembered list width. View options describe the reading mode in their tooltip and menu; conflict and sequencer blockers remain visible beside Commit. File paths have stronger directory contrast and dense controls have larger pointer targets.

- **Multi-diff file search and cross-file change navigation.** Click the file counter to search paths and jump to a file. N/P and the Change stepper traverse changed blocks across files; bracket keys still step through files.

- **Same-named repository tabs show their parent path.** Tabs add the nearest parent path that distinguishes open clones or worktrees, and return to the short name when it is unique.

- **Embedded languages in Astro, Svelte, Vue, and HTML.** An `.astro` file highlights its template as markup and the lines between `---` fences as TypeScript. `<script>` and `<style>` blocks in Astro, Svelte, Vue, and HTML use TypeScript or JavaScript (following `lang="ts"` or `lang="tsx"`) and CSS, SCSS, or Less. In a Vue template, `{{ }}` and the values of `v-` / `:` / `@` attributes highlight as JavaScript. A diff hunk uses the loaded file text, so a change inside a script keeps that language even when the tags are outside the hunk. A `</script>` inside a string does not end the block. Blame uses the same split. Tag names such as `template` and `style` use the type color. `.svelte` and `.toml` map onto grammars already registered.

- **N and P in file history.** The history diff jumps to the next and previous change with the same keys as the diff view, and shows the same arrows and change count in its header. The jump stops at the first and last change.

- **Cursor CLI as an AI assistant.** Settings → AI lists Cursor's `agent` (and the older `cursor-agent`) next to the other CLIs and runs it in print mode with the local Cursor login.

- **Alt+Up and Alt+Down reach the embedded terminal.** On Linux and Windows those keys never arrived at the shell, so a coding agent's Alt+Up shortcut did nothing. The terminal now sends the Alt sequence itself.

- **Know before you pull.** The Pull button warns before a pull that would stop at local edits or land in conflicts, and a dialog explains what would happen: uncommitted edits the incoming changes would overwrite, or the files a merge or rebase would conflict in. Stash the blocked files, or pull and resolve in the conflict editor. The dry-run preview never touches the working tree, follows the `pull.rebase` setting, and is cached per repository state.

- **Batch branch deletes show progress and a readable report.** Deleting several branches — locally, locally and on the remote, or merged remote branches — takes a blocking dialog that marks each branch as it finishes, so the list cannot be touched mid-run. When any branch is refused, a report replaces the toast: deleted and skipped branches are listed apart, each skip carries a plain reason (protected on the remote, not fully merged, no permission, already gone), the raw server response opens per row, and Copy details keeps the whole run. A protected remote branch now only skips its own row; the rest of the batch still goes through.

### Fixed

- **Hover tips during resize.** Resizing the window while hovering a file no longer triggers a ResizeObserver error when the tooltip switches rows.

- **Folder controls in comparisons.** The comparison file tree stays open until you fold it. Collapse all and Expand all now work from the Files header.

- **File tree alignment.** Open and closed folder icons replace the separate arrows. Vertical guides show which items belong to each expanded folder. Sibling files and folders line up by checkbox, icon, and name. Hover a name for its full path. In Changes and commit files, Home and End jump to the first and last visible rows in the tree.

- **Expanding keeps your place.** Clicking an expand control no longer resets the diff's scroll: the viewport is held across the repaint that inserts the rows, so the control you clicked stays under the cursor. A reload still restores the line you were reading — that is what the reading position is for, and the two no longer fight over the same paint.

- **A preview remembers where you were.** Stepping to another file and coming back returns a Markdown preview to the line you left, the same session-only reading state Blame and File history keep.

- **An open preview follows its file.** A Markdown preview re-reads when the working copy changes, so an edit made outside Bayon appears without pressing Reload, and the document stays painted while it refreshes. An HTML preview asks whether its own file moved — modification time and length — and reloads the page only then, instead of dropping the page's state on every repository event. A preview opened from a range comparison reads the range's end side instead of the working tree, matching the diff beside it.

- **An empty preview says why.** A document with nothing to render now names the reason instead of leaving a blank pane or one generic sentence: no content in the file, too large for the preview to read, binary, not at the revision on screen, or no longer in the working copy with a pointer to File history.

- **A deleted document still reads in Preview.** With a file type set to open as preview, a file that is deleted in the working copy, in the commit on screen, or across a range comparison renders its last version, marked `D deleted` beside the path in the pane header, instead of an empty pane. Markdown renders that text in place, with Rendered and Source both working on it; HTML is served from the commit that still holds the page, so its relative styles, scripts, and images load from the same revision. A file that is only changed keeps rendering its changed side, and the marker appears for a deletion alone. An HTML preview opened on a commit now serves that commit instead of the working tree, matching what the diff and the Markdown preview already read. Both sides are asked before anything is called deleted, so a file that is merely large or binary keeps its own empty state rather than showing stale content, and a rename is not mistaken for a deletion. `docs/legacy-notes.md` is the deleted working-copy row in the demo; HTML preview needs the desktop app.

- **Relative times keep up with the clock.** Commit rows in the graph, commit details, blame, file history, branch lists and recent repositories re-read the clock every 30 seconds, and again when the window regains focus or comes back from sleep, so a row that said `just now` moves on to `1 min`, `5 mins` and `2 hours` with no reload and no new fetch. Before this the label was computed once when the row rendered and nothing ever re-rendered it, so it stayed `just now` for as long as the window sat open. One shared timer serves every label, starts with the first one and stops with the last, and pauses while the app is hidden; the buckets themselves are unchanged. The `commit-lab` demo repo seeds its newest commit at the current second, so that row flips to `1 min` a minute after the app opens.

- **Horizontal scrolling in Diff and Blame uses real glyph widths.** Wide characters such as Chinese, Japanese, and Korean text were measured as one narrow cell each, so those lines panned faster than Latin text and their right edge could not be reached; tab stops drifted the same way. scroll extent, viewport slicing, and wrapped row heights now follow measured glyph advances, so panning moves one pixel per pixel, the end of a wide line is reachable, and wrap allocates the height the text actually needs. The code font is Maple Mono, bundled with the app; CJK glyphs it does not contain still come from the platform font.

- **Reorder uses the history loaded at drop.** The drop is planned and guarded against the commits, HEAD, and refs that exist at release instead of the render where the drag began, so history that finishes loading or a HEAD that moves mid-drag can no longer reject the drop or leave the new tip outside the rewrite. The published-commit gate also runs once refs finish loading instead of being skipped on a cold open, and Esc after a squash no longer restores commit ids the squash rewrote.

- **Drag reorder and squash respect the rewrite rules.** Dropping in reorder mode now refuses commits that are already on a remote and refuses while another operation is running, matching the commit menu, and the Hand toggle is disabled during an operation. A drag whose button release happens outside the window is cancelled instead of leaving a live drop that a later click would apply.

- **Graph drag and squash finish cleanly.** Dragging near the top or bottom of the list auto-scrolls, scrolling re-targets the drop, and rows loaded mid-drag are droppable. A background Graph reload no longer clears the squash message, a reload failure after a successful rewrite is reported as a reload problem instead of a failed rewrite, the selection lands on HEAD when the rewritten commit disappears, and a right-click during a drag no longer opens the row menu.

- **Reorder mode stays with its repository.** Switching to another tab no longer leaves it in drag mode, Esc closes only the dialog or palette on top instead of exiting the mode, and a touch drag can start and release on the handle.

- **Demo mode rewrites the repository you opened.** Reorder and squash in the browser demo now plan and apply against the active demo repository instead of the main fixture, and a missing base fails instead of substituting five commits.

- **Dragging a commit down lands where you drop it.** A downward drag used to skip one row, so dropping onto the lower half of a target placed the commit below the next one, and dropping onto its upper half placed it below the target. The insert line now matches the resulting order in both directions, including a drop below the oldest commit in the range. A multi-selection moves as one block instead of moving only the dragged row.

- **Dropping commits together squashes into the target.** Dragging one or more selected commits onto another commit's body folds them into the commit you dropped on, even when other commits sit between them, and keeps the target's place in the history. Dragged commits replay in their original order. Before, a non-adjacent drop folded a neighbour into the older commit and left the target untouched.

- **Continue retries a blocked rebase commit.** If a working-copy file prevents Git from applying a commit, Bayon identifies the stopped commit and reports the blocking paths it can identify. After the file is moved aside, Continue retries that commit and pauses for normal conflict resolution if needed. (#179)

- **Discard staged changes by exact file path.** Files with glob characters in their names affect only the selected paths. Selecting a staged rename restores the original path, and a busy Git index blocks the batch before any files are trashed. Paths that cannot be restored are reported while the rest of the batch completes. (#178)

- **Late fetches keep the current repository's Graph.** If a fetch or pull completes after you switch tabs, its refresh leaves the current repository's history and selection in place. (#177)

- **Squash messages stay editable.** Dragging commits together opens a dialog whose summary and description now keep the text you type instead of resetting to the original commit message on every change.

- **Auto-fetch no longer blocks a manual pull.** The background auto-fetch only updates remote-tracking refs, so a manual Pull — or Push, or Fetch — landing inside its fetch window used to be turned away with "Auto fetch is already in progress". Auto-fetch now runs outside the per-repository network-operation guard: manual operations still serialize against each other, while auto-fetch yields to a running manual operation and otherwise overlaps harmlessly, with Git surfacing a native ref-lock error only if two fetches actually collide on the same ref.

- **New changes stay out of a narrowed commit.** Unchecking any file — or picking hunks or lines — narrows the set, and from then on a file that appears later, for example one written by another program, arrives unchecked instead of joining the commit silently. Files that were already checked stay checked; only paths that show up afterwards are held back. Each row of a held-back file is marked New, and the Changes header counts them with a button that includes them. Committing or checking everything returns to including new changes as before. (#165)

- **Commit summary keeps the case you type.** The Summary field in the inline Working Copy commit box and in the Commit box dialog turns off auto-capitalization, auto-correct and auto-complete, so macOS no longer rewrites a leading lowercase word such as a `fix:` prefix. Spell checking stays on for the summary and the description.

- **Terminal keys belong to the foreground program.** Esc reaches shells and AI CLIs without hiding the terminal. Control editing chords, including Ctrl+C interrupt and Ctrl+Z suspend, bypass application editing commands. Workspace shortcuts yield while terminal input is focused, with explicit exceptions for terminal visibility, settings, panel navigation and zoom; macOS keeps Command editing, terminal tab switching and closing. Ctrl+`or Hide terminal preserves the session. Native Windows/Linux edit accelerators no longer steal Control input. The browser demo includes an`agent-demo` cancellation and interrupt scenario.

- **AI commit controls stay visible.** Both inline and dialog commit boxes offer the generation wand, aligned with the Summary field. The inline length counter stays in the same row. Generation and Review remain visible but disabled when AI is unavailable or the commit has no selected changes, including empty commits. Hover explains why and points to Settings → AI for connection testing. The CLI demo supports a `demo-unavailable` model override to exercise failed connections and recovery.

- **Push with tags skips unchanged refs.** Compare branch and tag object IDs against the push destination before sending updates. Fully synchronized repositories report Everything up-to-date without running pre-push hooks. Matching tags stay untouched; conflicting tag objects are rejected without overwriting them, and force-with-lease checks also apply when pushing tags.

- **Copyable informational text.** Dialog titles, descriptions, body text, and toast messages support native text selection, including WebKit. Push rejections affecting both a branch and tags explain that Push with tags sends all local tags and suggest ordinary Push to isolate the rejection, while preserving the server details.

- **Word diff follows split and joined lines.** A one-line callback expanded into a block keeps its declaration and existing call unmarked across the new lines, highlighting the added guard and syntax. Joining lines uses the same comparison. Exact identifiers anchor before subword refinement, so imports inserted around an existing camelCase, snake_case, acronym, Unicode or dollar-prefixed name retain complete highlight boundaries. Both matching stages share a bounded cell budget.

- **Word diff preserves import boundaries.** Inserting `logPath, ` before `logPathText` highlights the complete added import instead of matching its shared identifier prefix. Removing the import uses the same boundary alignment.

- **Push loading follows its repository.** Switching or closing a repository clears its busy indicator from the current view. Reopening restores the indicator only while that repository's network operation is still running, and completion or failure clears it without affecting another repository's operation. The temple-ui demo push waits eight seconds to exercise tab switching and reopening.

- **Conflict views follow external edits.** File changes reload automatically while no draft is in progress. Existing picks and hand edits are preserved with a reload prompt; externally staged resolutions disable saving and offer the next conflict or close. Saving checks the disk content and Git conflict state again before writing. The demo includes external-edit, marker-removal, and resolve-and-stage simulations.

- **Conflict window controls stay clear.** On macOS, the full-window conflict resolver reserves the same traffic-light gutter as the repository title bar, keeping its icon and file title clear of the native window buttons in both chrome styles.

- **Consistent popup selection.** Command and tag/stash/worktree management palettes, repository and branch switchers, the MultiDiff file picker, menus and selects mark the current enabled row with an accent-colored left bar alongside one shared selection background. Keyboard and pointer selection share the marker without shifting row content.

- **Working diff file switching keeps the painter mounted.** Inline and side-by-side diffs update their rows and measurements in place when file or hunk shapes change, avoiding wholesale code-pane replacement. The demo includes long/short files for repeated switching with wrapping and whole-file context.

- **Fresh repositories show empty history.** A repository with only `git init` displays No commits yet in the current-branch view instead of a missing HEAD reference error. The empty state guides users to Changes for their first commit and offers Add remote when none is configured, using the remote editor's default `origin` name. No remote is required to browse local history; invalid selected references still report errors.

- **Commit review prepares resources alongside selection.** Clicking a commit begins reading its file manifest and preferred file resources before the Inspector follows. Cached manifests paint immediately, and a commit Diff publishes its text and ready state in the same update. Retained Diff bodies and minimaps keep their actual revision context and avoid parent-only rerenders. The commit-lab large/small lockfile pair exercises repeated warm switching; keyboard repeat still defers following and superseded manifests do not start body reads.

- **Warm commit reviews reuse prepared rows.** Switching revisions retains the matching text for the painted Diff and reuses split text, whole-file expansion, gap geometry and row preparation while that snapshot stays visible. All-files review publishes cached documents across separate paint opportunities so neighboring files do not all mount in the same update. The commit-lab large/small lockfiles and many-files review exercise both paths.

- **Large commit reviews load files near the viewport.** All-files review publishes the file manifest first, then reads individual diffs in small batches and mounts only nearby file bodies. Offscreen shells retain measured heights and expanded context can be restored when revisiting a file. Single-file and all-files review share bounded Diff/text resources; progressive syntax updates repaint only when visible lines change. Search and N/P can load an unseen target instead of requiring every file to render first. The commit-lab includes a 34-file review with a large lockfile, image and binary entries.

- **Commit browsing prioritizes selection, files, then Diff.** Graph and file cursors update first; Inspector and file-view work follows a paint opportunity, and superseded opens are cancelled. Native commit file lists share pending reads and a bounded cache. Diff expansion controls stay within the virtual viewport instead of mounting every hunk's buttons, and commit Diff data renders as a transition. The commit-lab lockfile fixture exercises many separate hunks.

- **Responsive lockfile diffs.** Moved-block detection indexes added blocks instead of repeatedly scanning every candidate, and reuses matches while the Diff content is unchanged. Alternating large lockfile revisions avoids repeated matching work; duplicate blocks, expanded context and edited content keep their existing move colors. Packaged diagnostics correlate commit selection, Diff loading, native queue/engine time, moved-block and row preparation, and delayed animation frames by revision and file.

- **Actionable push rejection messages.** Branch protection failures explain the required rules; explicit direct-push restrictions guide users to a pull request. Generic server hook refusals stay generic instead of claiming branch protection. View details preserves the rejected refs and remote response. Handled refusals do not escape as uncaught UI errors. Force retries use the same guidance, and the demo includes protected-branch and unexplained-hook refusals on different remotes.

- **Whitespace-filtered working diffs hide selection chrome.** Ignore whitespace hides the change bar and line/hunk checks. Exact comparison restores them; whole-file commit choices are preserved.

- **Independent diff context and whitespace options.** Hide unchanged regions folds context inside hunks as well as gaps between them. Show whitespace controls symbols, while Ignore whitespace excludes all whitespace differences. Added blank lines remain changes and ignored replacements retain context coordinates. Changing working comparison mode clears partial commit choices while preserving whole-file choices.

- **SQL demo starts at the changed region.** The palette seed diff keeps three context lines around its edits instead of embedding the entire file in one hunk. Expand controls and Whole file restore the complete SQL content, without synthetic trailing lines.

- **More readable word diffs.** Changed runs use an optimal ordered line pairing instead of the first similar candidate. Unicode and identifier subwords refine separate edits; shared prefixes and suffixes keep small changes on long lines affordable. Unrelated or over-budget replacements retain only line paint. Templates use the same inner-diff path, and inline/split/wrapped views share full-line ranges. The demo includes inserted lines, camelCase, Chinese and long-line edits.

- **Line-number gutters fit large files.** Inline and split diffs reserve width from the largest old/new coordinate and loaded file length, keeping checks clear of four- and five-digit numbers. Width does not shrink while filtering or scrolling the same file. The demo includes a 9999-to-10000 boundary.

- **Softer change-bar backgrounds.** A subtle neutral tint separates the column from the gutter; lighter accent steps distinguish unselected, partial, selected and hovered blocks, with check contrast following the new plates.

- **Quieter empty-line placeholders.** Diagonal stripes use a softer theme-aware stroke while retaining continuous alignment across split rows.

- **Continuous split-diff empty stripes.** Missing-line placeholders share a fixed stripe tile and align its phase to their virtual content position, joining across consecutive rows and wrapped heights.

- **Accent diff selection steps.** Change bars use lighter, distinct unselected, partial and selected washes. Line and hunk checks share accent ink whose lightness adapts to their backgrounds; hover adds a separate wash step.

- **Diff check contrast across themes.** Theme and accent changes choose check ink from the composited line and hunk backgrounds, retaining theme foreground where readable and using dark or light ink otherwise. Hover checks remain opaque.

- **Diff line selection alignment.** Line and hunk checks share the same centered icon slot, theme-aware ink and hover/focus behavior instead of placing line checks against the row's top edge.

- **Working-copy diffs render with commit selection.** The viewer uses the complete worktree text for highlighting and no longer references a removed staged/unstaged paint variable.

- **Diff selection waits for the current document.** Line and hunk actions wait for the current diff after whitespace toggles or status refreshes; stale line menus close. Changed files invalidate partial choices instead of reusing old line coordinates.

- **Diff change bars stay aligned after expand controls.** Headers and gaps with two expand actions contribute their full height to change bars and split connectors, keeping later change blocks beside their code rows.

- **Inline diff change markers render reliably.** Addition and deletion glyphs use complete CSS utility names so the stylesheet includes their `+` and `−` content.

- **Syntax highlighting reuses parser sessions across Diff, Blame and Conflict.** Reopening unchanged content reuses cached runs; downward expansion parses only added context, and edits or upward expansion reuse later lines only after both diff-side states converge. Existing colors stay visible during expansion, shared native listeners prevent stale requests, and progressive paints are coalesced per frame.

- **SSH signing works with 1Password.** The signing buffer has no extension, so both ssh-keygen and op-ssh-sign write the signature to the path the app reads.

- **History search preserves a manual selection.** Clicking a commit while a query is debouncing, searching, or loading its first match keeps that commit selected. Matching selections update the search counter.

- **Diff lines keep the grammar's tokens.** A hunk line is classified as a whole line, and each hunk starts a new highlighter. An unclosed comment at the end of the previous hunk does not paint the next one. Word diff and the horizontal window only paint a background or a slice on top of those tokens, so `function` and `const` stay keywords when the hunk is collapsed.

- **Create pull request can push the branch.** When the current branch has no upstream, the note includes Push. The push goes to the selected target remote and leaves the title and description in place. Create stays disabled until the branch has an upstream.

- **Dragging a selection past the right edge of a long line pans the diff.** The selection keeps growing with the pointer, and it is still there after the line scrolls off screen and back. Wrapped lines stay wrapped and do not pan. Split view still pans both sides together. Word diff uses the same window, so a short line does not stay pinned at the left after you scroll past it.

- **Traffic lights sit on the repository tab row's center line.** macOS 26 enlarged the native window controls, and the offset that positions them had not followed, so they read noticeably above the tabs. The controls now share the tab row's vertical center in both chrome styles.

- **Pull request refusals explain the token.** Creating a pull request from a fork into the upstream repository with a fine-grained GitHub token now says why GitHub refused it: such a token can only act on repositories of the account it was created for, so it needs a classic token with the repo scope. The same refusal on your own repository points at the missing pull request permission.

### Removed

- **Standard workspace layout.** Graph | Inspector | Diff is gone. The workspace is Changes / History. StatusBar keeps a single Reset layout control. A saved Standard preference and an old boot stamp open on Changes. The Graph no longer paints a WIP row.

- **Git operation undo/redo.** Toolbar Undo/Redo, ⌘Z / ⌘⇧Z, command-palette entries, and the in-memory undo stack are gone. Recover with commit context menus (reset/revert/checkout). Native Edit-menu undo for text fields is unchanged (#146).

### Changed

- **Bayon website.** Explore features and downloads in English or Chinese. The home page follows your theme and shows the current split diff.

- **New Bayon icon.** A rounded B with two connected commits replaces the gold ring on the desktop, in the app and on the website. The welcome page and website use deep amber in light mode and champagne gold in dark mode, independent of the accent color.

- **Choose System, Dark, or Light in one click.** Settings → Appearance keeps your palette when you switch modes. The swatches preview the chosen mode and the card shows the active theme name.

- **Word diff stays off for added and deleted files.** A file with one side has no counterpart line to compare, so the View options entry is disabled with that reason instead of sitting on and painting nothing. The preference itself is untouched and returns on the next file that has two sides. Pairing skips the alignment those hunks can never use, which also removes the per-line word work it was doing to reach that answer. (#168)

- **Automatic layout keeps one-sided files in one column.** Added and deleted files have nothing on the other side to compare, so Automatic stays inline for them at any pane width instead of filling half the pane with empty placeholders; modified and renamed files keep side-by-side. An explicit Inline or Side-by-side choice is still honoured. A multi-file stack resolves the layout per file, so change stepping and the minimap follow the rows that file paints.

- **Commit shortcuts explain missing selections.** Pressing ⌘Enter / Ctrl+Enter without selected changes shows “Select some changes first” in both commit boxes and preserves the draft. File filtering keeps the complete commit selection and count; explicit empty commits, amend and merge completion retain their existing behavior.

- **Stacked graph refs and complete commit cards.** Multiple branch refs share a stacked chip on the row, matching the multi-tag shape and replacing +N. The commit card shows every branch chip in a bottom row below the hash and remote link, with lane colors, local outlines and remote fills; long names wrap. Hash and remote actions use quiet inline styling with hover feedback. Ref chips no longer open a second tooltip.

- **Readable filled graph ref chips.** Filled remote chips choose dark or light text from their lane fill's luminance, including bright green, yellow and cyan lanes in both themes. Outlined local chips retain lane-colored text, icons and borders.

- **More distinct graph lane colors.** Successive lanes jump across the hue palette instead of using neighboring reds and oranges. Nodes, merge lines, ref chips, hover emphasis and tail gradients share the same stable color mapping in light and dark themes.

- **Welcome search prioritizes repository names.** Exact names, name prefixes, and name substrings rank ahead of path-only matches; each tier uses the last-opened time. Clearing search restores the recent list (#162).

- **Consistent diff context controls.** Inline and side-by-side views use GitHub Desktop-style expansion controls in the left hunk-header gutter. Long gaps stack Expand Down above Expand Up; short gaps show Expand All. Trailing context has its own Expand Down row. Each direction reveals up to 20 lines. Multi-file controls explicitly say Expand/Collapse all files. The first expansion preserves the reading position even before scrolling.

- **Working and review diffs use different chrome.** Only working-copy diffs show change bars, hunk staging controls and inner split gutters. Commit, range, history and multi-file reviews put each gutter on its own left edge. Whitespace filtering stays visible, with staging warnings limited to working views.

- **Diff reading positions survive layout changes and view round trips.** Inline/split, wrapping, whole-file and whitespace changes restore a code-line anchor. History restores its selected revision and list position; Blame restores its scroll positions. Reading state is scoped to the repository, file and revision for the current app session.

- **Multi-diff split views put each side’s line numbers on its left edge.** Working-copy diffs keep their inner gutters beside the hunk staging bar.

- **Multi-diff omits the change bar and its background.** Inline and split stacks use that space for the diff; working-copy views keep their change bars and staging controls.

- **Welcome uses the available window space.** Recent repositories fill the remaining height and width, with a compact header, responsive search, and keyboard navigation that scrolls the selected row into view. Recent history keeps up to 1,000 repositories instead of 30.

- **Multi-diff scrolls as one page.** Expanded files flow into the next file without an inner vertical scrollbar. File titles stay sticky, file stepping and folding keep their positions, and inline, split, wrapped, and whole-file diffs render only the visible slice of each file.

- **Working copy demo includes the pairSides edit.** `packages/core/src/diff/pairSides.ts` shows that diff, including the comment lines that changed with the code.

- **Working copy demo shows both hunk check states.** `CommitGraph.tsx` keeps the first hunk staged and the rest open, so one diff paints a checked change bar and an open one.

- **Word diff follows anchored lines.** Identical added and removed lines in one hunk sit on the same row. An insertion between them is its own row, so word marks compare a line with its match instead of the next line down.

- **Word diff skips a dissimilar neighbor.** Between identical lines, a changed line pairs with a later line only when the words still match. Punctuation and repeated tokens do not count, so two statements that share `=` and `;` stay on their own rows. An unrelated insertion stays on its own row, in inline and side-by-side. One replaced line still shares a row. A line too long to diff token-by-token takes the word wash on the whole line.

- **Word diff ignores a shared sliver.** Two paired lines that barely overlap keep the add or delete wash and get no word marks. A `/` shared by a statement and a comment is not an edit. An edit inside a similar line, and text inserted onto a line that otherwise matches, still get word marks. Inline and side-by-side use the same comparison.

- **Moved blocks read as moved.** An identical run of added and removed lines, long enough to be a block, uses the info wash instead of red and green. The minimap paints that run in the same info color on both lanes. The lines stay additions and deletions, so stage and next-change still treat them as changes, and word marks stay off on that block. Inline and side-by-side share one line paint. A merge conflict that includes the ancestor paints those lines once, above the two sides.

- **Diff view options are shared.** Word diff, ignore whitespace, wrap, and show whole file live in one View options menu on the diff, stacked commit diff, file history, and range diff. Show whole file stays on when you switch files and after a reload. A whitespace-only diff says so, and says that line and hunk stage are off.

- **Reconnect keeps the account.** Reconnect with a new token names that account, locks provider, host, and username, and its button reads Reconnect.

- **Settings sections match the job.** Appearance keeps theme, chrome, accent, graph authors, zoom, and motion. General holds the commit box, sound, the bayon command, and the audit log. Git leads with identity and profiles, then fetch, pull requests, the clone folder, and the git used for hooks.

- **Source text can be selected.** Commit messages, diff lines, file paths, and the author, time, and summary next to them can be dragged. ⌘A selects the commit message when that block was clicked, or the diff side under the pointer. A text field still takes ⌘A. Hash chips, branch chips, the toolbar, and the status bar stay controls. Copy path still copies the full path; a drag on a truncated path copies what is painted.

- **Multi-diff can show the whole file.** The stacked commit diff uses the same Whole file toggle as a single file. Open sections fill in. A collapsed section waits until it is opened.

- **Current branch can hide incoming commits.** Graph actions → Incoming changes stays on by default, so Current branch still includes the upstream and the base. Turning it off walks only the checked-out branch, the same set as `git log --oneline --decorate --graph`. All branches is unchanged. Current branch and All branches are mutually exclusive. The branch list under the filter is a multi-select. The menu is headed Graph scope; arrow keys move the row wash and Space toggles the checkbox.

- **Folder tree arrows follow the outline.** In Changes and commit files, Up and Down land on folders. Right expands a collapsed folder or moves into it; Left collapses an expanded folder or moves to its parent. The list focus ring still appears only after keyboard focus and still frames the whole list. A selected folder keeps the row wash and does not close the diff.

- **Folder labels do not draw their own focus frame.** Clicking a folder name no longer puts an inset box around the chevron and the name. The list focus ring and the selected-row wash stay.

- **Enter and Space on a working-copy group include that group.** In Changes, with Group by change on, either key on Modified, Added, Deleted, or Renamed stages or unstages every file in that section. Clicking the header still folds it. The header does not draw an inset focus frame.

- **Arrow keys stop on a change-group title.** Up and Down land on Modified, Added, Deleted, and Renamed the way they land on a folder. Right expands a collapsed title or moves into it; Left collapses an expanded title or moves back to it. The open diff stays on the current file until the cursor lands on a file again. On a commit, Enter folds the title and Space does nothing.

- **Enter and Space on a working-copy folder include that folder.** In the Changes file tree, either key stages or unstages every file inside it, the same as the folder checkbox. Left and Right still collapse and expand. Enter on a file still opens the diff; Space on a file still toggles that file. Commit file trees keep Enter as expand and collapse, and Space there does nothing.

- **Force push confirms before overwriting.** Toolbar and command palette Force push open a confirm dialog. Fetch in that dialog updates the remote and, when the branch is behind, lists commits the push would drop. The push still uses force-with-lease. A rejected fast-forward keeps the Force push / Pull (rebase) dialog.

- **Component role tokens.** Button, list, menu, field, tab, switch, and checkbox expose their own radius, border width, padding, and rest / hover / active / disabled / checked colors. Each family is a file under `packages/design-system/src/tokens/`, imported by `tokens.css`. Shared corners are `--shape-*`, opacities are `--opacity-quiet` / `--opacity-dim` / `--opacity-soft`, and washes that used to be Tailwind `/10` `/30` `/60` are full colors in `accent.css`, `chrome.css`, and `status.css`. Status colors are `--status-success`, `--status-warning`, `--status-error`, `--status-failed`, and `--status-info`. Graph lanes are an HSL wheel, hue every 10° (`--graph-0` … `--graph-35`). Neutral grays are written out for dark (`:root`) and light (`.light`). Accent-colored roles read `--accent`. They do not alias `--surface`.

- **Accent, chrome style, and the seam are separate.** Accent-colored controls follow one triplet, `--accent`. `applyAccent` and named accent classes set it next to `--primary`. Neutrals and status colors stay written out. The default chrome is still the island (rounded plates, shadow, transparent gutter). Class `chrome-line` (`tokens/themes/line.css`) overrides geometry only: square corners, no island shadow, and a 1px seam. Pane headers use `--header-inset`, so a flush seam does not stick titles to the edge.

- **Column toolbars keep a glass plate.** Changes, and the diff / inspector / graph headers, paint the theme's glass at 95% (`--glass`, the same step as before the token split). It is no longer a fixed dusk gray. Working Copy / History keeps the canvas gutter behind the selected tab.

- **Appearance can switch chrome.** Settings → Appearance → Chrome chooses Island or Line. Line adds `chrome-line` and is remembered: square corners, no island shadow, a 1px seam, a hairline under the toolbar, and no tab shoulders. The title bar keeps its height so the macOS traffic lights stay centered on it. Keycaps stay rounded. Island stays the default. Accent and the color theme do not move with it.

- **Status bar build id is the compile time.** The bottom-right label is `v{version} · MMDDHHmm` from the local clock, not the git hash.

- **Only an empty file dock sits on the canvas.** A diff, blame, or file history keeps the island plate. Changes, History, and the Inspector keep theirs too. Empty states no longer paint the canvas over those columns. History with no commit keeps the Inspector header: the Commit title and Back to working copy. Column blanks share the column's vertical center, ignore clicks, and paint no plate. The caption block keeps one height, so a longer line does not lift the icon. The temple texture is part of the window body, so every island sits on it.

- **Stage on the diff file row is icon-only.** Hover and the button name still say Stage file or Unstage file.

- **Split buttons tint the other half on hover.** The half under the pointer keeps the normal control plate. The other half takes the same ink at a lighter alpha, so it no longer stays blank.

- **The dock stays on the selected row.** Switching to Changes, or Back to working copy, selects a working-copy file when the list has one. Clearing the History selection clears the dock with it. A side-lane commit keeps Multi-diff until the selection leaves it: no close button, and Esc does not dismiss it. A blame or file-history line that jumps to its commit shows that commit on the graph and keeps the file when the commit still has it. An empty commit clears the dock, and its file list says No files. History with no commit says No commit selected, not No files. A working-copy path is one row. Staged is that row's checkbox: included, not included, or partial. The diff is one scroll; each hunk's check is staged.

- **A commit with files selects one in the Inspector.** Opening a commit no longer leaves its file list without a row while the dock shows something else. The first file opens in the diff.

- **Blame and File history go back to Diff.** The tools-row control is Back to diff, not Close. Esc does the same, then stops. Diff has no close button. While the list still has a file, one stays selected; the dock is empty only when the working copy is clean or the commit changed no files. Those empty states say No changes and No files.

- **One stepper everywhere.** Previous / position / next had drifted into two shapes with their own
  chevron sizes: a bare row in the diff and multi-diff file toolbars, a bordered pill in the
  conflict resolver and graph find. All five are now the same `Stepper`, the pill, and all five
  name what they are stepping through — File 15 of 18, Conflict 1 of 4, Match 2 of 30.

- **The conflict resolver no longer flashes when you change file.** It fades in on open, and
  because stepping to the next conflicted file rebuilds the whole overlay, that fade replayed every
  time. The fade is gone; the view just swaps.

- **The conflict banner opens Bayon's own resolver.** Merge / rebase / cherry-pick / revert led
  with Open in {editor}, which sent you out of the app and sat disabled until you had configured an
  external editor. It is now Resolve conflicts, the banner's primary button, going straight to the
  side-by-side view on the first conflicted file. Opening a single file externally is still on its
  right-click menu.

### Added

- **Submodule, binary, and a clean tree say what to do next.** A submodule opens as a card with both commit SHAs and Open submodule, not a text hunk. A working-copy binary can be opened with the system program; a binary in history cannot. An empty working tree offers Publish, Pull, or Push from upstream, ahead, and behind. In sync it stays the check mark. A filter that hides every row stays "No changes match the filter." (#159).

- **Image diffs show the canvas.** A modified image switches between 2-up, Swipe, Onion Skin, and Difference. 2-up draws a checkerboard behind transparent pixels and lists width, height, and file size under each side, plus the byte change. An added or deleted image shows that size line and the checkerboard without the switch (#158).

- **Delete merged remote branches.** Fetch menu and the command palette list remote branches already contained in that remote's default branch. The default branch and the current upstream stay off the list. Confirming deletes them on the remote. Squash-merged branches are not listed.

- **Changes can select more than one file.** Command-click (Control-click on Windows and Linux) toggles a row. Shift-click and Shift+arrow extend along the rows that are open: the flat list, open change groups, or the expanded file tree. Command-A selects those visible rows. The diff stays on the primary file. Right-click inside the selection includes, stashes, or discards the whole set. Blame, Edit, and Ignore stay disabled when more than one file is selected. A partial file is still one row; the checkbox is the include state (#157).

- **Folder rows in the file tree have a context menu.** Right-click a folder in Working Copy, commit files, or a stash. Blame, File history, Edit in app, View on Remote, and Ignore File stay in the menu and are disabled. Reveal, open externally, copy path, include / exclude, stash, discard, and Ignore Folder still run; the per-file actions apply to the files inside the folder.

- **Change groups collapse.** With Group by change on, each status section in Working Copy and Commit details folds from its header. Arrow keys move through the sections that are still open. A folded section that still holds the selected file keeps the selection color and shows that file's path. Tree view is unchanged.

- **Open the diff file in your editor.** The file-name row puts the same editor split button as the title bar at the far right, behind a divider. The main click opens that file; the menu picks the editor.

- **Chrome-style repository tabs.** Open repos share the title-bar strip: equal widths that shrink together, a color mark before the name, and a hover freeze so the close button stays put for a burst of clicks. Right-click Pin keeps only the mark, slides the tab to the left, and blocks a free tab from dragging past it. The same menu shows the path, Reveal / Copy path, Close other tabs, and Close tabs to the right; pins stay. Terminal and in-app browser tabs pick up the equal-width strip only.

- **History list height locks once the current graph total is known.** Opening stays paged; after idle the header shows the exact count and the scrollbar stops growing as older pages arrive. The number matches the current graph scope, not the whole object store (#156).

- **Guided recovery when a push is rejected as non-fast-forward.** A plain push that the remote refuses (you amended or rebased commits you had already pushed, or a teammate pushed new work) used to surface libgit2's raw `cannot push non-fastforwardable reference` error with no way forward. It now explains the situation and opens a dialog: when the divergence looks like your own rewrite (every upstream-only commit is yours), Force push leads (force-with-lease, so it is refused if the remote moved unexpectedly) with Pull (rebase) as the alternative; when the remote has someone else's work, Pull (rebase) leads and Force push is the guarded fallback. A standing Pull (rebase) entry is also available in the Pull menu and command palette. Demo mode's diverged repo (landing) reaches the whole flow (#151).

- **Resolved conflicts stay visible in Working Copy.** Resolving a conflict stages the result, which
  until now was indistinguishable from a file git merged cleanly — the row simply turned into an
  ordinary staged change. Those rows now carry a green check and a "Conflict resolved — the merged
  result is staged" tip for as long as the merge is in progress, read off the `# Conflicts:` block
  of `MERGE_MSG`. Demo mode seeds one of its merge conflicts already resolved, so all three states
  (conflicted, resolved, ordinary) sit in the same list.

- **Clearer conflicts.** The two panes align on identical lines instead of zipping by index, so
  unequal sides stop sliding out of step; paired lines get syntax highlighting and a word diff that
  follows the global Word diff switch. Naming follows VS Code: the panes are Current and Incoming
  (the invented A / B badges are gone), each conflict header carries Accept Current / Accept
  Incoming buttons that read Remove once a side is taken, and hand-edited blocks say Manual
  Resolution. Pick order is now the result order — taking Incoming before Current writes incoming
  first, and the result line says which, the same way VS Code's merge editor does. ← and → take the
  left and right pane (↑ / ↓ still jump between conflicts). Each conflict now sits on its own raised
  surface with a gap around it, so it reads as a block against the flat context; the one you are on
  is tinted in both the sides pane and the result. A rail down the right edge maps every conflict
  onto its place in the file, coloured by state, click to jump. Keycaps are smaller and stand up off
  the surface instead of wearing a flat drop shadow.

- **Clearer diffs.** Side-by-side lines zip deletions with additions in order. Replace connectors overlay the pane seam; an empty split row gets a red/green hairline at the delete/insert slot. Ignore whitespace (`git`-style ignore-all-space) sits next to Word diff. Hunk/line stage stays off while whitespace is ignored so apply still matches the real index.

- **Rspress documentation site** under `website/`: bilingual (en/zh) homepage and starter guide, `make docs` (or `bun run website` / `website:build` / `website:preview`), SSG-MD `llms.txt`, and Mermaid diagrams via `rspress-plugin-mermaid` (#150).

- **More accent colors, plus a custom one.** Settings → Appearance adds Turquoise, Indigo, and Amethyst. The last swatch is a color picker; the choice is saved and follows light and dark themes. Graph and diff colors stay semantic (#148).

- **Undo the last unpushed commit from Working Copy.** When HEAD has not been pushed, a Last commit strip sits above the commit box (dirty or clean tree) with Undo — mixed reset to the parent and restores the message into the draft (Desktop parity). Dirty trees (or undoing a merge tip) get Desktop's warning dialog before Continue; a clean tip undoes immediately. After undo, the draft is restored and the inline summary is focused when the commit box is visible — the Commit box dialog is not opened. The dialog itself never shows a Last commit strip. Checking Amend (inline or dialog) shows an Amending bar without Undo — leave Amend to undo from the Last commit strip instead. During merge / rebase / cherry-pick / revert, a banner under the Changes header explains the operation and offers Use ours, Use theirs, Open in editor, and Abort. Unresolved conflicts disable Commit. Amend / Empty live on the commit box (or dialog when the box is hidden); the old clean-tree Amend… / Empty commit… strip is gone (#147).

- **System sound feedback.** Operations that finish with a toast, clipboard copies, and delete/discard play short OS system sounds (macOS `afplay`, Windows `MessageBeep`, Linux canberra). Toggle under Settings → Appearance → Sound feedback (on by default) (#145).

- **Edit a commit message in place.** Unpushed commits only: Inspector Edit / double-click, or Graph → Edit commit message…, opens the Commit box (Edit message). HEAD keeps the tree and index; an earlier commit rewrites the ones above it (clean tree required) (#144).

- **Default clone destination.** Settings → Git → Clone destination picks the folder the clone dialog starts from; a successful clone remembers that folder (#144).

- **Fine-grained GitHub tokens, explained.** The account form still links classic tokens and now mentions fine-grained tokens with Contents + Pull requests (read and write) (#144).

### Fixed

- **File stepper follows the file list.** Previous / next file, and the "File N of M" count, walk the rows on screen: path order, change groups, or the folder tree, including a filter and folded sections.

- **Follow system tracks the OS across sleep and the next launch.** The palette reads the same appearance Chromium uses (`NSApp.effectiveAppearance`), not the webview media query and not the cached window theme. A pin from a locked theme is cleared before that read. Wake, activate, and showing the window again re-read it, so a machine that slept through sunrise opens on the light side.

- **Follow system applies the OS appearance immediately.** Checking Follow system while a light or dark theme was locked used the webview's pinned color scheme, so the palette stayed on that side until the OS appearance changed again. The window theme is cleared first, then the current pair switches to the live OS side.

- **Discarding several files plays the trash sound once.** A folder discard, Discard all, and a multi-file discard used to move each path to the Trash on its own, so macOS played the Finder sound once per file. Each of those operations now trashes its paths in one call and plays the delete sound once (#157).

- **Dialogs open in the center.** Tailwind 4's `translate` utilities no longer share a property with the entrance keyframe, so Settings and other dialogs no longer appear at the top-left and then jump.

- **Dialogs close with the same fade.** Settings and other dialogs scale out and the scrim fades; the node stays until that animation ends.

- **Right-click menus scale open and closed from the pointer.** They use the same dialog motion; the node stays until the close animation ends.

- **Command palette and the other Alfred panels animate in and out.** ⌘K, branch switch, Go to Panel, and the manage panels share the dialog scale and scrim fade. The node stays until the close animation ends.

- **Push no longer reports success when the server rejects a ref.** libgit2 can return Ok while refusing a tag or branch (already exists, non-fast-forward). Push / push tag / delete remote ref now collect per-ref status and surface a git-style `! [rejected] …` error instead of toasting "Pushed … to …" (#155).

- **Diff drag selection past the scroller edge.** Dragging below (or above) a diff while it
  autoscrolled used to collapse the stable selection onto a random row once the pointer left the
  scroller — copy returned one line and the highlight jumped on scroll. The focus now clamps to the
  first or last visible row of the anchor's layer for the duration of the drag. Split blank pair
  sides (the empty column opposite a deletion/addition) are no longer `user-select: text`, so the
  caret cannot land in the void and reverse a drag.

- **Fetching every remote no longer stops at the first failure.** A dead remote used to abort
  "Fetch from all remotes" and auto-fetch, so remotes after it were never tried. Each remote is
  attempted; "Fetched … ago" still advances from any success; failed names show as a faint Fetch
  incomplete hint in the status bar. Auto-fetch now covers every remote, not only the first.

- **Commit Details header no longer stacks time under the hash.** `RelativeTime` keeps `shrink-0` on the Hint trigger; the summary yields with `min-w-0`, and the tag row matches the message inset.

- **"Show in file manager" on Windows opens the file's folder again.** Explorer gets backslashes and `/select,"…"` via `raw_arg`, so the path is not swallowed with the switch (#144).

- **A Diff text selection stays on the lines you selected while you scroll.** Virtual rows remount; selection is tracked by row and column and restored after scroll. ⌘C still copies the full selection when rows are off screen (#144).

### Changed

- **State management seams.** Subject follow, Graph scope, File dock, workspace transit, Repo session, and focus request each own one fact behind a small interface; Panel host dual adapters documented in `CONTEXT.md`.

- **Button roles.** Forms use primary / secondary / tertiary / destructive (`default`/`primary`, `secondary`, `ghost`/`tertiary`, `danger`/`destructive`). `outline` and `link` are gone; choice cards use `ChoiceCard` / `secondary` + `choiceCardClass`. DialogFooter Cancel stays tertiary. Field label stacks use `--field-gap` (`gap-field`).

- **Dialog spacing tokens.** Full set in `tokens.css`: `--dialog-inset` / `--dialog-gap` / `--dialog-radius` / `--dialog-close-pad` / `--dialog-blur` / `--dialog-scrim-a` / `--dialog-z` / `--dialog-w-sm…3xl`. Tailwind: `p-dialog-inset`, `gap-dialog-gap`, `max-w-dialog*`, `bg-dialog-scrim`, `backdrop-blur-dialog`, `rounded-dialog`, `z-dialog`. Form chrome is default; Settings uses `chrome="custom"`.

- **Promise dialog hosts share `createPromptStore`.** Confirm, profile, stale locals, delete branches, and branch-switch ask/settle go through one module (supersede + optional focus restore).

- **Dialog footer buttons.** Cancel / alternate actions use `ghost`; the confirm action uses `default` (or `danger`). No `outline` / `secondary` Cancel.

- **Dialogs share one shell.** Header (title + close on one row), Body, Footer. Outer padding is `--dialog-inset` (= `--panel-pad`, 8px); stack gap is `--dialog-gap` (6px). Settings keeps its own chrome.

- **Checkbox is 14×14.** Shared `Checkbox` uses `size-3.5` everywhere — no per-call overrides.

- **Dense pane spacing tokens.** Commit box chrome uses `--panel-pad` / `--panel-gap` (`p-panel`, `gap-panel-gap`) instead of one-off padding. Form control sizes stay on the shared control density.

- **Diff tools split view toggles from file actions.** A rule sits after Wrap, before Whole file / History / Blame, so the three that need the current path are a separate group.

- **MultiDiff uses two columns.** A side-lane commit hides the Inspector empty pane in Preview History and Standard, so the File dock takes the rest (Graph | stacked diffs). The Graph row is the commit (#121).

- **Fetch tags lives under Fetch.** The toolbar item moved from the Push split-button menu into Fetch options, next to Fetch from… and Fetch and clear local branches….

- **Toolbar loading sits on the action icon.** Push, Pull, and Pop stash swap their glyph for a spinner while that op is busy; Fetch still spins its refresh icon (including Fetch tags / Fetch from…). The right-gutter `{busy}…` spinner is gone; the status bar shows the same label for every busy op, including Sync and Checkout (#140).

- **Clean Working Copy actions fit on one row.** Footer buttons read Amend… and Empty commit…; hover and the accessible name keep the full phrasing.

- **Product rename to Bayon.** App name, menus, bundle id (`dev.bayon`), packages (`@bayon/*`), CLI shim (`bayon`), boot globals (`__BAYON_*`), and a new cruciform four-face logo. Keyring service is now `Bayon` (re-save forge tokens / AI keys). Slogan: _Git, without the rest._ GitHub remote is [`noyobo/bayon`](https://github.com/noyobo/bayon) (was `noyobo/angkorgit`); Help / Command Palette / updater endpoints follow.

- **Default theme follows the system.** First launch uses the Angkor Era pair (`angkor-dawn` / `angkor-dusk`) matched to `prefers-color-scheme`, including the pre-JS boot canvas. Locked dark is no longer the fresh-install default.

### Fixed

- **MultiDiff `[` / `]` lands on the file.** Jump offset sums each file's layout height plus the stack gap. A bottom spacer lets the last file reach the top so the previous sticky title leaves; scroll spy ignores the programmatic jump and pins the last file at max scroll (#121).

- **Push with tags names each tag.** libgit2 rejects the Git CLI glob `refs/tags/*`; the engine now pushes concrete `refs/tags/{name}` refspecs. Audit logs write the invoke `message` instead of `[object Object]` (#141).

### Added

- **Follow system applies the OS side immediately.** Settings (or ⌘K → Follow system appearance) paints the current pair's light or dark canvas now, instead of waiting for the next appearance change.

- **Switch light / dark from ⌘K.** Command palette → Switch to light theme / Switch to dark theme flips the other side of the current pair (Angkor Dawn ↔ Dusk, GitHub Light ↔ Dark, …). Themes with no pair stay on Color theme.

- **Settings search, WebStorm-style.** The sidebar search field filters sections and cards as you type, highlights matches, and jumps to the first hit. Enter scrolls that card into view and flashes it (`animate-locate`). Shortcut rows filter the same way (#138).

- **Demo recents include an openable clean repository.** Switcher `notes` is a clean working tree, in sync (0↑0↓). `api-gateway` is only a missing-folder recents row — no commits, branches, or status (#114).

- **Open the repository in a detected terminal.** The title bar’s right edge now has a second split button, left of Open in editor: the Settings default’s mark opens the current tab’s root in that app (Terminal.app, iTerm2, Warp, Ghostty, Windows Terminal, and a short list of others). The chevron only changes the default. ⌘K has one matching command. Repository → Open in Terminal launches the same app; View → Toggle Terminal still owns the in-app panel. Settings → Integrations lists only installed terminals plus None (#137).

- **Settings → Authentication → Forge hosts.** Map a host to GitHub, GitLab, Bitbucket Cloud, or Bitbucket Server when you use SSH and have no account. Connected accounts already declare the forge, so those hosts are omitted from the list. The add form labels Host and Forge; unrecognized hosts is a labeled row (GitLab by default). The mapping keys on the bare hostname — scheme, user, port, and path are stripped — so one entry covers the `ssh://` and `https://` forms of the same instance. Changing it re-reads the current repository's remote, so the status bar action, file links, and issue links follow immediately (#134).

- **Daily audit logs redact secrets and can be turned off.** Passwords, tokens, API keys, and file contents become `[REDACTED]`; a repository is stored as its folder name, not a home path. Logging is on by default so a failure can be diagnosed from the file; Settings → Git → Audit log turns it off. README notes the same. Help → Open Today's Log still opens the file (#136).

- **Preview layout is now Changes / History.** StatusBar second icon (`PanelLeft`): GitHub Desktop–style sidebar tabs. **Changes** is Working copy | File view (WIP lives here, not on the Graph). **History** reuses the three-column Graph | Inspector | File view, without a WIP row. Entering the layout always lands on Changes. The old Preview shape (Inspector stacked over Graph) is gone — the workspace has two layouts (#132).

- **Settings can hide the Working Copy commit box.** Appearance → Commit box (on by default). Turn it off for more file-list space; Amend, empty commit, and merge still open the box when those modes need it. ⌘K → Commit box… opens the same form in a dialog; the WIP message button and ⌘G do the same when the inline box is hidden (#131).

### Changed

- **The unit suite is green, and the assertions that kept it quiet are gone.** 34 checks were failing, and none of them were noisy about it — a suite nobody can run is a suite nobody reads. Re-truing them turned up four real defects (above) and one build asymmetry: `/design-system/select` resolved only through an rspack alias, so every other resolver — `bun test`, `tsc` — saw a path that did not exist. It is a top-level `src/select.ts` now, the shape `/focus` already used, and the alias is deleted. The rest were assertions that had stopped describing the code: markers moved into extracted modules, `indexOf` scopes anchored on an interface field hundreds of lines above the implementation they meant, a regex escaped twice so it never matched anything, bans on `<FileX` and `animate-locate` tripping over the doc comment that explained why they were banned, and `label={file.path}` also matching `aria-label={file.path}`. Two were the environment rather than the code: happy-dom ignores `history.replaceState` for `location.search`, and a once-only paint latch is module state every test file in the run shares (#135).
- **Structural tests fail when the thing they assert on moves.** The tests that read source text compared raw `indexOf` results, which hides a missing _first_ needle: -1 sorts before any real position, so an assertion whose target had been renamed kept passing. #132's component extraction left one behind exactly that way and it stayed green until #135 moved the file again. `expectOrder` now requires every needle to be present, and `sliceBetween` requires the end marker to follow the start rather than letting `slice(n, -1)` widen the scoped region to the rest of the file. Converting the two biggest callers turned up one more dead assertion on the spot — blame's file icon had moved inside `FileLabel`. A separate test holds `packages/design-system` to props only, since a primitive that reads a store knows which screen it is on, which is the coupling ADR-0025 traced #135 back to (#135).
- **The Inspector shows a named subject instead of guessing from an empty selection.** `inspectorOid: string | null` became `inspectorSubject`, one of working copy, a commit, a stash, or nothing. `null` had carried two meanings — "nothing is selected" and "the subject is the working copy" — which were the same fact only while WIP lived on the Graph; once Preview moved it onto Changes, every reader had to re-derive the layout rule and two of them got it wrong. One predicate now answers what an empty selection means (eight cases, all under test), and the layout mounts `WorkingCopyPane` by name in Preview Changes, so no subject can put a commit in that column. `Inspector` is a router over `WorkingCopyPane` / `CommitPane`; `selectedOid` keeps its one job, which Graph row is highlighted. A commit whose details are still loading shows a spinner where it used to fall through to the working copy (#135).
- **Resizing the window only resizes the File view dock.** Commit graph, the Preview sidebar, and the Inspector keep their pixel width when the window grows or shrinks (`preserve-pixel-size`); the dock absorbs the difference. Column widths are now something you set with a separator, not something the window edge rewrites. Every column except the dock has a 300px floor (the graph's was 350px, the Preview sidebar's 320px) and the Inspector's cap is pixels instead of a percentage — a percentage cap re-compressed the pinned width at narrow windows. The dock has no floor: the window has `minWidth`, the columns have theirs, the dock takes the remainder (#133).
- **The Changes tab is labelled WORKING COPY.** Same tab, same `changes` surface — the title now matches the pane it opens (#132).
- **File-row checkboxes are 14px, like the header and folder ones.** The row checkbox was the only one left at the default 16px, so it sat a pixel taller than the select-all above it.
- **Working Copy's sticky header drops its right padding.** The tools on that row are icon buttons; their own padding is the edge gap, so `px-2` read as a double inset. Commit Files keeps its padding — its right side is the change summary text.
- **File-row status marks sit on the right edge, unplated.** A / M / D / R / ! moved from in front of the path to the end of the row (after the +/− counts), and lost the pill plate — the bare letter in its status color, the shape GitHub Desktop, GitLab, and Cursor all use. Modified now reads gold instead of blue; added stays green, deleted / conflicted red, renamed blue. Path tips show the same mark.
- **Changes / History and Terminal tabs use the title-bar tab shape.** Both headers are now a canvas strip where the selected tab is the island itself, flaring into the pane below through the shared `TabShoulder` corner (the same 10px notch repo tabs use). A tab flush against the island edge drops its outer shoulder and keeps the island's own corner, so Changes rounds only on the right and History only on the left. The sliding underline is gone — the tab shape is the selection. Changes / History keeps the 40px header row (28px controls + the 6px inset); the Terminal row is 36px on 24px `icon-xs` buttons. The gutter behind the tabs is `bg-tab-gutter`, a canvas wash over the island at `--tab-gutter-a`; full canvas matched the window background and read as a hole punched through the island. Repo tabs moved into that same gutter: the title-bar strip is now the top of the Toolbar plate (shared `mx-island`, rounded top corners, square top corners on the Toolbar), so tabs and toolbar read as one island instead of tabs floating on the window canvas. The traffic-light inset is part of the gutter, so the first tab keeps both shoulders. The boot skeleton paints the same band (#132).
- **Cold start reveals only after the tip shell is in the DOM.** The native window stays hidden while `#boot-shell` paints (layout stamp or standard defaults); tip HEAD row + toolbar labels sit above a transparent `#root`. Canvas/island hexes come from `window-chrome.json` or design-system dusk/dawn swatch defaults in Rust; if island is missing or equals canvas it is forced to a contrasting default so plates are visible (skeleton 直出). `reveal_main_window` / `bring_main_to_front` then raises the window (retries if Tauri internals are late). No brand SplashScreen; no native island drawing — one solid window background plus HTML plates. Inspector / Diff / Terminal stay empty; no invented WIP (#130).
- **Graph walks the current branch instead of every ref.** Like Cursor's SCM graph, the default scope is the checked-out branch, its upstream, and the branch it forked from — a branch that is behind no longer lists unrelated branches' commits above its own tip. ⌘K → Show on graph now picks Current branch, All branches, or one ref, remembered per repository; the Graph header only shows a chip when the scope is not the default. Revealing a commit outside the scope (another branch, a stash) widens to All branches instead of failing, and reveal / Find row indices now walk the same refs as the list — with a filter active they used to come from the full walk (#113).
- **The checked-out branch owns the leftmost lane.** Lane 0 and the first lane color are held for HEAD, so a branch that is behind keeps its line on the left (and the WIP rail above it) while the refs ahead of it stack to the right. Branch tips carry end-of-row chips in their lane color (remote filled, local outlined, current branch marked) — tips on the same first-parent line share a color by design. Click opens the range diff vs HEAD; checkout stays on the right-click menu. Tag chips follow the accent primary. Selecting a **side-lane** commit also opens MultiDiff in the File dock (stacked diffs). The toolbar is tools only, same as Diff; the current file is the highlighted section in the stack. `[` / `]` step files and flash the header. Collapse is one toggle. The Inspector shows an empty hint while MultiDiff is open — the Graph selection is the commit. Commits on the current branch keep the existing Inspector → single-file Diff flow (#113).
- **Graph header keeps Search commits readable.** Scope, scroll to HEAD, and Refresh live in one icon-and-chevron menu (icon plus label). Search uses the leftover width, capped at 18rem. A picked ref still shows as a chip that does not collapse (#113).
- **Command palette covers the rest of Cursor's history-bar git actions.** Fetch from all remotes is always listed and walks every remote once, including a repo with a single remote. Sync pulls then pushes when the branch has an upstream, and stops if the pull conflicts. Publish branch is the push when it has none. Force push matches the toolbar (#113).
- **Working Copy discard matches GitHub Desktop.** Context menu is Discard only (no row button, no Delete file); confirm copy points at Trash / Recycle Bin; the engine moves worktree bytes to the OS trash before restoring HEAD/index (permanent delete only if trash fails).

### Fixed

- **Renaming a remote onto one that stays names the remote in the way.** Both the rename collision and a plain duplicate ended at "Remote names must be unique", because the generic check ran first and the specific one below it was unreachable. Saving an untouched remotes dialog on a repository with no remotes also refused with "Each remote needs a name and a URL" — the dialog seeds one `origin` row with an empty URL, so the complaint was about a field the user had never touched. That row is now a no-op until a URL is typed; a half-filled row on a repository that _has_ remotes still fails as before (#135).
- **A commit on the lane held for HEAD no longer claims an edge above it.** Lane 0 is reserved for the checked-out branch, and nothing is drawn in it above that commit's row — but the node was still marked as having an incoming edge, so the painter ran a line up into empty space. The real edges beside it were already carried as `closing`. Only an edge in the node's own lane counts now, and a merge edge pointing into the held lane still un-reserves it as before (#135).
- **A demo commit lists each file once.** `demoCommitFiles` concatenated the fixture's diffs with a generated filler list, and the two overlapped on paths like `src/features/graph/store.ts` — one entry `modified`, one `new`. Blame read the first match, so a file the commit added was attributed to five older commits instead of the one that introduced it. The filler now yields to a real diff on the same path (#135).
- **A dirty current worktree keeps its dot during boot.** `ManageWorktreesPanel` asked `status.files.length > 0` for the checked-out worktree — the same hand-rolled formula `selectHome` had — so until the first `ipc.status` lands, the row read clean while the boot stamp already knew it was not. It calls `showsWip` now, the one place that also counts `provisionalDirty` (#135).
- **Preview Changes keeps the working copy on a clean repository.** `hydrateTipFrame` selected HEAD whenever the boot stamp said the repository was clean, without asking which layout was about to paint — so opening into Preview Changes, whose Inspector column _is_ the working copy, put Commit details there instead. `useGraph.reload` already had that guard; the boot path was a second place selection gets written and never received it, an omission ADR-0019 had blessed in writing. `seedGraphTip` now derives its subject through the same predicate every other caller uses (#135).
- **Home lands on the WIP row during boot.** `selectHome` tested `status.files.length > 0` where every other reader of the same fact calls `showsWip()`, which also counts `provisionalDirty`. Before the first `ipc.status` returns, provisional dirt is the only signal there is, so Home walked to a commit instead of the working copy. All three readers now share one `graphHasWipRow` (#135).
- **A commit with no body no longer paints a blank Inspector.** Commit details splits files over message in one saved layout shared by every commit, and the message pane was collapsed with a `defaultSize` of `32px` — which only applies when nothing is saved — plus a `!max-h-8` class that react-resizable-panels v4 hands to an inner element where it cannot outweigh the outer inline flex sizing. So after reading a commit with a long body at, say, 40%, a body-less commit restored that 40% and showed an avatar strip above a blank area with the file list squeezed out. The pane now carries a `maxSize` cap instead (#135).
- **Self-hosted GitLab keeps the Create merge request action.** Forge detection matched GitLab by looking for `gitlab` in the hostname, so an instance on a custom domain (`registry.code.example.com`) fell through to an unknown forge: no pull request URL, no status bar button, no in-app create dialog, and file / issue links built with GitHub paths that 404 on GitLab. Anything that is not GitHub or Bitbucket is now GitLab, and the remaining hardcoded "pull request" wording in the status bar hint, ⌘K Preview, and Go to Panel follows the forge — GitLab repositories say merge request (#134).
- **The window minimum size works on macOS.** `tauri.macos.conf.json` declared an `app.windows` array, and Tauri merges platform config with JSON Merge Patch (RFC 7396), which replaces arrays wholesale instead of deep-merging per element. So the macOS build kept only that file's six keys and silently dropped `minWidth` / `minHeight` (the window could be dragged arbitrarily narrow), `width` / `height` / `center`, `title`, and `dragDropEnabled: false` — the last of which let wry's native drag-and-drop swallow repository tab reordering. The three macOS-only keys moved into `tauri.conf.json` and the platform file is gone; Windows and Linux never had one, so nothing changes there (#133).
- **A type-changed file now carries a status mark.** `typechange` (file ↔ symlink, what `git status` prints as `T`) was missing from the mark table, so those rows showed a path with no status at all. It reads `T` in renamed blue.
- **Cold start opens on Working Copy, not the tip commit.** Tip Frame still paints the HEAD graph row (`dirty` stays unknown on the stamp; no invented files), but selection starts on Working Copy. The first real status keeps WIP when dirty and re-homes to HEAD when clean — so the Inspector does not flash Commit details then jump (#92).
- **Diff Expand hover keeps the row hairlines.** The wash insets 1px so it no longer covers the top and bottom seams.
- **Large diffs keep painting past the first screen.** The React Compiler cached `getVirtualItems()` on the stable virtualizer, so scrolling a long file (the yarn delete) left only the first window — about forty rows — and blank space below. Inline and split painters opt out.
- **Diff Expand no longer flashes when switching files.** A Diff document owns load and file text; the previous FileDiff stays until the next arrives, and late Expand text measures in place instead of remounting the virtual list (#122).
- **Diff Minimap and N/P jump share FlatDiff row heights.** Expand and EOF count toward scroll fractions, matching the virtual list (#123).
- **Virtual Diff owns remount and the first-row hairline.** DiffViewer passes the FileDiff only; wrap and virtual share `isChromeFlushTop` (#124).
- **Graph selection writes only through Subject follow.** Reorder and range select use `setSelection` so highlight, MultiDiff sync, and inspector trail stay one path (#125).
- **Tip Frame trusts `__BAYON_BOOT__` as tip identity.** Hydrate opens the stamp path without re-checking zustand tabs; post-boot open prefers the provisional tip (#126).
- **Arrow hold opens the file when the cursor hits the first or last row.** Further repeats do not move the list, so the File view no longer waits for keyup.
- **Graph tip paint peels Find, Hover, and ops off the boot path.** Tip Frame still mounts CommitGraph, but Find and hover cards warm after idle (or first use); confirm / push-pull / reorder ghost load on interaction (#127).
- **Startup open finishes the tip without waiting on recents.** The provisional tip path starts `open` immediately; CLI discovery runs in parallel and only switches when it names another path (#127).
- **Menu and Toolbar ops leave the Tip Frame chunk.** Native menu handlers and Push/Pull/Fetch load on first use, same pattern as the updater (#127).
- **First file after tip shares one decision.** Working Copy and Commit details wait until the tip is settled, then open the first listed file when the dock is empty (#127).
- **Boot stamp carries the tabs Rust used.** Hydrate seeds zustand from that list so stamp and JS fallback agree for the launch; on-disk merge of `boot-tabs.json` stays deferred (#127).
- **Commit hover card links `#N` like other message surfaces.** Summary and body go through shared `IssueText` (plain click → Browser view, ⌘/Ctrl-click → system browser), matching Graph / Inspector / File history (#67).
- **Cold launch creates the window at the last size (直出).** Reads `.window-state.json` before first show, builds the main window at those bounds (`create: false`), and restores maximized via a non-animated macOS frame snap — no post-show resize. Restorable workspace still mounts at `/repo` without Welcome (#116).
- **Cold launch comes to the front instead of waiting behind the launcher.** The sized window is shown inside `setup`, while macOS still grants the launch its activation; the post-paint reveal then activates the app and orders the window front from the main thread (AppKit activation is ignored off it), so AngKorGit no longer needs a Dock click (#116).
- **Startup chrome follows the last theme.** The theme canvas hex is persisted next to the window state, so Rust paints the window _and_ webview in that color at create time — light themes no longer flash a dark (or white) rectangle before React mounts (#116).
- **Follow system paints the current appearance on the first frame.** Day opens on the pair's light canvas and night on its dark one, including a light theme left hours earlier. Follow system off stays on the theme the user picked, day or night. The window and the document share that color before show, so it does not flip after launch. Bundle CSS no longer paints `body` with the hardcoded theme class over that canvas.
- **The window opens on the workspace layout, not on an empty rectangle.** `index.html` carries a boot shell — title bar tabs, toolbar chips, three panes with headers and row rhythm, status bar — painted from the persisted theme canvas, island, and foreground tokens by an inline script. On screen before the bundle downloads, handed over only once the real panes commit, so the transition is a fill-in rather than a jump (#116).
- **Startup loads by priority instead of all at once.** Opening a repository now settles on HEAD, working copy status, and conflicts; branches, tags, stashes, remotes, submodules, worktrees, and the unpushed markers land afterwards without holding the first paint. The head tier also reuses the info `repo_open` just produced instead of asking for it a second time. Startup mounts the workspace against the in-flight open rather than awaiting the whole refresh, asks for the recents and the CLI request in one round trip, and the session's first command no longer waits on a dynamic `@tauri-apps/api/core` chunk (#116).
- **Nothing runs before the first frame that the first frame does not need.** Editor detection (a filesystem scan, ~200ms of IPC) and the recents existence check (~600ms of stat-ing, and only the open list shows it) now wait for idle or for the list to open. The nineteen closed dialogs, prompts, and palettes that used to mount with the workspace load in two chunks after the panes are on screen, taking their parse and mount cost off the critical path. The first auto-fetch — network plus a repository lock — queues behind the panes as well (#116).
- **The first frame is the real HEAD row, not a skeleton.** Rust reads the most recent repository before the window is shown and injects that HEAD commit as `__BAYON_BOOT__`. The Graph paints that one row with the real components. Working Copy files, and the WIP row, still wait for `status` — this libgit2 binding cannot stop a status walk early, so the boot stamp does not guess dirty. A missing stamp, or a stamp that is not the tab the workspace would reopen, paints nothing until the normal open. The hand-maintained boot shell is gone; production CSS is a real stylesheet loaded beside the bundle (#116).
- **The boot script no longer parses Diff, Editor, Blame, or framer-motion.** The vendor chunk is initial modules only, so xterm and the file panes stay in their own files until a file is opened. Motion still honors Reduce motion, but only inside those panes (#116).
- **Welcome and the branch menu stay out of the boot script.** Opening a repository no longer parses Settings. The branch chip loads its menu on open, and warms it after the panes are up (#116).
- **The boot script no longer parses the router, the focus library, or the file-icon map.** Two pages are a store, not react-router. Arrow keys in the toolbar, status bar, and tabs do not load Tabster. Tabster mounts with the editor, terminal, and panel jumper. File icons load when a file list mounts (#116).
- **Tip Frame stamps the workspace tab, not merely the latest recent.** The tab list is written beside the theme chrome; empty tabs open Welcome with no tip. Select, Working Copy, and Commit details stay out of the boot script until the Inspector needs them (#116).
- **Startup no longer covers the workspace with the drawing logo.** That veil was for a slow open. A repository already on screen, including the tip frame, stays visible while HEAD and status land (#116).
- **Prod minify drops `console.log` / `info` / `debug`.** Core and the design system declare `sideEffects` so unused re-exports can leave the boot script; `react-router-dom` is gone from the desktop package now that navigation is a store (#116).
- **Startup keeps the tip selection and opens the first file.** Mounting the workspace no longer clears the Graph selection Tip Frame just set, Working Copy auto-opens its first path when dirty, and Diff no longer paints a spinner over an already-chosen file (#116).
- **Tauri event unlistens are idempotent.** Calling the same stop fn twice no longer throws `listeners[eventId].handlerId`; BrowserView and the repo watcher no longer double-unregister on dispose / `opening` flips (#116).
- **Large diffs paint immediately.** The Show Diff / Show Blame blank slate is gone. A long line is still capped and windowed to the viewport, and only virtual rows mount — that is what the WebKit timings said was cheap (#116).
- **Hunk rows share one height.** Header, code line, expand, and EOF used to mix 28px and 20px (and the wrapped painter sized the header from padding), so switching files shifted the scroll. They now take the same 20px stride from one row box; a stacked Expand Up + Down is the only double row.
- **Diff reserves its height before lines paint.** Leaving "Select a file to preview" no longer collapses the dock and then grows the diff. The scroll height is the row stride up front, and the first paint uses the dock size instead of a 1px viewport.

### Added

- **Toolbar shortcuts flash their control.** Fetch, Pull, Push, Undo, Redo, Refresh, and Terminal briefly light the matching toolbar button (~180ms) when their shortcut runs — menu flash uses the ghost **press** plate (`bg-control-active`), not hover. Hover stays lighter (`bg-control-hover`). Tune `--control-hover-a` / `--control-active-a` in `tokens.css`. Dialogs and the command palette stay quiet. Reduce motion skips the animation (#129).
- **Working Copy can ignore a file, a folder, or an extension.** Right-click a change and choose Ignore File, a parent folder, or every file with that extension. The rule is appended to the root `.gitignore` (metacharacters escaped, duplicate lines skipped). Untracked matches leave the list; tracked files stay (#120).
- **Create pull request into upstream from a fork.** When the repo has more than one same-host remote pointing at different repositories, the Create PR dialog gains an Into repository control (defaults to `upstream`). Target branches and reviewers follow that remote; the request is filed there with the fork as source on GitHub, GitLab, and Bitbucket Cloud. ⌘K still opens the same Create dialog — no extra palette row (#119).
- **Fast-forward current to this on Graph branch chips.** Right-click a local or remote branch tip and choose Fast-forward when the checked-out branch is strictly behind that ref — the tip moves forward with no merge commit. Merge into current still records a merge. Enabled only when the engine reports a pure fast-forward is possible (#118).
- **Right-click menu in the terminal.** Copy and Paste on the active tab; Copy stays disabled until text is selected. Select all, Copy all (full scrollback), and Clear terminal sit as header buttons (Clear also ⌘K / Ctrl+K when focused, and does not open the command palette). No extra command-palette row (#128).
- **Startup is measured, not guessed.** Rust logs `startup.window shown_ms` (process launch → window on screen) and the webview logs `startup.paint entry frame bundle_ms head_ms paint_ms` (navigation start → bundle evaluated → repository HEAD in hand → real chrome committed) when the first panes commit. `frame` is `tip` when that paint used the host's HEAD row, otherwise `empty`. `head_ms` splits the webview half in two: git cost before it, React mount cost after it (#116).
- **Browser demo fixtures cover shipped chrome end-to-end.** Working Copy seeds merge conflicts (Continue/Abort), full status kinds (conflicted / typechange / submodule / image / binary), mutating stage/unstage/discard, multi-file commit diffs, multi-stash, mutable tags/branches/worktrees, `commitInfo(oid)`, and Merge `feature/lanes` → conflicts. `temple-ui` stays clean of conflicts; Abort restores commit flow (#114).
- **Terminal shows a starting veil while the shell warms up.** Tab chrome stays interactive; the session host gets a spinner, “Starting shell…”, and an indeterminate bar until the first PTY bytes (~0.8s of zsh init on slow profiles), then the veil clears (#112).
- **Issue links open in an embedded Browser view.** Clicking `#N` in a commit loads the full Forge page inside the existing File view dock; ⌘/Ctrl-click still uses the system browser (#102).
- **Uncommitted changes choose how to follow branch and PR checkout.** Stash before switching keeps work recoverable; Bring carries it directly when safe and restores overlap fallbacks by stash OID. Detached and unborn repositories only offer Bring, and branches held by worktrees open there instead (#95).
- **Previous workspace restoration.** Startup reopens the most recently active repository from the persisted workspace; an empty workspace or failed restore still opens Welcome, and CLI open/clone requests keep priority (#94).
- **Repository switcher dropdown.** The toolbar repository chip now opens a compact searchable list like the adjacent branch switcher. Choosing a repository replaces the current repository tab instead of opening another one (#93).
- **Empty commits from a clean Working Copy.** Next to Amend last commit, Create empty commit opens the normal message editor and creates a new commit without rewriting published history — useful for Conventional Commit release and changelog triggers.
- **Branch ops from ⌘K (and the native Branch menu).** Rename, discard all, update from main/master, compare to a branch (range diff), squash-merge, rebase, compare on the remote, and preview pull request — the GitHub Desktop Branch menu, without a sidebar. Native Merge / Rebase / Discard all no longer toast a stub.
- **Overlong filenames keep their extension.** When even the basename is too wide, `FilePathLabel` drops the directory and ellipsizes the stem (`VeryLongComp...tsx`) via shared `truncateFilename` (#87).
- **Graph Reorder mode.** Toolbar Hand toggles a session-only mode (the only difference from Desktop). Dragging shows a compact floating card — stacked with a count badge when ⌘/Ctrl multi-selecting. Drop on a commit opens a squash message dialog (Desktop prefill: onto summary + combined bodies); drop on the row edge reorders and runs immediately. Esc cancels the drag, then exits the mode (#85).
- **Disabled controls explain the next step on hover.** `Hint` wraps a hittable span so `disabled` buttons still tip. Commit mirrors its guards (`Stage files to commit`, then message, then amend); Blame / wrap / undo / AI / Create PR / zoom and similar chrome follow the same pattern (#83).
- **Sticky list group headers.** Shared `StickyListHeader` keeps pane titles (Files, Changes, Staged, Conflicts) and nested group titles stuck while scrolling; Working Copy matches Commit Files. Scroll padding keeps ↑/↓ selection clear of the sticky chrome. Palette group headings (⌘K / ⌘O) are full-bleed with border-y, sticky, and drop the top border when flush under the search field. Sticky plates use the same frosted glass as the Graph WIP row (`bg-surface/95 backdrop-blur-sm`) (#82).
- **Manage tags panel.** ⌘K / Go to Panel / Sidebar Tags → Manage tags. Filter, ↑ for unpushed, Enter for actions (go to commit, push, checkout detached, delete). Completes Tags next to Switch Branch (#3).
- **Fetch fast-forwards non-HEAD tracking branches.** After fetch, local branches that are strictly behind their upstream advance without checkout (Desktop `git fetch .` FF). HEAD and other-worktree branches are skipped (#3).
- **Sidebar marks Unpushed tags.** Local tags missing on the remote (one ls-remote) show ↑ like Unpushed commits; Push → Push with tags shows the count. Completes the Unpushed story next to Graph commit marks (#3).
- **Graph marks Unpushed commits.** Same set as GitHub Desktop `localCommitSHAs`: `upstream..HEAD`, or `HEAD --not --remotes` when the branch has no upstream but remotes exist. ↑ + hover on the Graph (#78).
- **Diff path bar shows file size.** After the path (before −/+), with `old → new` when both sides differ. Grew uses primary (warning), shrank success, deleted danger. Binary and image diffs show size too (#75).
- **Font face rule (ADR 0010).** Paths, OIDs, and refs use JetBrains Mono via shared primitives; commit prose stays Inter+ss02. Relative time drops the JetBrains lock and keeps `tabular-nums` (#76).

### Changed

- **Unmerged local branch deletes ask before force.** Soft-delete first; not-fully-merged branches get one Force delete confirm (name + last tip change) instead of a hard error toast.
- **Graph shows a Cursor-like compact multi-lane topology.** The existing lane layout drives a tight gutter with solid/hollow dots. Message text wraps after each row's node (staggered inset), not after the full max-lane column. Selected / hover is a full-bleed row wash (not an inset plate). Author defaults to a Gravatar on the left of the message; Settings → Appearance can switch back to muted name after the message. Hovering a commit opens a detail card (author, time, summary/body, file +/− stats, copy hash / open on remote). Filter still scopes to one branch. Demo tip history seeds side-lane commits, ahead/behind pairs, unpublished branches, and all-local unpushed marks (#113).
- **Terminal spawn writes phase timings to the audit log.** Rust logs `term.create` (`openpty_ms` / `spawn_ms` / …) and `term.first_bytes`; the UI logs `term.ui.spawn` and `term.ui.first_data` so a slow `+` can be pinned to openpty, spawn, shell init, or IPC (#111).
- **New terminal tabs skip the login-shell tax.** Each `+` now spawns an interactive non-login shell (same default as VS Code / Cursor) instead of `$SHELL -l`, so heavy profile scripts are not re-run on every tab (#110).
- **Terminal chunk warms before the first open.** After a repository workspace is idle the xterm panel module is prefetched (and again on Terminal toolbar hover), so the first Ctrl+` mostly waits on the shell, not the download (#109).
- **Terminal text stays readable across themes.** xterm uses a 4.5:1 minimum contrast floor (Cursor / VS Code default), new shells get `COLORFGBG` for the current dark/light panel, and every live tab re-paints when the app theme or accent changes (#108).
- **Diff Minimap highlights the active N/P change.** Pressing N or P pulses then keeps that overview tick brighter so the current change is obvious on long files; stripes stay read-only (WebStorm Diff research Phase 1, #107).
- **Diff Minimap floats like a macOS overlay scrubber.** While mounted it always hides the native scrollbar so macOS / Windows / Linux match; the soft borderless thumb appears whenever the pane overflows, with optional diff-token change ticks (#106).
- **Compact text actions use a hover plate.** Stage / Unstage hunk, and file-row Delete / Resolve, share `compactActionClass` / `compactDangerActionClass` — never ink-only hover.
- **Repository tabs connect to the toolbar.** The selected title-bar tab now uses the toolbar surface and reaches its top edge, giving repository chrome the joined browser-tab treatment while other tab strips keep their primary plate (#103).
- **Commit Details separates message context from Files.** A subtle internal divider and raised surface frame a compact avatar / commit subject / author / time / hash header without creating a nested island. The body uses a calm reading plate; smaller tag badges wrap below a hairline, visually separating npm package names from versions, with long lists capped at two rows until expanded (#96).
- **Clean repositories open on the latest commit.** Like GitHub Desktop history, the graph selects its first commit when no working-copy row exists; dirty repositories still open on Working Copy (#92).
- **Pane headers share content-sized chrome.** Graph, Inspector, Diff, Editor, History, Blame, Range Diff, and Terminal now use the same `PaneHeader` inset and `border-border-subtle` divider while their controls determine height; Terminal no longer maintains separate header chrome.
- **Working Copy follows GitHub Desktop's selection model.** Changed, staged, and conflicted files share one list without separate Changes / Staged groups. A checked file is included in the commit, an unchecked file is excluded, and a partially staged file is indeterminate. Optional folder-tree checkboxes apply recursively and reflect their descendants with checked / unchecked / indeterminate linkage. A clean tree uses the shared pane-empty layout instead of a lone text line.
- **Layout uses one status-bar toggle.** The icon reflects the current Standard or Preview layout, and clicking it switches modes while preserving each layout's saved proportions. The status bar stays on one line and progressively hides low-priority details on narrow windows; standalone icon buttons keep a square hit area (#90).
- **Semantic workspace keyboard focus.** Native Tab / Shift+Tab moves between controls; arrows stay inside their owning Composite and stop at its boundary. Tabster standardizes Toolbar, Status bar, and TabStrip navigation, while virtual lists keep their logical cursor and Editor/Terminal keep native keys. Go to Panel now jumps explicitly to Graph, Inspector, File view, or Terminal. Geometry scoring, sideways fallback, wrapping, and navigation/interaction mode are removed (ADR 0015, #91).
- **Theme definitions now have one executable contract.** The design-system registry owns IDs, palettes, pairs, derived swatches, semantic shell aliases, and generated CSS. Settings stores preference only; App applies it through the shared DOM adapter (ADR 0014).
- **Standard and Preview layouts.** StatusBar toggles Graph|Inspector|Diff (Standard) vs Inspector-over-Graph | Diff (Preview, 20%/80% and 70%/30% defaults) (ADR 0012).
- **Diff toolbar is tools only.** Close sits on the tools row; Stage / Unstage and staged / modified icon badges (same marks as Graph WIP) sit on the identity row. No hamburger or commit hash.
- **Palettes feel like Alfred.** ⌘K / ⌘B / Go to Panel share a frosted, wider panel: large search with a mark, icon wells on rows, and a primary-tint selected plate instead of a flat raised row. Unrelated commands no longer share one lucide mark (squash vs merge, stash vs manage, docs vs updates, …). ⌘K and Go to Panel number the first 9 **visible** rows (⌘1–9), same as Alfred.
- **Switch branch is a flat checkout list.** No Recent / Local / Remotes headings, and Create branch lives in ⌘K (⌘⇧N) instead of the switcher. ⌘K groups those commands under **Branches manager**. The toolbar chip still opens the same list as a dropdown.

- **Create branch names the start point.** The dialog says `New branch from main` (or a commit), then `main → feature/foo` as you type — not "current HEAD".

- **Standard layout is gone.** The workspace is Graph | Inspector | File dock.
  Diff / Blame / History stay on the right; selecting a commit opens its first
  file there. Settings and the command palette no longer switch layouts.

- **↑/↓ through the Graph no longer loads Inspector / Diff on every step.** The commit highlight moves immediately; Inspector (and Preview’s first file) follow after a short idle, same as Files. Click and → still open now.
- **File context menus use FilePathLabel.** The subject row keeps the type icon and faint `{dirname}/` + bright `{basename}` instead of a left-fade full path.
- **Destructive and create actions name the object (a11y).** Menus / confirms use `Delete tag`, `Delete branch`, `Drop stash`, `Delete file` instead of bare `Delete`; icons follow (`TagMinus`, `GitBranchMinus`, `ArchiveX`, `FileX`, `Eraser`, …) instead of blanket `Trash2` / `Plus`. Documented in Quality Checklist + `angkorgit-frontend` Accessibility (#3).
- **File paths read like GitHub Changes.** Shared `FilePathLabel`: faint `{dirname}/` + bright `{basename}`, middle-ellipsis the directory when narrow. Full path stays in `sr-only` (visual `aria-hidden`); hover uses `Hint`, not native `title`. File lists (including Range Diff and Stash) sort by relative path (#80).
- **Status bar marks unpublished branches.** With no upstream, the divergence chip shows warning-colored `Not published` (disabled) instead of a meaningless `0↑ 0↓`. Branches with an upstream still show ahead/behind and Fetch (#77).
- **Inter ss02 for readable glyphs.** Self-host full `InterVariable.woff2` (fontsource strips OpenType sets) so `I` / `l` / `1` / `O` / `0` stay distinct in commit messages. `.font-sans` re-applies `ss02` because Tailwind Preflight resets features on `pre` / `code` (#73).
- **RelativeTime uses tabular-nums on Inter.** No longer forces JetBrains Mono; alignment stays via `tabular-nums` (ADR 0010, #76).
- **Amend commit stays off until it would change HEAD.** Empty message (keep current) with nothing staged disables the button; hover explains to stage files or edit the message (#74). The label always shows `N files`.
- **Context menus share one compact chrome.** Right-click on commits, refs, files, the sidebar, and Welcome uses the same 11px items and a subject row (mark + name + rule). The graph commit menu shows the short hash and summary, and can copy the full hash.
- **The current terminal tab uses the theme color.** Default active TabStrip items are `bg-primary/15 text-primary`, not a raised surface.
- **The empty Preview dock is no longer a lone sentence.** It keeps “Select a file to preview”, adds a file mark, a line that Diff / Blame / History open there, and ↑↓ for Files.
- **Pane empty states share that blank.** Diff, Blame, History, the graph, and range compare use the same mark + title + line — not a lone faint sentence. Filter “no match” rows stay as they are.
- **A highlighted file is the preview.** Clicking the selected row again does not dismiss Diff / Blame / History. Escape, ←, and Close still dismiss the preview and clear the list highlight, so “Select a file to preview” never sits next to a selected row.
- **File rows keep a locked 28px height.** No chevron rotate, no focus-scroll `preventDefault`. The open file is a down mark, the rest point right.
- **Relative times share one format.** Commit, blame, file history, branch switch, and recent repos use the same buckets as the graph (`5 mins`, `3 hours`, `2 days`), with a Hint for the full timestamp. Sentences keep “ago”: `Fetched 5 mins ago`.
- **Settings lives on the status bar.** The gear is at the far right of the status bar, not the toolbar.
- **Hints wait 400ms, then switch instantly between neighbors.** First hover still waits; moving to an adjacent control within 300ms opens the next tip without delay (`skipDelayDuration`). Leaving with no next tip fades it out. `disableHoverableContent` closes the previous tip so Create tag never still shows Stash. Hints also flip instead of covering Open in editor; long paths wrap in the viewport (#58, #81).
- **SplitButton is a design-system control.** Fetch, Push, and Open in editor share one primary-action + menu.
- **File menus use the editor mark.** Open in {editor} in the file context menu shows the same brand icon as the title bar.
- **File lists share one 28px row.** Working copy, commit files, range diff, and folder-tree headings use the same height, 14px marks, and 6px gaps, with no gap between rows. Hover actions on the right are the words Delete and Resolve, floating over a fade so they do not steal path width. A / M / D / R / ! stay a fixed circle. The open file uses a down chevron, others a right chevron.
- **Blame stays next to the file list.** In Preview it occupies the right dock, not the whole workspace. The Inspector stays, so ↑↓ walks files while Blame follows. New or untracked files keep Blame open and say why. Escape returns to the Diff of the same file.
- **File history stays next to the file list.** Same as Blame: Preview docks it on the right; Standard covers the Graph; the Inspector stays so ↑↓ walks files. Escape returns to the Diff of the same file.
- **Blame author column is resizable.** Drag the seam beside the line numbers; the width is remembered like the other workspace splits.
- **Commit inspector leads with the file list.** Author, hash, parents/refs, and the
  message sit below a drag handle. Pull the handle to give the message more or
  less room; the split is remembered. There is no expand-in-place.
- **AI actions stay hidden until a Test connection succeeds.** Explain, generate
  commit message, review, conflict help, and PR description all use that gate.
  Changing provider, key, URL, model, or CLI agent clears the result. Explanations
  open in the existing dialog, not inline.
- **↑ past the first commit selects WIP** when the working copy has changes.
- **List focus ring marks which pane owns the arrows.** ↑/↓ move only in the focused Commits or Files list. Tab leaves the list; Go to Panel jumps to another region. The inset ring appears on keyboard focus, not on mouse selection.
- **In Preview, clicking a commit opens its first file.** The dock shows Diff / Blame / History for that file. Standard keeps the graph visible; open a file from the inspector when you want the center view.
- **Previous/next change stops at the ends.** P / N and the chevrons jump between changes; Up is disabled until you leave the first, down on the last. N/P briefly flashes the landed change lines only (not the whole hunk); Stage hunk hover still owns the sustained hunk tint; minimap keeps the active tick (#107).
- **Diff file identity sits on its own row.** The path, −/+ line counts, change count, and close button live under the tool row so a long path is no longer squeezed next to the view toggles.
- **Preview layout is a Settings preference.** Switch it in Settings → Appearance
  (or the command palette), not the status bar. In Preview, ⌘L slides the Sidebar
  over the graph for this session instead of switching back to Standard. Escape or
  clicking outside dismisses it; choosing a ref does not.

### Fixed

- **Keyboard shortcuts no longer double-fire with the native menu.** Combos the frontend already owns (Ctrl+`, zoom, switch branch, refresh, view on remote, …) drop their menu accelerators; Zoom menu clicks still work through the frontend handler.
- **Diff expand controls use directional line icons.** Expand Down / Up / All map to `ArrowDownFromLine` / `ArrowUpFromLine` / `ListChevronsUpDown`, and expand rows (including Expand Up on the hunk header) match code-line height (#105).
- **Side-by-side diffs remount when expansion data arrives.** Late-loaded full-file text now adds the virtual Expand row instead of reserving blank content under extended gutter separators; inline and split views keep separate row types and identities, and a ruled `EOF` gutter row closes fully expanded files (#104).
- **Clone follows the remote default branch and can be cancelled.** Leaving Branch empty now honors the remote HEAD; Cancel stops transfer at the next callback, removes partial output, excludes it from recents, and suppresses repository opening (#101).
- **Discard all means every Working Copy change everywhere.** Working Copy, Command Palette, and the native menu now share one confirmed flow that removes staged, unstaged, and untracked changes and reports submodules that must be cleaned separately (#100).
- **Repository network operations are serialized.** Fetch, Pull, Push, tag publishing, shortcuts, menus, and background fetch now share one repository-level guard, preventing overlapping remote mutations while leaving other repositories independent (#99).
- **Pull always restores its autostash.** Fetch, merge, and rebase failures now return local work to the working tree; restore conflicts keep the stash and report how to recover it instead of silently hiding changes (#98).
- **Cherry-pick and revert conflicts can be completed or aborted.** Continue preserves the original commit message and cherry-pick author, resumes remaining multi-pick commits, and Abort restores the branch to its pre-operation HEAD instead of merely clearing Git state (#97).
- **Terminal opens focused and closes with Escape.** Ctrl+` now transfers focus into a new terminal session, and global Escape closes the Terminal first even if focus has moved elsewhere.
- **External commits keep Working Copy active.** Repository watcher refreshes now immediately confirm the current Working Copy selection before reloading HEAD, preventing a delayed Graph-to-Inspector update from reopening the previous commit when returning from another app.
- **Keyboard focus indicators stay inside compound controls.** Raw controls and shared non-editable primitives use inset rings, so Graph Find segments, toolbars, tabs, status controls, and dialog buttons no longer collapse into a clipped blue edge inside rounded or `overflow-hidden` shells (#91).

- **Narrow file lists keep the basename visible.** `FilePathLabel` let a long directory win the flex fight and `overflow-hidden` clipped the filename. Working Copy Changes/Staged also wrapped each row in `Hint` without `triggerClassName="min-w-0 w-full"`, so the label measured an unconstrained width and never ellipsized (Conflicts looked fine because they skip that Hint). Directory spans shrink, font probes copy faces, and file-row Hints constrain width (#86).

- **Panel drag seams look the same everywhere.** After `react-resizable-panels` v4, hover/active CSS still targeted the old handle attributes, and Blame / Commit / Conflict reinvented thicker seams. All library Separators share the Working Copy short centered primary pill plus “Drag to resize · double-click to reset”; their custom pill replaces the clipped browser focus outline (#84).

- **Selecting a commit no longer covers the graph in Standard layout.** Auto-opening the first file only runs in Preview (right dock). Standard keeps the graph; open a file from the inspector when you want Diff (#79).

### Added

- **Status bar shows ahead / behind.** Next to the branch name, Cursor-style
  `N↑ N↓` (zeros included) on every local HEAD. Click the sync mark to Fetch.
  No upstream still shows `0↑ 0↓`. Detached HEAD hides it. Toolbar Push / Pull
  badges stay. Demo recents differ: `angkorgit` 2↑0↓, `temple-ui` 4↑0↓,
  `api-gateway` 0↑4↓.
- **Push to / Pull from / Fetch from a named remote.** When the repo has more
  than one remote, the toolbar menus and ⌘K list **Push to {name}**, **Pull
  from {name}**, and **Fetch from {name}**. The main buttons still follow the
  existing remote policy. One remote keeps Pull as a single button.
- **Edit remotes from the command palette.** ⌘K → Edit remotes… opens the existing
  remotes dialog as a multi-row list (name + URL, add / remove). The URL field
  shows the detected protocol (`https`, `ssh`, …) and rejects a host with no
  scheme. The sidebar Remotes `+` and empty state open the same dialog.
- **`#12` in a commit message opens the issue in the browser.** Graph rows, the
  inspector message, and file history turn `#N` into a link on the current
  remote. Truncated graph / file-history rows pin `#N` chips from the summary
  and body so a clipped subject or a body-only ref stays clickable. A 404 after
  click is the host's problem.
- **Status bar shows last fetch time.** `Fetched 2 mins ago` sits with the branch
  and ahead/behind on the left after Fetch, Pull, or auto-fetch. Hover has the
  exact time and the auto-fetch interval; click opens Settings → Git. Per-repo,
  in memory for the session.
- **Large diffs wait for Show Diff.** Like GitHub Desktop, a file over ~4.4MB or with a line longer than 5,000 characters starts as a blank slate. Showing it still paints at most 5,000 characters per line, and only the characters in the viewport, so Tauri/WebKit scroll stays on a narrow layer. Show Diff is remembered for that path until the app restarts. Blame uses the same gates (**Show Blame**); File history already goes through DiffViewer. Revealing a path once covers both for the session.
- **Demo has a large JS deletion commit.** The second Graph row is `test(diff): delete yarn-4.12.0.js (full-file large JS)` — the Yarn 4.12.0 CLI bundle, removed as one hunk — so Files → Diff can be walked onto a multi-megabyte file.
- **Open the repository in a detected editor.** The title bar’s right edge is a split button: the Settings default’s brand mark opens the current tab’s root, and the chevron only changes that default. ⌘K has one matching command. Settings → Integrations lists only installed editors plus None. VS Code / Insiders use an in-repo three-tone ribbon (Simple Icons dropped Microsoft icons).
- **File type icons on paths.** Diff, Blame, File history, file lists, and file context menus show a Material Icon Theme glyph for the current filename. A long menu path keeps the filename and fades under the icon. File menus group Inspect / Open / Copy / working-tree / destructive, with a rule under the path. Status badges and Surface icons stay. Folders are still the outline folder mark.
- **Commit files sort by path, with an optional group-by-change switch.** The Files header switch stacks modified / added / deleted / renamed headings on that path order. It hides while the folder tree is on, and the preference is remembered with the other workspace settings.
- **Commit rows show tags next to the message.** Multiple tags stack into one chip (newest semver on top); hover lists the rest. The branch column no longer repeats them.
- **Status bar shows AI reachability.** A dot plus last-used time (first successful
  test, then each Explain click). No polling. Click opens Settings → AI.
- **Window size, position, and pane widths persist.** Resize or move the desktop window, or drag a workspace/conflict splitter, and the next start restores them. Browser demo (`bun run dev`) still does not control the browser window.
- **Diff Expand grows one block at a time.** Click Expand Up / Down / All to splice about 20 lines of file text into a hunk (GitHub Desktop's model). Show whole file uses the same splice and turns off back to the original hunks. Binary and oversized files have neither control.
- **Quality Checklist and Testing Guide.** New comprehensive documentation at
  `docs/Quality-Checklist.md` and `docs/Testing-Guide.md` capturing lessons from
  production issues: accessibility-first design, test pyramid principles, pre-commit
  hook best practices, and debugging strategies. The PR template now includes
  accessibility and testing checklists. Pre-commit hook upgraded to match CI checks
  (includes import organization).

### Fixed

- **Diff expand controls fill the hunk gutter.** `Hint` wrapped each chevron in `inline-flex`, so the hit target shrank to the 12px icon. The trigger now stretches with the bar.
- **Diff Expand Down on a long gap grows the hunk above it.** Clicking the down control between two hunks used to expand the hunk below, so new context appeared in the wrong place.
- **Side-by-side Diff is not an empty pane.** The virtual list used to treat a 0-height first layout as “no rows.” It ignores that 0-size reading and rebuilds after expand so both sides paint and context lines keep their place.
- **Switching Preview → Standard no longer leaves an empty column on the left.**
  The sidebar panel remounts at its remembered width while a file is still open,
  so the collapse used to skip. It now collapses on that remount. (#71)
- **Blame and File history close sit where Diff's does.** The X is on the file
  identity row at the right, not the left of the tool row. (#72)
- **Clicks work again after launch and on file rows.** The splash fade no longer
  sits on top of the UI. File rows no longer `preventDefault` on `pointerdown`
  (that dropped the following `click` in WebKit). The list pane still takes
  keyboard focus with `preventScroll`.
- **↑/↓ through Files no longer freezes on a large JS Diff.** The list cursor moves immediately; the File view follows after a short idle. Click and the first file of a commit still open now. Comment highlighting warms after first paint.
- **↑/↓ through a long commit or file list keeps the highlight on screen.** The commit virtualizer accounts for the sticky WIP row, and Commit files uses scroll padding under the sticky Files / group titles, so arrow keys no longer scroll one beat behind the selection.
- **Commit file list focus ring stays visible over sticky headers.** Files / group titles no longer paint over the inset ring.
- **Stage / Unstage on a later hunk no longer fails with `hunk at line N did not apply`.** Isolated apply now locates the hunk at the current file’s line numbers, the same way line staging already did.
- **A partially staged file keeps both sides visible.** Stage hunk no longer hides the staged hunk until the rest of the file is staged — Unstage stays on that hunk in the same diff.
- **Hovering Stage or Unstage lights up that hunk.** The wash fills the @@ header too. Split only marks the control’s header and the +/− lines on each side.
- **Blame of an uncommitted edit no longer aborts the app.** libgit2 splits working-copy hunks with a commit id and a null author; we read the author from the commit instead. Blame stays disabled on a brand-new file that has never been committed.
- **Blame on a deleted file uses the last commit that still had it.** A deleting commit (or a working-copy delete) no longer errors that the path is missing.
- **Blame follows a moved file.** A committed rename keeps the original line authors. Staged or unstaged `mv` blames through the old path on HEAD. Blame at a commit from before the rename (or “Blame before this commit”) maps the current name back instead of reporting the file missing.

### Added (from v0.13.0)

- **Blame view shows who changed each line.** Right-click any file in the working
  copy or a commit's file list and choose Blame (or "Blame at this commit") to
  see every line annotated with its author, commit time, and message. Click a
  hunk to jump to that commit in the graph. The diff panel's toolbar also has a
  Blame button. Uncommitted changes are marked separately. Binary files and files
  over 5 MB are refused. Escape closes the blame panel. Based on upstream v0.13.0.
- **Console errors land in the daily log.** `console.error`, uncaught exceptions,
  and unhandled promise rejections are written to the same `*.log` file as the
  rest of the app log (Help → Open Today's Log), so a WebView crash is still
  there after the window is gone. Browser demo mode has no log file.
- **Preview layout keeps the graph while you read a diff.** Status bar icons
  (and the command palette) switch Standard — today's immersive diff that
  covers the graph — and Preview: compact current-branch graph (single lane, message + date), file list,
  and diff side by side. Graph display columns stay a Standard preference.
  Escape still closes the file; ⌘B leaves Preview and brings the sidebar back.
- **Preview a color theme from the command palette.** ⌘K / ⌘P → Color theme. Arrow
  through the list (or type a name) to see it on the real UI; Enter keeps it, Esc
  puts the old one back. Settings still has the swatch grid.
- **Switch branch from the status bar.** Click the branch name in the bottom-left
  for a filterable list of local branches, with each tip's age on the right. Same
  checkout as the sidebar (uncommitted files that would be lost are refused; the
  rest come along).
- **Jump to a repository tab with ⌘1–9.** Same order as the tab strip (iTerm-style:
  ⌘9 is the ninth tab, not the last). Holding ⌘ (Ctrl on Windows/Linux) for a beat
  shows the number on the left of the first nine tabs.
- **Open or clone a repository from the terminal.** Settings → Git (or the command
  palette) installs an `angkorgit` command. `angkorgit` and `angkorgit open [path]`
  open a local folder; `angkorgit clone [-b branch] <url>` opens the clone dialog
  with the URL, folder and branch filled in. `angkorgit --help` lists the commands.
- **Delete a branch or tag on the remote too.** The sidebar's "Delete local and
  remote…" checks the remote with `ls-remote` first: missing names can still be
  deleted locally, a hit asks once, then the local ref and the server copy both go. Regular
  Delete still only drops the local one. A failed push leaves the local ref in
  place.
- **Fetch and clear local branches.** The Fetch split menu (and the command
  palette) fetches as usual, then lists local branches whose upstream on that
  remote is gone. Unpushed or checked-out ones stay visible but cannot be
  selected. Default Fetch is unchanged.
- **Delete several local branches at once.** The Branches section menu (and the
  command palette) opens a list of every local branch, none checked. A select
  picks tips older than 3 months, 6 months, or 1 year; changing a checkbox
  clears that choice. Delete only removes the
  local copies; Delete local and remote asks once more, then skips a branch if
  the push fails and reports a summary. Head and worktree-held rows stay visible
  but cannot be selected.

### Changed

- **Repositories get a two-letter tile instead of the same Angkor mark.** The
  toolbar, the welcome recent list, and the switcher menu hash the folder name
  onto a graph color so switching projects is actually visible. The current
  repo still gets a check.
- **macOS bundle identifier is `dev.angkorgit`.** It used to end in `.app`,
  which collides with the application bundle extension. Folder-access prompts
  may ask once more after this update; if they loop, `tccutil reset All
  dev.angkorgit`.
- **⌘W hides the window on macOS.** The Dock icon stays; click it or run
  `angkorgit` and the same screen comes back. ⌘Q still quits. Windows and
  Linux still exit when the last window closes.

### Fixed

- **Push said it succeeded when the remote already had the tip.** A second
  click toasted "Pushed … to origin" and still talked receive-pack to the
  server (enough for CI to fire). Push now lists the live remote tip first,
  like `git push`: same SHA is "already up to date" and does not send an
  update.
- **Arrowing through changed files only highlighted the row.** ↑/↓ in the
  working-copy file list now opens that file’s diff, the same as the commit
  file list.
- **The Dock icon sat larger than neighboring apps.** The mark now uses the same
  ~10% inset as system icons.
- **Deleting or renaming the filtered branch left the filter chip behind.** The
  graph now drops a branch filter when that ref is gone, and follows a rename.

## [0.12.0] — 2026-09-10

The find and fix release. Searching the graph now finds instead of filters, so
the lanes stay put while you step through matches by message, hash or author. The
conflict resolver was rebuilt around how people actually use it: predictable pick
order, a keyboard, one file flowing into the next, and nothing lost to a stray
Escape. A branch tip pushes from its own menu, a file's history opens the whole
commit, and the first community reports are fixed: Linux tokens survive a restart,
reconnecting an account works, and the panels stop where they should when dragged.

### Changed

- **Conflict resolver, reworked around how people actually use it.** Picked lines
  now land in the result in file order (all of A, then all of B) no matter which
  you clicked first. A conflict's side checkbox shows a dash while only some of its
  lines are taken, each conflict header says "resolved" or "edited by hand", and
  unresolved blocks in the result carry a small "Conflict n · unresolved" tag so a
  dimmed preview is never mistaken for a choice. The split between the two sides
  and the result is draggable. The keyboard works: ↑/↓ move between conflicts, A
  and B take a whole side for the current one, ⌘⏎ marks the file resolved, Escape
  closes. Marking a file resolved opens the next conflicted file by itself (a file
  switcher in the header lets you jump around), and the last one tells you how to
  finish the merge, rebase or cherry-pick. Hovering "current" and "incoming"
  explains which side is which, including the swapped meaning during a rebase.

- **Search finds, it no longer filters.** Typing in the commit search keeps the
  graph exactly as it is and jumps to the first match. A "n of m" control next to
  the box steps through the matches (Enter and ↓ forward, Shift+Enter and ↑ back),
  every match carries a thin marker on its left edge, the active one glows, and
  Escape clears the search. Hashes, prefixes and message text all go through the
  same search, so "Commit not found" is now simply "No matches". Clicking another
  commit keeps the search so you can carry on stepping. The author box works the
  same way, alone or together with the text, so the graph never collapses into a
  flat list any more.
- **Push from the graph.** Right-clicking the tip commit of a local branch offers
  "Push <branch>" with the ahead count, using the branch's upstream remote. The
  branch chip's own Push entry now goes through the same flow, so a repo-bound
  profile is applied first, as it is from the toolbar.

- **Open the whole commit from a file's history.** Each row in the file history
  panel has an open-commit button on hover, a right-click menu, and responds to
  double-click: the panel closes and the graph jumps to that commit with all of its
  files in the inspector. (#9)

### Fixed

- **Linux: tokens now live in the desktop Secret Service** (GNOME Keyring, KWallet)
  instead of the kernel keyring, which forgot them between sessions. Accounts whose
  token is gone are flagged "Token missing from the keychain" with a Reconnect
  button as soon as the check runs, and pull request loading says the token is
  missing rather than claiming no account is connected. Building on Linux now needs
  `libdbus-1-dev`. (#7)
- "Reconnect with a new token…" on an account did nothing when the account form was
  hidden. It now opens the form prefilled with the provider, host and username and
  puts the cursor in the token field. (#8)
- Closing the conflict resolver, switching files or pressing Escape with picks or
  hand edits in progress used to drop them silently. It now asks first, and the
  hand-written whole-file result can no longer be discarded with one stray click.
- ⌘⏎ and ⌘Z inside the conflict resolver reached the commit box and repo undo
  underneath it.
- The inspector could be dragged past its minimum width until it vanished, with no way
  to bring it back short of switching repositories. It now stops at its minimum; only
  file history still folds it away, and it returns at the width it had.
- Dragging the sidebar shut and then back open in the same gesture left an empty
  column where the sidebar should be until the toggle button was pressed.

## [0.11.0] — 2026-09-07

The working-copy release. Stashes become first-class: stash only the files you
pick, see every stash as its own row in the graph, and apply single files back
without popping the whole thing. The working copy learns multi-select, discard
for staged files and a path filter, the diff follows your editor as you type,
and the keyboard carries you from the graph into a commit's files and back.
The branch you stand on is unmistakable in the sidebar and the graph, a stale
local branch fast-forwards when you check out its remote, and the sidebar no
longer starts hidden after a relaunch.

### Added

- **Filter files by path.** A search icon in the inspector header opens a filter
  box above the working copy lists or a commit's file list. Type part of a path
  (several words narrow it further, case does not matter) and only matching
  files stay, with an "n of m" count in each header. Escape clears it, then
  closes it. The box takes focus only when you open it, never when the panel
  redraws, so the graph keeps its arrow keys. (#5)
- **File history from the diff.** The diff header carries a history button, so the
  file you are reading is one click away from every commit that touched it — no
  detour through the file's menu or the command palette.
- **Reset a branch to its remote in one click.** When a local branch and its
  remote have drifted apart, their chips sit on different commits in the graph.
  Double-clicking the remote one now asks whether to move the local branch onto it with
  a hard reset — naming the commits that would be lost — or cancel. A branch that
  is not checked out is checked out first, and both steps can be undone. The
  prompt only appears when the local branch has commits of its own; a branch
  that is merely behind is checked out and fast-forwarded instead.
- **Stash selected files.** Right-click a file in the working copy and pick
  "Stash this file…", or shift-click / ⌘-click several files and stash, stage,
  unstage or discard them together from the same menu. The dialog lists the
  files and everything else stays in place. Works for staged, unstaged and
  untracked files, and the stash holds exactly those files even when other
  files are staged. Popping a stash also works while other changes are staged.
- **Restore single files from a stash.** Click a stash in the sidebar and its
  files appear in the inspector, untracked ones included. Tick the files you
  want (shift-click for a range, or Select all) and apply them together, or
  right-click a single file and apply just that one. The stash itself stays put, so the
  rest is still there when you need it.
- **Discard staged files too.** Staged rows now carry the same hover discard
  button as unstaged ones, and the row menu and the multi-select menu offer it
  as well. Each list header keeps its primary action and a quiet trash icon
  for "Discard all", which asks before touching anything. Discarding a staged file puts
  it back to the last commit, index and working copy alike; a newly added file
  is removed.
- **Stashes in the graph.** Each stash now appears as its own row next to the
  commit it was taken from, with an archive icon in place of the avatar and a
  dashed chip carrying its message. Click the row to see the stashed files,
  right-click the row or the chip to apply, pop or drop it.
- **Keyboard flow from graph to diff.** With a commit selected, → opens its
  first file in the diff view and moves focus to the file list, ↑/↓ step through
  the files, and ← closes the diff and puts you back on the same commit in the
  graph. The working copy list answers the same keys.
- **Lane color band is optional.** The Graph display menu gets a "Lane color
  band" switch, on by default, for anyone who prefers a plainer graph.
- **Pop from the toolbar.** A pop button sits beside the stash button. Its
  tooltip names the latest stash and one click restores it. The command palette
  gets the same "Pop latest stash" entry.

### Changed

- The lane-colored band behind each commit avatar now ends on a soft rounded
  edge instead of fading into nothing.
- The branch you are standing on is now unmistakable: the sidebar row carries the
  accent tint, a gold bar on its left edge and a bolder name, and its chip in the
  graph is filled solid instead of tinted like every other branch — no more
  hunting for the tick.
- **Checking out a remote branch brings your local branch up to date.** When a
  local branch of the same name already exists and is simply behind the remote,
  checkout now fast-forwards it to the remote's commit (and sets the upstream if
  it was missing) instead of silently switching to the stale local branch. A
  local branch with its own commits is left alone, as before.

### Fixed

- The file summary above a commit's file list stays on one line, as colored
  marks with counts, instead of wrapping when a commit touches files in every
  way at once.
- **The sidebar no longer starts hidden after a relaunch.** Quitting with a diff
  open saved the folded sidebar layout, and on the next launch that layout was
  mistaken for you closing the sidebar. It now reopens as you left it, and only a
  real drag on the divider counts as closing it.
- **The diff view follows your editor.** Editing a file that is open in the diff
  view (or staging a second hunk of it) now refreshes the diff in place as soon
  as the change lands on disk. Before, the diff only reloaded when the file's
  status kind changed, so you had to open another file and come back.

## [0.10.0] — 2026-09-05

The parallel-work release. Worktrees arrive as a first-class feature, so two
branches can live in two folders with their own graph, working copy and
terminal, and an AI agent can work in one while you keep going in the other.
Around it, a long polish pass: a calmer conflict resolver with line numbers
and in-place editing, an accordion sidebar with real empty states, graph
display options, a redesigned Settings, a commit box with summary and
description, and a welcome page that behaves like the rest of the app.

### Added

- **Worktrees.** A Worktrees section in the sidebar lists every working tree of
  the repository, main first, with its branch, an uncommitted-changes dot, a
  lock mark and a warning when the folder is gone. Click a row to open that
  worktree as its own tab. "New worktree…" (sidebar, command palette, a branch's
  "Open in new worktree…" or a commit's "New worktree from here…") creates a
  sibling folder named `<repo>-<branch>` on a new or existing branch and opens
  it. Removing confirms first, refuses a dirty folder unless you opt into
  deleting the changes, and a prune action forgets entries whose folder was
  deleted outside the app. Branches checked out in another worktree carry a
  marker in the Branches list and in the graph; checking them out switches to
  that worktree instead, because git allows one folder per branch.
- **Accordion sidebar.** Open sections take the room and scroll inside
  themselves, collapsed sections stay visible as slim headers pinned above or
  below, and short sections only take the rows they need. A collapse-all
  button beside the ref filter (and a palette command) folds everything, and
  sections remember whether you left them open.
- **Sidebar empty states.** Worktrees, Tags, Stashes and Remotes show a small
  card with one line and the relevant action instead of grey text.
- **Graph display options.** A menu in the graph header toggles branches and
  tags, commit message, an author name column, hash and date, remembered
  across launches, and a slim header row names each column.
- **Line numbers in the conflict resolver.** The A pane, the B pane and the
  Result each carry a gutter. A and B count through their own version of the
  file; the Result counts the file you are about to write and follows your
  picks and edits.
- **Commit box with summary and description.** Two fields in one group, styled
  like the commit shown in the inspector: Enter moves from the summary to the
  description, Backspace in an empty description goes back, ⌘⏎ commits from
  either, and the 50/72 counter sits on the summary line. The box is
  resizable from its top edge and remembers its height. Under the hood it is
  still one message, so drafts and generated messages keep working.
- **Welcome page.** Recent repositories are rows with an icon, a home-relative
  path, the time, and a menu with Open, Reveal in Finder, Copy path and Remove.
  Moved or deleted folders are marked "folder missing" instead of failing. The
  search box has focus on arrival and the arrow keys and Enter open a
  repository. A fresh install gets an empty state with Open and Clone, and the
  version with a "Check for updates" link sits in the footer.
- Click a hash in the graph to copy it; hover a relative time for the full
  date. An empty filtered graph offers "Clear filters".

### Changed

- **Conflict resolver.** Color is an accent, not a wash: thin colored edges
  instead of tinted panes, tint only on picked lines, a slim colored bar
  instead of bold letters in the Result. Each side of a conflict has one
  checkbox on its middle line that takes the whole side; other lines show a
  plus on hover and a tick once taken. Editing the Result happens in place,
  with the caret on the line you clicked and the line numbers following. The
  header shows the file with a progress bar, the A and B headers say current
  and incoming, blocks are numbered, the conflict navigation sits in the
  Result header, and the resolver opens as a solid editor surface.
- **Conflicts in the working copy** are their own section above Changes, in
  the same style as Changes and Staged, and conflicted files no longer appear
  a second time in the Changes list.
- **Settings.** Single controls sit on their title row. Profiles are cards with
  an avatar, an "In use" badge, a Use button, a confirmed remove, and a tidy
  list of linked accounts with a switch per account; adding a profile is a
  labeled form. Accounts are readable cards with a menu and a labeled connect
  form behind an "Add account" button; the credential-helper switch has its own
  row. The AI tab reports Reachable or Not reachable beside Test connection,
  shows detected CLI agents as cards, and lays prefix rules out as a small
  table. The card, field, row and empty-state primitives are shared by every
  tab.
- **Commit details** in the inspector: the close button moved into the panel
  header, long bodies fold behind "Show full message", author, time, hash,
  parents and refs share one card with the graph's ref icons, and the file list
  uses the working copy's letter badges and plain rows. Tree view has a fold
  button in each list's own header.
- **Graph.** Ref chips show whole labels inside a fixed column and fold the
  rest behind "+n"; a HEAD chip appears only when detached. Lanes are wider
  and compress evenly on busy histories so the graph column never grows past a
  fixed width. Commit nodes have a double ring and a soft lane-colored band
  toward the message. Merge commits read one shade quieter. Jumping to a
  commit lands with a short settle animation and a gold edge.
- **Every sidebar row** answers both the hover menu button and right-click
  with the same actions, including stashes, tags, pull requests and
  submodules. Each remote's folder row carries the remote actions; the
  separate list of remotes is gone.
- File rows in the working copy and commit details keep the file name whole
  and truncate the folder path first.
- Checking out a branch that another worktree holds is refused with a message
  naming that folder, matching the git CLI.

### Fixed

- Multi-line comments in diffs are highlighted as comments all the way
  through, and a `/*` glued to a word, such as the JSX text `feature/*`, no
  longer turns the rest of a diff into a comment.
- The terminal panel follows the app theme and accent instead of a fixed navy
  background, and updates live when the theme changes.
- The inspector keeps one width when a diff folds the sidebar away.
- The commit box keeps its resized height when switching repository tabs.
- The file watcher follows a linked worktree's own HEAD and index and the
  shared refs, so a worktree tab refreshes on commits made from a terminal or
  an AI agent in that folder.

## [0.9.0] — 2026-09-02

The backport release. Cherry-picking grew up: pick one commit or a whole
selection in one motion, and let every new commit carry git's standard
"(cherry picked from commit …)" reference so scripts and teammates can trace
where a change came from — written exactly as git itself writes it.

### Added

- **Cherry-pick can record its origin** (#4) — cherry-picking from the graph
  now opens a small dialog showing the commit, and a "Reference the source
  commit" option appends git's standard
  `(cherry picked from commit …)` line to the new message, exactly as
  `git cherry-pick -x` writes it (verified byte-for-byte against the git CLI,
  including trailer-block placement for messages ending in `Signed-off-by:`
  style footers). The choice is remembered across sessions, and the dialog
  confirms the pick with Enter or a click.
- **Cherry-pick several commits at once** — select multiple commits in the
  graph and the context menu offers "Cherry-pick N commits onto current
  branch". The dialog lists every commit, applies them oldest first, and each
  one gets its own origin reference. If a commit conflicts, the run stops
  there and tells you how many were applied and how many are waiting, so you
  can resolve, commit, and pick the rest.

## [0.8.0] — 2026-09-01

The fast release. AngKorGit now gets out of your way: launch lands on your
repositories in a fraction of the old splash time, half the code waits until
you actually need it, and the app stays quiet while you work in your editor.
A long list of paper cuts went with it, from text selections lost to the
right-click menu to avatars that vanished after viewing a diff, and short
commit hashes now jump straight to their commit.

### Changed

- **The app starts as soon as it is ready** — the splash screen now waits for
  the app, not a timer: launch lands on your repositories in a fraction of the
  old fixed two seconds, and with reduce motion enabled the splash is skipped
  entirely. The window's native background also matches the default theme, so
  launching no longer flashes the wrong color.
- **Half the code loads at startup** — the terminal emulator, the conflict
  resolver and the repository view now load on first use instead of at launch
  (the startup bundle dropped from 1.26 MB to 0.58 MB), and demo-mode data no
  longer ships in the desktop app at all.
- **The app stays quiet while you work elsewhere** — a file save no longer
  triggers ahead/behind computations for every tracking branch on every
  watcher tick; an open diff no longer refetches and re-renders on every tick;
  and selecting a commit ships a lightweight file list instead of the whole
  commit's diff text (the full diff loads per file, on demand).
- Typing a commit message no longer re-scans the changed-file list on every
  keystroke, the sidebar filter is debounced and capped, the command palette
  mounts at most 100 branch items, and the file history's commit list is
  virtualized.
- Graph reloads after a commit or watcher event keep the loaded pages and
  scroll position, and jumping to a commit hash fetches the target window in
  one request instead of paging sequentially.

### Fixed

- The commit actions no longer overflow a narrow working copy panel: with the
  merge-only "Abort merge" button present (or a wide "Commit N files" label),
  the Commit button was clipped at the panel edge — the action row now wraps
  onto extra lines instead.
- Searching a short commit hash (down to git's 4-character minimum, e.g. one
  copied from GitLab or GitHub) now jumps to the commit in the full graph the
  same way a full hash does, instead of switching to a filtered list. A short
  hex string that matches no commit falls back to plain text filtering, so
  searches like "added" keep working.
- Avatars no longer disappear from the graph after opening a diff and coming
  back: images restored from the browser cache could finish loading before
  their load handler attached, leaving them permanently transparent until the
  repository was reopened.
- Selected text in a diff no longer loses its highlight when the right-click
  menu opens: the selection stays visible while the menu is up and is restored
  after it closes, in the diff view and the file history view alike.
- Pressing Escape with a context menu open now closes only the menu — it used
  to also close the diff, editor or conflict view underneath it.
- Enter in confirmation dialogs now activates the confirm button instead of
  silently cancelling, and Enter submits the create tag, stash, rename branch,
  edit remote and clone dialogs (with double-submit guards).
- Switching repositories no longer shows the previous repository's branches,
  status and file lists while the new one loads; opening a repository from the
  welcome screen shows progress on the row. When a switch takes longer than a
  moment, the content area shows a themed loading overlay with the Angkor logo
  drawing itself and the repository's name — fast switches stay instant and
  never flash it.
- A failed history, commit, diff, file-history or file-list load now shows a
  visible error with a retry button instead of rendering as an empty state;
  a shell that fails to start writes the error into the terminal pane instead
  of leaving it blank.
- ⌘⏎ commits from anywhere, Esc closes the editor, the diff, the file history
  and the conflict resolver (which now also takes focus on open), and the
  working-copy file list is keyboard-navigable (arrows, Enter, Space).
- Reduce motion now disables all transitions and animations, including the
  splash logo draw and smooth scrolling in the diff minimap and conflict
  resolver.
- Long paths and branch names no longer push buttons out of the conflict
  resolver header, terminal bar, welcome rows and sidebar; empty sidebar
  sections say so instead of rendering a blank body; hover-only row actions
  become visible when focused with the keyboard.
- Accounts re-checks run in parallel and show an explicit "could not check"
  state instead of silently keeping the last known one, AI provider keys are
  migrated to the keyring once instead of on every launch, and checking for
  updates shows a pending toast.

## [0.7.0] — 2026-08-28

The pull request release. AngKorGit now closes the loop between your local
branches and the forge they live on: open pull requests appear in the sidebar,
check out locally in one move, and new ones are created from inside the app
with reviewers attached, on GitHub, GitLab and Bitbucket Cloud alike. The
commit search also learned the move everyone expects: paste a hash and the
graph takes you straight there.

### Added

- **Pull requests in the app** — a new sidebar section lists the open pull
  requests (GitHub, GitLab, Bitbucket Cloud) for the current repository's
  remote, using the hosting account already connected in Settings →
  Authentication. Each entry shows its number, title and draft state; the row
  menu checks the pull request out locally (same-repo branches get proper
  tracking, fork PRs land on a `pr/<number>` branch via the forge's pull
  ref), opens it in the browser, or copies its URL.
- **Create pull requests without leaving AngKorGit** — the status bar button,
  palette command and sidebar "+" now open an in-app dialog when a connected
  account matches the remote: pick the target branch (pre-selected from the
  forge's default branch), write or AI-generate the description, optionally
  mark it as draft, and the created pull request opens with one click.
  Without a connected account the button keeps opening the pre-filled
  browser page as before.
- **Request reviewers while creating** — the create dialog lists the
  repository's members (GitHub collaborators, GitLab project members,
  Bitbucket workspace members) in a multi-select with their avatars, and the
  chosen people are asked for review as part of creation. Your own connected
  account is left out of the list, and the member list is remembered for the
  session so reopening the dialog is instant.
- New Settings → Git toggle "Pull requests": turn it off to hide the sidebar
  section and stop fetching pull requests entirely, for people who don't use
  them. The create button then falls back to the pre-filled browser page.
- **Searching a commit hash jumps to it in the graph** — pasting a hash (7 to
  40 hex characters, short or full) into the commit search no longer filters
  the view down to that single row: the graph loads up to the commit, scrolls
  it to the center, selects it and marks it with a highlight, so the commits
  around it stay visible. Clicking any other commit clears the highlight and
  the search box, Enter re-runs the jump, and a hash that doesn't exist keeps
  the graph untouched with a small "Commit not found" note instead of
  emptying the view. Text searches still filter as before, and ⌘F focuses
  the commit search whenever no diff is open (a diff keeps its find bar).

### Fixed

- With many repository tabs open, the tab bar's horizontal scrollbar covered
  the bottom half of the tabs. The scrollbar is hidden now (the strip still
  scrolls), the mouse wheel scrolls the tabs, and the active tab scrolls
  itself into view.

### Changed

- Forge API calls run through the Rust engine, which attaches the connected
  account's token from the OS keychain — tokens never reach the webview, and
  requests are only allowed to the remote's own host (or its api subdomain).
- Repositories with several remotes talk to the right forge: the pull request
  list and create dialog follow the current branch's upstream remote (falling
  back to `origin`), instead of whichever remote happens to be listed first.
  GitHub validation errors now spell out the failing field, so "Validation
  Failed" on a branch that only exists on another remote explains itself.
- Every forge loading state shows the AngKorGit mark drawing itself, matching
  the AI panels.
- A pull request list that cannot be fetched shows one short line ("Could not
  reach <host>, check your network or VPN") with click-to-retry, instead of
  dumping the raw request error into the sidebar; the full detail stays in the
  row's tooltip. Self-hosted GitLab instances served over plain http work now:
  when https fails at the transport level, read requests retry over http (the
  same way account verification already does) and the working scheme is
  remembered; writes never retry, so a merge request can't be filed twice.
- Switching repository tabs no longer flashes a loading state in the pull
  requests section: each repository's list is cached for the session, shows
  instantly on return, and refreshes quietly in the background when stale.
- Create dialog polish: Enter on the title (or ⌘Enter in the description)
  creates the pull request, an empty target branch list explains that a fetch
  is needed instead of silently disabling the button, and double-clicking a
  pull request in the sidebar checks it out — the same gesture branches use.
  Bitbucket lists are now ordered by most recently updated like the others.

## [0.6.6] — 2026-08-23

The review release. AngKorGit now gives your staged changes a second pair of
eyes: one click asks your AI for a real code review, shaped by your team's
conventions, running in the background while you keep working, and stoppable
the moment you change your mind. AI answers everywhere got the same care: a
full-size reading view, proper formatting, and the AngKorGit mark drawing
itself while you wait.

### Added

- **AI review before you commit** — a Review button next to Commit asks your
  configured AI to look over the staged diff and lists concrete issues (bugs,
  edge cases, missing tests) ordered by severity, in a dismissible panel above
  the commit box. Long reviews open in a full-size reading view with one
  click, and bold or code formatting in the AI's answer renders properly
  instead of showing raw markers. While the AI works, the panel shows the
  AngKorGit mark drawing itself alongside rotating status notes, with a stop
  button if you change your mind. Reviews and commit explanations keep
  working in the background: click around the graph while one runs and the
  result is waiting when you come back. Explanations open in the same
  full-size reading view as reviews, and every AI action shows the AngKorGit
  mark while it thinks — and every one of them can be stopped mid-flight if
  it takes too long. Works with every provider the commit
  message generator supports, including local CLI agents and Ollama. The
  review never blocks anything: it is advice, the commit stays yours.
- **Your conventions, the AI's checklist** — tell the reviewer what your team
  cares about in Settings → AI (naming rules, framework do's and don'ts, how
  strict to be) and it applies everywhere. For per-project rules, commit an
  `.angkorgit/review.md` to the repository: its content is picked up
  automatically for that repository and shared with everyone on the team,
  and project rules win over your global ones when they disagree.

### Fixed

- **Silent empty AI responses** — when an OpenAI-compatible or Ollama
  provider answered with empty content (some reasoning models leave the
  content field blank), AI features quietly produced nothing: no commit
  message appeared and the review panel showed up empty. Empty responses
  now surface as a proper error instead.

## [0.6.5] — 2026-08-23

The signing release. Commits made in AngKorGit finally carry your signature:
if your git config says sign, the app signs — SSH or GPG, the same key and the
same rules as your terminal, with nothing to set up in the app. Alongside it,
the AI settings grew a real model picker and the repository switcher learned
to scroll.

### Added

- **Commit signing** — commits, amends and merge commits made in AngKorGit now
  honor your existing git signing setup with no configuration inside the app:
  if `commit.gpgSign` is on, the engine signs with your SSH key
  (`gpg.format=ssh`, via `ssh-keygen -Y sign`) or GPG key (via `gpg`), reading
  `user.signingKey`, `gpg.program` and `gpg.ssh.program` exactly like git does.
  Signing failures block the commit with an error that names the actual cause
  (missing key, passphrase needs ssh-agent, gpg needs a graphical pinentry)
  instead of hanging or silently committing unsigned.

### Fixed

- **Repository switcher with many repos** — the dropdown grew past the bottom
  of the window with no way to scroll, hiding repositories and the "Open
  repository…" action. The repository list now scrolls inside the menu while
  the open/clone/profile actions stay pinned and always reachable.
- **Pick AI models from a list** — the AI settings no longer make you type
  model names from memory: a "Load models" button fetches what your API key
  (and custom base URL) can actually access — OpenAI-compatible endpoints
  including Groq, Ollama and LM Studio, plus Anthropic and Gemini — and shows
  them as a click-to-select list. The field stays editable, so custom and
  self-hosted model names keep working.

## [0.6.4] — 2026-08-21

The tidy-up release. Long file paths stop escaping their popups and start
reading properly, hovering any file shows you where it actually lives, opening a
diff gives it the full window, and the branch list finally forms a straight column
instead of nudging the checked-out branch sideways.

### Added

- **Hover a file to see its full path** — working-copy rows had no tooltip at
  all, so a path that truncated gave you no way to read the rest of it; commit
  file rows only had the plain system tooltip. Both now show the app's own
  tooltip with the complete path, placed beside the row rather than over it, so
  it never covers the file you are about to click.

### Changed

- **Opening a diff gets out of its own way** — the branch sidebar now folds away
  when you open a diff, giving the file the full width, and toggling the sidebar
  back on always closes the diff and returns you to the graph, whether the diff
  hid the sidebar or you had already hidden it yourself.
- **Confirmations show the path in its own panel** — the file path used to be
  quoted inside the sentence (and inside the "Delete …?" heading), which turned
  a deep path into a three-line title broken mid-word. Titles are short again
  and the path sits in a monospace panel below, wrapping at directory
  boundaries with the folders dimmed and the filename bright.
- **Branch names line up in the sidebar** — the checkmark on the checked-out
  branch used to sit inline and shove that one name to the right, so a branch
  folder read as a ragged list. The tick now lives in its own fixed slot at the
  left, which also lines every branch name up with the folder name above it.

### Fixed

- **Long file paths no longer bleed out of confirmation dialogs** — discarding
  a change to a deeply nested file showed the path running straight past the
  edge of the "Discard changes?" popup, because a path has no spaces to wrap
  at. Both the title and the body of every dialog now wrap anywhere in a long
  word, so the whole path stays inside the box — this also covered the
  "Delete <path>?" confirmation, which had the same fault (#2).

## [0.6.3] — 2026-08-20

The quiet release, for Windows. Fetching, pulling and pushing no longer flash
a terminal window across your screen and pull the keyboard out from under
whatever you were typing in — the small helper processes the app runs now stay
properly invisible.

### Fixed

- **Windows: no more console window flashing during remote operations** — on
  Windows, fetching, pulling, pushing or letting auto-fetch run would flash a
  PowerShell/terminal window on screen for a moment and steal keyboard focus
  from whatever you were typing in. Every helper process the app runs (the
  `git credential` handshake, `ssh-keygen`, the AI CLI probes, open/reveal in
  file manager) is now launched with `CREATE_NO_WINDOW`, so it stays invisible
  (#1).

## [0.6.2] — 2026-08-18

The right-there release: clicking a file now drops you directly on its first
change — no scroll animation, no travel from the top — and long file paths
truncate their folders instead of their filenames, so the part you actually
read always stays visible.

### Changed

- **Diffs open directly at the first change, no scroll animation** — clicking
  a file used to animate the scroll from the top of the diff down to the
  first change; the diff now simply appears already positioned there,
  GitKraken-style. The prev/next-change buttons (`N`/`P`) keep their smooth
  glide, since there the motion shows where you jumped.

### Fixed

- **Commit file lists keep the filename visible** — long paths in a commit's
  file list used to truncate from the right, cutting off exactly the part
  that matters (`Shop/Main/dbo/Stored Procedures/Order…`). The directory now
  truncates instead, dimmed GitKraken-style, so the filename always shows in
  full (`Shop/Main/dbo/Stored…/Orders_ApplyCustomerStatus.sql`),
  matching how the working-copy list already renders paths.

## [0.6.1] — 2026-08-17

The resolving release: the conflict resolver becomes a direct-manipulation
editor — click any result to edit it in place, take whole sides per conflict,
navigate with a GitKraken-style pill that keeps both panes in sync — merges
can be aborted right where you commit, and diffs open on the first change
instead of the top of the file.

### Added

- **Per-conflict hand editing** — click any conflict's result in the Output
  pane (resolved or not) and it turns into an inline editor: unresolved
  conflicts prefill both sides so the code can be aligned/merged, resolved
  blocks prefill the picked lines. Edits apply live as you type, Esc cancels
  the typing, clicking away keeps it, and nothing touches the disk until
  "Mark resolved". Edited lines carry a pencil marker, count toward the
  resolved total, and a hover undo button discards an edit back to the
  checkbox picks; the whole-file editor behind the header pencil still works
  as before.
- **Per-conflict "Take all A" / "Take all B"** — each conflict block carries
  its own take-a-whole-side checkboxes, so one click resolves that conflict
  without ticking line by line (the pane-header checkboxes still take a side
  for every conflict at once).
- **Abort merge next to the commit button** — during a merge the commit box
  shows an "Abort merge" button beside Commit (with the merge message already
  prefilled), and it stays visible even when the status is otherwise clean;
  the toolbar state badge menu still works and both paths now clear the
  prefilled merge message.
- **Diffs open at the first change** — clicking a file in the working copy or
  a commit now scrolls the diff straight to its first changed lines instead
  of the top of the file, and `N` / `P` step to the next / previous change
  from the keyboard (joining `[` / `]` for previous / next file, all now
  listed in the Shortcuts reference).

### Changed

- **Conflict navigation moved to the Output divider** — a centered
  "Conflict n of m" pill with prev/next arrows floats between the panes and
  the Output, GitKraken-style, instead of living in the window header; the
  resolver also auto-jumps to the first conflict on open and the arrows show
  even for a single conflict.
- **Quieter unresolved markers** — unresolved conflicts in the Output show
  the conflict's own content dimmed behind a red stripe (base version when
  the file has diff3 markers, side A otherwise) instead of a wordy red
  banner; a section resolved as a deletion shows a "(section deleted)" row
  instead of disappearing.

### Fixed

- **AI conflict explanations were invisible** — the ✨ button's answer used to
  render below the entire file at the bottom of the A/B panes, so clicking
  appeared to do nothing. The explanation now opens in a floating panel over
  the panes, with an immediate "Explaining conflict…" state while the AI
  works and a dismiss button.
- **Conflict resolver Output pane now follows the work** — picking lines or
  editing a conflict auto-scrolls the Output pane to that conflict's result,
  and the prev/next navigation keeps both panes in sync.
- **Hand edits preserve CRLF line endings** — editing a conflict in a
  Windows-authored (CRLF) file no longer rewrites that block with LF-only
  lines.
- **Hand-edit safety** — Esc now reverts the editor's typing instead of
  silently keeping it (a stray keystroke can no longer mark a conflict
  resolved with both sides duplicated), an emptied edit now previews and
  saves consistently as a deleted section, cancelling a "replace hand edits?"
  dialog no longer half-applies the replacement, and files that legitimately
  contain `<<<<<<<` mid-line no longer block "Mark resolved".

## [0.6.0] — 2026-08-16

The identity release: work and personal finally live side by side — profiles
bind a commit identity and hosting accounts to each repository so the right
name and the right token are used automatically, expired tokens announce
themselves instead of breaking pushes silently, and the diff view learns to
walk files.

### Added

- **Profiles** — identity profiles grew into full work/personal profiles: each
  bundles a commit identity (name + email) with the hosting accounts to use
  per host. A repository is assigned to one profile — asked once on the first
  commit or push when more than one profile exists, silent when there is only
  one — and the assignment lives in that repo's local config, so it can never
  be forgotten or leak to other repositories. The toolbar shows the assigned
  profile next to the branch name; switch it any time from the repository menu
- **Multiple accounts per host** — connecting a second account for the same
  host (work + personal GitHub) no longer deletes the first. Accounts are
  identified by host and username, each token has its own keychain entry
  (existing entries migrate automatically), one account per host is marked
  default, and if the server rejects the chosen account the other account for
  that host is offered before giving up
- **Account health checks** — opening Settings → Authentication re-verifies
  each stored token against its provider. Expired or revoked tokens show a
  clear warning with a one-click Reconnect that prefills everything except the
  new token; GitHub and GitLab tokens with a known expiry date show
  "expires in N days" before they die
- **Previous/next file navigation in the diff view** — arrows and `[` / `]`
  step through the files of a commit or the working copy without going back
  to the file list, with an "n of m" position indicator
- **"Create pull request" in the status bar** — whenever the current branch is
  a feature branch on a recognized forge, a quiet button in the footer (and a
  command palette entry) opens the pre-filled pull/merge request page on
  GitHub, GitLab (including self-hosted), or Bitbucket — there when you want
  it, silent when you don't

### Fixed

- A failed push or fetch on a host with a connected account now says that the
  account's token may have expired and points at Settings → Authentication,
  instead of a generic "credentials refused" message — and the account is
  marked unverified so Settings reflects reality

## [0.5.0] — 2026-08-15

The safety-and-speed release: interactive rebase lands, terminals and history
gain lifetimes, secrets move to the keychain, and a deep audit fixed every
bug it found — from a conflict-corrupting parser to app-freezing edge cases.

### Added

- **Interactive rebase** — right-click a commit in the graph and choose
  "Interactively rebase onto here…" to reorder, reword, squash, fixup, or drop
  the commits above it. The rebase is all-or-nothing: if a step would
  conflict, nothing is changed and the message names the commit to reorder or
  drop. Undo restores the previous state with one click
- **Select commits and squash them directly** — ⌘-click or shift-click to
  select several commits in the graph, then right-click for "Squash N
  commits" or "Drop N commits"; the rebase plan opens pre-filled so you can
  adjust the combined message and confirm in one click
- **Terminal sessions persist per repository** — switching to another repo tab
  and back reattaches the same shell with its scrollback and any running
  command intact. A session ends only when its repo tab is closed, the shell
  exits, or the app quits
- **File history covers the file's whole lifetime** — it loads 500 changes at
  a time with a "Show older changes" button instead of stopping at the 200
  most recent
- **AI API keys are stored in the OS keychain** instead of plaintext local
  storage, matching how hosting tokens are kept. Existing keys migrate
  automatically on first launch and are scrubbed from the old storage

### Fixed

- The "rebase" badge no longer sticks forever after a conflicted rebase was
  resolved by hand — the state badge in the toolbar is now a menu offering
  continue, abort, or "clear state, keep everything as is" for rebase, merge,
  cherry-pick, revert, and bisect states (previously the app had no way to
  continue or conclude a paused rebase at all)
- The conflict resolver no longer corrupts files whose content contains lines of
  8 or more marker characters (`========` dividers, setext/RST underlines) —
  markers are now matched at exactly 7 characters, and unresolved conflicts
  round-trip byte-for-byte, preserving diff3 base labels, CRLF line endings, and
  bare markers
- Switching repositories while a slow refresh or history load was still in
  flight could flip the app back to the previous repository, show one repo's
  history under another's header, or apply an older filter's results over a
  newer one — every async store action now discards stale responses
- The built-in terminal no longer kills your running shell on every commit,
  fetch, or file change — the session now survives refreshes and is only
  recreated when you switch repositories
- Pasting large input into the terminal (or a paused pager) could freeze the
  entire app — terminal, file, and watcher commands now run off the main thread
- Builds running inside the repository (`pnpm install`, `cargo build`) no
  longer cause a continuous refresh storm — the file watcher now ignores
  gitignored paths; changes arriving during a refresh trigger one trailing
  re-run instead of being dropped
- Merge, cherry-pick, and revert now check your git identity before touching
  the repository, so a missing user.name can no longer strand a repo
  mid-operation
- Force-pushing with tags no longer force-pushes the tags themselves
- Staging a broken symlink now stages it instead of deleting it from the index
- AI commit prefixes keep `$` sequences in branch names literal
- Undoing to an unknown reset mode is now rejected instead of silently
  performing a mixed reset

### Changed

- Large-repo performance: deep history scrolling no longer re-parses every
  skipped commit; the sidebar, working-copy lists, commit graph rows, and
  inspector re-render only when their own data changes; the selected commit's
  diff is no longer re-fetched while scrolling the graph; image diffs are
  capped at 10 MB per side instead of loading unbounded payloads; clone
  progress and AI requests generate less overhead
- The working copy's file lists are virtualized — a checkout touching
  thousands of files stays instant — and the conflict resolver virtualizes
  files over 1,500 lines, so a conflicted lockfile opens and scrolls smoothly
- Undo and redo of branch operations now verify the branch still points where
  it did — redoing a branch deletion can no longer discard commits made on a
  recreated branch

## [0.4.0] — 2026-08-11

Merging is the theme of this release: it now behaves the way the graph leads
you to expect, and explains itself along the way — dressed in new signature
themes and kept fresh by background fetching.

### Added

- **Angkor Dusk and Angkor Dawn signature themes** — a warm laterite dark and a
  sandstone light, with a kbach-inspired colonnade pattern (Angkor's baluster
  window columns) etched at low opacity into the welcome and splash screens.
  The ornament never appears behind the graph, diffs, or code, is invisible in
  every other theme, and your accent colour still applies on top. **Angkor Dusk
  is the default for new installs**; existing users keep their chosen theme
- **Auto fetch** — the app fetches from your remote in the background (Settings
  → Git, default every minute, also on window focus), so teammates' commits
  appear on the graph by themselves. Failures are silent and back off
- **Repository tabs can be reordered by drag and drop**, and the order is
  remembered
- **A GitKraken-style conflict resolver.** Sides A and B sit in aligned panes
  with a checkbox on every line — take a whole side from the pane header, or
  cherry-pick individual lines. The Output pane below shows the clean merged
  result with no `<<<<<<<`/`>>>>>>>` markers: picked lines carry an A/B tag in
  their side's colour (in the order you picked them) and unresolved sections
  show a clear placeholder. Hand-editing moved behind an explicit pencil
  button, with the same guards as before
- **Commit details show a change-type summary** — "M 72 modified · A 57 added ·
  D 1 deleted" instead of a flat file count, and each file row's icon is tinted
  by its change type, matching the working copy's A/M/D/R colour convention
- **Ahead/behind badges cap at 99+** in the sidebar, toolbar, and status bar —
  a branch 1172 commits ahead no longer stretches its row; hover tooltips keep
  the exact count where one exists
- **The commit box pre-fills git's merge message** ("Merge branch 'x' into y")
  after a conflicted merge, so finishing the merge is one click once conflicts
  are resolved — it never overwrites a message you already typed
- **The drag-and-drop dialog explains each action** — merge (records a merge
  commit), fast-forward (moves the pointer), rebase (replays commits, rewrites
  history) — so the choice is clear without knowing git terminology

### Changed

- **"Already up to date" now shows as an info toast, not a green success** —
  everywhere an operation can report it (merge, pull, fast-forward)
- **Explicit branch merges now always create a merge commit** (like GitKraken).
  Previously, merging a branch whose changes were already contained in the
  source fast-forwarded — the branch pointer moved with no visible
  "Merge branch 'x' into y" commit on the graph, which read as "the merge did
  nothing". Drag-and-drop merge and the "Merge into current" context menus now
  record a real merge commit; the drop dialog offers a fast-forward option —
  shown only when the target is strictly behind, like GitKraken. Pull still
  fast-forwards when it can

### Fixed

- **The graph now updates when only remote refs change.** A fetch that moved
  `origin/…` without touching your checked-out branch used to refresh the file
  status only — new remote commits and behind-badges never appeared until a
  manual reload
- **Graph avatars on the first lane no longer have their coloured ring clipped**
  on the left edge of the graph column
- **Merge and rebase now always target the branch, never a same-named tag.** In
  repositories with a tag named like a branch (deployment tags such as `demo` or
  `production` are common), merging that branch silently resolved to the old
  tagged commit — the merge reported "Already up to date" or merged stale
  content. The graph's branch filter had the same flaw, so sidebar clicks could
  show a tag's old history instead of the branch's. Branch names now resolve to
  `refs/heads/…`, then `refs/remotes/…`, before anything else
- **Fast-forward merges no longer discard uncommitted changes.** The
  fast-forward path used a force checkout, silently wiping local edits; it now
  uses a safe checkout and refuses (with an error) if local changes would be
  overwritten, matching git's own behaviour
- **Drag-and-drop merge/rebase reads the current branch from the repository**,
  not from possibly stale UI state, before deciding whether to check out the
  target branch first

## [0.3.0] — 2026-08-10

Connecting to a remote is the theme of this release. Several controls looked
like they worked and did not; those are fixed or gone.

### Added

- **An SSH card in Settings → Authentication**: toggle the SSH agent, browse for
  a private key instead of typing a path, show and copy the matching public key
  (the thing you paste into GitHub/GitLab/Bitbucket), and generate a new ed25519
  key without leaving the app. Generation always picks a free filename, so an
  existing key can never be overwritten
- **A toggle for the system credential helper**: turn it off to stop AngKorGit
  falling back to credentials saved by git or another client, so a configured
  account can be tested on its own

### Changed

- **Settings → Accounts is now Settings → Authentication**, holding both hosting
  accounts and SSH keys. Which credential applies was the most confusing thing
  about connecting to a remote — the tab now states it plainly (`https://`
  remotes use accounts, `git@` remotes use SSH keys). The Git tab keeps committer
  identity and profiles

### Fixed

- **Bitbucket accounts now use API tokens**: Bitbucket Cloud removed app
  passwords on 2026-07-28, so the tab pointed at a dead page and asked for a
  credential that no longer exists. The link now opens the Atlassian API token
  page, the hint names the required `read:repository:bitbucket` +
  `write:repository:bitbucket` scopes, and the username field asks for the
  Atlassian account email
- **Connecting an account verifies the token instead of always claiming success**:
  every row showed a green tick whether or not anything had been checked, and
  Bitbucket and other hosts saved any typed string as valid. Tokens are verified
  against the provider before saving where the provider supports it, the tick
  appears only for verified accounts, and unverified ones are labelled as such.
  Bitbucket verification also detects the real Bitbucket username from the
  Atlassian email, so the stored username is the one git actually needs
- **The "SSH private key" setting now does something**: present since the first
  commit, its value was never sent to the git engine — only `~/.ssh/id_ed25519`
  and `~/.ssh/id_rsa` were ever tried, so anyone with a differently-named key
  entered a path, saw no error, and still could not authenticate. The configured
  key is now tried ahead of the defaults, `~` is expanded, and each retry advances
  to the next candidate instead of re-offering the first one forever
- **AI provider settings survive switching providers**: model, base URL and API
  key were one shared record, so trying another provider for an hour and
  switching back meant re-entering everything. Each provider keeps its own
  settings now, restored on switch and across restarts. This also stops one
  provider's API key being sent to another
- **"Reduce motion" now reduces motion**: the toggle was stored and never read.
  It now disables the app's movement animations (dialogs, fades, slides, the
  diff caret, Framer Motion) — scoped to exactly those, so enabling it costs
  nothing while scrolling — and it defaults to your OS reduce-motion preference
  on first run
- **Several SSH keys work without the agent**: only the configured key plus
  `~/.ssh/id_ed25519` and `~/.ssh/id_rsa` were ever offered, so a second key
  under any other name was never tried. The other keypairs in `~/.ssh` are now
  offered too, up to five in total (servers refuse after a handful of failed
  attempts). Note that AngKorGit does not read `~/.ssh/config` — `Host` and
  `IdentityFile` rules that work in your terminal do not apply here; use the
  SSH agent for per-host keys
- **OpenCode installed the recommended way is now detected**: the official
  installer puts the binary in `~/.opencode/bin` and adds PATH only to `.zshrc`,
  which neither the well-known-locations scan nor the login-shell fallback could
  see. That directory — plus pnpm's global bin and mise shims — is now scanned
  directly
- **Plan-limit and permission failures are explained**: HTTP 402 and 403 from a
  remote surfaced as raw libgit2 text (`unexpected http status code: 402;
  class=Http (34)`). They now carry a plain description and the error codes
  `plan_limit` / `forbidden`
- **Clone dialog describes authentication accurately**: it credited only the SSH
  agent and credential helper, never mentioning saved accounts — the first
  credential source the engine tries

### Removed

- **Settings that did nothing**: the "Git executable" field claimed to configure
  the built-in terminal but was read by no code (the terminal spawns your shell),
  and an unused `githubUser` value sat in stored settings. Both are gone, along
  with the Advanced card that held them and an unused `repo_discover` IPC command

## [0.2.0] — 2026-08-09

### Fixed

- **AI explanations no longer stick to the wrong commit**: selecting a
  different commit (or conflict file) clears the previous "Explain with AI"
  result instead of showing it under the new selection; an in-flight
  explanation can no longer land on a commit you've already navigated away from
- **AI explanation panels no longer clip long lines**: unbreakable tokens
  (long paths, URLs) in "Explain with AI" output and commit bodies now wrap
  instead of overflowing the inspector/conflict panels, and the assistant is
  instructed to answer in plain text (no raw markdown syntax on screen)
- **Commit message drafts no longer leak between repositories**: the draft (and
  the amend checkbox) was plain component state, so switching tabs/repos showed
  one project's unfinished message in another project's commit box. Drafts are
  now stored per repository path — each repo keeps its own draft, drafts survive
  app restarts, and committing clears only that repo's draft.

### Added

- **Customizable commit message style**: Settings → AI Assistant now has a
  "Commit message style" section — pick Conventional commits, Plain summary, or
  describe your own convention in plain words. Branch prefix rules
  (`staging → [support]`, `feature/* → [{suffix}]`, tokens `{branch}`,
  `{suffix}`, `{ticket}`; first match wins) are enforced by AngKorGit itself
  after generation, so the prefix always holds even if the model ignores it. A
  live preview shows what the current branch would produce. The style config is
  structured per capability so future AI features (e.g. code review) can carry
  their own conventions.
- **AI features without an API key — use the AI CLI you already have**: a new
  "Installed AI CLI" provider in Settings → AI Assistant detects Claude Code,
  Codex CLI, Gemini CLI, OpenCode and Antigravity CLI (`agy`, model overrides
  like `gemini-3.1-pro-high`) on your machine and runs them locally for
  commit messages, diff explanations, conflict help and reviews. Requests go
  through the CLI's own login and quota — AngKorGit stores no key and sends
  nothing anywhere itself. Each request is a one-shot prompt executed in a
  neutral directory (Codex runs sandboxed read-only), with a timeout and
  ANSI-clean output parsing; an optional model override passes through to the
  CLI. Detection survives Finder-launched sessions (GUI apps don't inherit the
  shell PATH) via well-known install locations plus a login-shell fallback.

## [0.1.3] — 2026-08-09

### Fixed

- **Filtered graph no longer explodes lanes**: searching commits or filtering
  by author renders a clean flat results list — one aligned avatar column with
  ref badges inline — instead of dots drifting endlessly to the right over the
  commit messages (parents outside the filter used to open a new lane per
  commit that was never freed)
- **Commit dots can no longer paint over message text**: the graph gutter
  clips its contents and pins the node inside the visible area even on very
  wide graphs
- **First-lane avatars were clipped on their left edge**: the lane origin now
  leaves room for the full avatar circle
- **Relative times no longer wrap to two lines**: the time column fits the
  widest value ("11mo ago") on a single line
- **Website**: docs pages now emit their own meta description and a correct
  per-page canonical URL (previously every page canonicalized to the
  homepage); footer "Contributing" link no longer 404s; docs titles are
  sentence-cased

### Changed

- **Large diffs scroll smoothly** (huge SQL/data files): word-level diff
  degrades gracefully on very long line pairs instead of building an O(m×n)
  token table, syntax highlighting skips extremely long lines and caches
  per-line results, fewer offscreen rows are rendered, and diffs over 3000
  lines stay on the virtualized no-wrap path (the wrap toggle disables itself
  with an explanatory hint)
- **Website install section** reads the latest release version from GitHub at
  build time and the site redeploys automatically when a release is published
  — no more hardcoded version drifting stale

### Added

- **Marketing website** (`apps/website`, Astro 5): hero, features, screenshot
  gallery, performance, AI, install, and open-source sections with dark/light
  themes — deployed to GitHub Pages at `https://angkorgit.app/` (custom domain,
  root base path) with SEO meta, Open Graph, sitemap, and JSON-LD
  `SoftwareApplication` structured data
- **Docs on the website**: repo `docs/*.md` now render on-site at
  `https://angkorgit.app/docs/` (sidebar navigation, breadcrumbs, sitemap) —
  no more tab-switching to GitHub; the GitHub repo stays for source/releases
- **One-line terminal installs** on the website: copy-button quick-install
  commands per OS (dmg with `xattr -cr`, NSIS exe, AppImage)
- **Getting Started guide** (`docs/Getting-Started.md`): first-launch steps
  per platform, now linked from the website install section

### Fixed

- **OG image clipped at the right edge**: headline reduced to fit the 1200px
  canvas, and the `og:image` URL is cache-busted (`?v=3`) so messaging apps
  (Telegram/Slack) refetch the corrected preview

## [0.1.2] — 2026-08-05

### Added

- **Find in diff**: ⌘F over any diff (center panel and file history) — live
  match count, Enter/⇧Enter navigation with wraparound, case toggle,
  pixel-perfect highlights measured from the rendered text, and the view
  scrolls **both vertically and horizontally** to each match
- **12 popular editor themes**: VS Code Dark+/Light+, GitHub Dark/Light,
  One Dark Pro, Tokyo Night, Catppuccin Mocha/Latte, Dracula, Nord,
  Ayu Dark/Light — full surface + syntax palettes, picked from a swatch grid
  in Settings; the accent color works on every theme
- **Folder tree everywhere**: a persisted List/Tree toggle for the working
  copy _and_ commit file lists — collapsible folders with counts, deep
  single-child chains compressed into one row
- **Stash previews**: click a stash in the sidebar to see its message,
  author, and full file diffs before applying
- **Commit graph keyboard navigation**: ↑/↓ walk commits, Home/End jump to
  newest/oldest, selection auto-scrolls
- **Copy from diffs**: right-click offers Copy (selected text) and Copy line
  in every diff — commit and file-history diffs included
- **Diffs feel like a read-only editor**: click a pane to place a blinking
  caret, then ⌘A selects just that side (old or new) and ⌘C copies its full
  text — every line, correctly formatted, straight from the diff data.
  "Select all" also sits in the right-click menu
- **The living graph**: author avatars are the commit nodes (merges stay
  dots), and a BRANCH/TAG rail docks one pill per branch beside the graph —
  laptop/cloud icons for local/origin presence, ✓ on the checked-out branch,
  lane-colored connectors, hover to expand long names. Double-click a pill
  to checkout; right-click for checkout/merge/rebase/pull/push/copy

### Changed

- Working copy reordered: **Changes on top, Staged at the bottom** next to
  the commit box — staging moves files toward the commit
- Duplicate diff-view toggles removed from the inspector header

## [0.1.1] — 2026-08-04

### Added

- **Repository tabs**: a GitKraken-style strip above the toolbar — one tab per
  open project, click to switch, ✕/middle-click to close, ＋ to open another;
  tabs persist across restarts
- **Submodules, first-class**: right-click a submodule → **Open as repository**
  (full graph, history — double-click works too), **Update** (init + checkout
  the recorded commit, now authenticated through the full credential chain so
  private hosts work), Copy path
- **Remote management**: right-click a remote → Fetch, **Edit remote…**
  (rename + URL), **Remove remote…** (confirmed; the server is untouched)
- **Status bar**: current branch, commits to push/pull, working-copy state,
  a zoom picker (50–200%), and the app version doubling as a
  check-for-updates button
- **Minimap scrubbing**: drag the diff overview rail to scroll, like a
  scrollbar thumb

### Fixed

- Opening file history while a diff preview was open showed nothing until the
  diff was closed — it now takes over the center area
- Sidebar remote entries no longer wrap the raw URL (name + tooltip instead)
- Zoom honors exact levels (50–200%) instead of clamping to 60–160% and
  rounding to the nearest 10%

## [0.1.0] — 2026-08-04

The first release. 🏛️

### Repository & history

- Open, clone (with progress), init, and search recent repositories; instant repo switcher
- Virtualized commit graph (100k-commit repositories stay smooth) with search,
  author and branch filters, ref/tag/HEAD decorations, and merge topology
- **WIP row** pinned above the graph whenever the working tree has changes
- Live filesystem watcher — external edits and terminal commits appear within ~½s

### Committing & review

- Stage/unstage files, **individual hunks, and individual lines** (right-click
  a line in any diff view mode); discard file/line/all with verified outcomes
  (submodule-aware explanations, pair-aware line restore)
- Auto-growing commit box with 50/72 summary counter; hidden when the tree is clean
- Full-width diff view with **minimap**, previous/next-change navigation,
  inline & side-by-side, word-level diff, whole-file mode, image diffs —
  virtualized for any file size, editor-grade smooth scrolling and panning
- **File history**: ⌘K → "File history…" (or right-click a file) — docked
  commit list showing who changed the file and when, one-click diff switching,
  side panels auto-collapse for a full-width review
- **Built-in file editor**: right-click → Edit file, ⌘S saves in place

### Branching & operations

- Branch **folder tree** with right-click context menu: checkout, merge, rebase,
  **pull/push per branch** (fast-forward without checkout), create branch here,
  rename, delete
- **Drag a branch onto another** to merge or rebase
- Cherry-pick, revert (conflict-safe, merge-aware), reset (soft/mixed/hard)
- **Undo/redo (⌘Z/⌘⇧Z)** for commits, checkouts, merges, rebases, cherry-picks,
  resets, reverts and branch operations — with repo-moved and dirty-tree guards

### Conflicts

- Visual resolver: checkbox per side (keep both!), conflict-to-conflict
  navigation, and a fully **editable result pane** with marker guards

### Accounts & identity

- Multi-provider **hosting accounts** (GitHub, GitLab.com, self-hosted GitLab,
  Bitbucket) — tokens in the OS keychain, matched to remotes by host
- **Identity profiles** (work/personal) applied per-repository — immune to other
  tools rewriting the global gitconfig

### Experience

- ⌘K command palette, built-in PTY terminal, resizable panels, collapsible sidebar
- Dark/light themes + **5 accent colors**; UI zoom (⌘±); Gravatar author avatars
- Product-grade Settings window (navigation rail, titled sections)
- AI assistant with pluggable providers (OpenAI, Anthropic, Gemini, Ollama,
  LM Studio): commit messages, diff/conflict explanations, PR descriptions, reviews

[Unreleased]: https://github.com/noyobo/bayon/compare/v0.12.0...HEAD
[0.12.0]: https://github.com/cheat2001/angkorgit/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/cheat2001/angkorgit/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/cheat2001/angkorgit/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/cheat2001/angkorgit/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/cheat2001/angkorgit/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/cheat2001/angkorgit/compare/v0.6.6...v0.7.0
[0.6.6]: https://github.com/cheat2001/angkorgit/compare/v0.6.5...v0.6.6
[0.6.5]: https://github.com/cheat2001/angkorgit/compare/v0.6.4...v0.6.5
[0.6.4]: https://github.com/cheat2001/angkorgit/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/cheat2001/angkorgit/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/cheat2001/angkorgit/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/cheat2001/angkorgit/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/cheat2001/angkorgit/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/cheat2001/angkorgit/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/cheat2001/angkorgit/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/cheat2001/angkorgit/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/cheat2001/angkorgit/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/cheat2001/angkorgit/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/cheat2001/angkorgit/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/cheat2001/angkorgit/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/cheat2001/angkorgit/releases/tag/v0.1.0
