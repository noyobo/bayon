# Git client

The desktop app's language for **surfaces** (where the user stands), **panels** (what they open and dismiss), and **operations** (what they do to a Repository). Folder names under `features/` are not terms.

⌘1–9 switch Repository tabs, never Changes / History. Those two views exist only inside the **Preview** workspace layout (ADR 0024). See [#132](https://github.com/noyobo/bayon/issues/132).

## Surfaces

**Preview layout**:
StatusBar second mode: left **Changes** / **History** tabs (GitHub Desktop sidebar pattern). **Changes** is two columns — Working copy | File view (WIP lives here). **History** is the existing three columns — Graph (no WIP row) | Inspector | File view. Entering the layout always lands on Changes.
_Avoid_: treating Changes/History as global surfaces outside Preview layout; mapping ⌘1/⌘2 to those tabs; showing the Graph WIP row in Preview layout

**Changes** (Preview layout only):
The Changes tab: Working copy beside the File view. Graph is not shown. This is where uncommitted work lives instead of a Graph WIP row.
_Avoid_: History three-column content on this tab

**History** (Preview layout only):
The History tab: CommitGraph with Inspector and File view (same islands as Standard). No WIP row — switch to Changes for working copy. Opt-in from Changes.
_Avoid_: flat commit list without Graph; opening History on cold start; Graph WIP row

**Tip Frame**:
The host-injected first paint: Rust writes `__BAYON_BOOT__` (HEAD tip for the stamped workspace tab) before the bundle runs. The stamp is tip identity — hydrate opens `boot.path` without re-deriving the path in JS. The stamp carries the tabs Rust used so zustand can seed the same list. Missing stamp waits for the normal open.
_Avoid_: dual path policy (`startupRepositoryPath` vs stamp), opaque `#root` covering `#boot-shell`, early `window.show()` before tip shell, native island drawing on the window, invented WIP not on the stamp, covering an on-screen tip with a logo veil

**Startup open**:
Finish-open after Tip Frame. The tip path starts `open` immediately; recents and CLI discovery run in parallel. CLI open wins only when it names a different path. No stamp → `startupRepositoryPath`.
_Avoid_: waiting on recents before finishing the tip open

**First file open**:
One decision for opening the first listed file when Tip Frame's subject is ready and the File dock is empty. Working Copy and Commit details share it; each still runs the open. Waits while the repo is provisional.
_Avoid_: two prose-only `wantFirstFile` contracts

**Graph tip paint**:
The CommitGraph surface on the Tip Frame boot path. It paints the tip / list row and virtualizer without parsing Find, commit hover cards, reorder ghost, or network/confirm ops until idle prefetch or the first interaction.
_Avoid_: loading Find or Hover for the first HEAD row

**Graph**:
The commit history drawn as a compact multi-lane graph. **Scope** picks the refs the walk starts from: Current branch (the checked-out branch, its upstream, and its base — the default), All branches, or one or more picked branches. Current branch and All branches are mutually exclusive. Graph actions leads with those checkboxes (each with a hint), then a branch filter and a scrolling multi-select list. Incoming changes is on by default; turning it off makes Current branch match `git log --oneline --decorate --graph` (that branch only). That choice is remembered per repository beside the scope, and stays put when the scope is All branches or picked refs. It is a ⌘K picker, remembered per repository; only a non-default scope shows a chip in the Graph header. Lane 0 is held for HEAD, so the checked-out branch is always the leftmost line. Branch tips show end-of-row chips in their lane color (remote filled, local outlined); click compares that tip to HEAD. Side-lane commits open MultiDiff in the File dock; the current branch keeps Inspector → Diff. Tag chips follow the accent. Message text starts just after each row's node (Cursor wrap), with muted author and date. Find never changes the walk. In Preview layout, Graph lives under the History tab.
_Avoid_: commit list（提交列表）, CommitGraph, calling Graph the Changes tab

**Working copy**:
The Inspector's uncommitted side: Conflicts, Changes, and the commit box. One path is one row. The row's checkbox is a session commit choice: included, excluded, or partial. It does not change Git's index. The diff compares HEAD with the complete worktree; line and hunk checks edit the same choice. Commit/amend rebuild the index from those choices. Changing whitespace filtering clears partial choices and keeps whole-file choices. After that paint, a check does not move the view (ADR-0027). In Preview layout this is the Changes tab body.
_Avoid_: a Staged section, a second row for the staged side, a staged / unstaged diff switch, status（状态）, WorkingCopyPanel, calling Working copy the History tab

**Working copy selection**:
The chosen Changes paths and one primary path. The checkbox lives on the file. The primary is the row the File dock follows; the set may be wider. Folded rows stay chosen; a path that left the working copy does not.
_Avoid_: Inspector file list, File dock, rebuilding the set from the dock cursor, a staged bit on the row

**Inspector**:
The Working copy / Commit details region. In Standard it sits between Graph and the File dock; in Preview Changes it is the sole left column, in Preview History it sits beside Graph.
_Avoid_: right panel（右侧面板）, details pane（详情栏）

**File view**:
The family of looking at one selected file: Diff, Preview, Blame, and File history. It docks on the right; the Inspector stays. Path follows the Inspector's current file; while the Files keyboard cursor is moving it may still show the previous file.
_Avoid_: center view（中间视图）, file preview（口头）, Blame target（一份独立的 file+rev）

**Preview**:
A File view that renders the selected file instead of diffing it: a Markdown document, or an HTML page served over the in-app protocol with its relative assets. It reads the revision the Diff is on; a file deleted at that revision renders its last version, marked `D deleted` beside the path. Which extensions can preview, and which kind opens by default, live in `previewKindFor` / `defaultFileViewKind`.
_Avoid_: rendered view（渲染视图）, HTML viewer, opening a page in a browser tab

**Diff**:
A File view: a comparison of the selected file. A large text Diff paints immediately; each line is windowed to the viewport. File history uses that same Diff.
_Avoid_: DiffPanel, center view（中间视图）

**Diff document**:
The load + file text + Expand session for one Diff target. Keeps the previous FileDiff on screen until the next arrives; Expand only uses text that matches the painted Diff. Working copy commit selection uses one HEAD-to-worktree diff. Legacy staged/unstaged consumers may still expose both sides; Expand stays on the side that owns the Hunk. Retained paint cannot supply selection coordinates until its request key matches the current request. A MultiDiff file brings its own FileDiff. Text for that file waits until the first Expand, or until Whole file is on and that section is open.
_Avoid_: a second Expand session beside it, fetching that file's diff again, clearing fileText to remount

**Diff paint**:
What one frame paints: the resolved FileDiff, its Expand chrome, and mixed Hunk origins. `diffPaint.ts` assembles it from the Diff document so panels never fork on lineCount vs combined gaps. DiffPanel and File history both go through it.
_Avoid_: canExpand flags, paintGaps / paintLineCount pairs at call sites

**Expand chrome**:
The gaps + EOF bit a paint hands FlatDiff (`ExpandChrome`). One shape for single-side and mixed working copy; mixed rows carry the side that owns the Hunk.
_Avoid_: passing newLineCount and gaps side by side

**FlatDiff**:
The ordered row list for one Diff paint — Hunk headers, Expand gaps, lines / pairs, and EOF. Lives in `flatDiff.ts`. DiffPanel builds it once per paint; virtual list, Diff Minimap / N/P, and find scroll take those rows. Fractions use row height so Expand and EOF count. Wrap uses those same rows; the virtualizer measures the wrapped height.
_Avoid_: logicalRows, separate minimap walk, re-flattening per consumer

**Virtual paint**:
The windowed Diff painter (`VirtualInlineDiff` / `VirtualSplitDiff`). Keeps its instance across file and Hunk updates and owns first-row hairline flush; takes FlatDiff rows from the paint seam and falls back to flattening only when none arrive. Virtualizer / pan plumbing sits in `diffVirtual.ts`, text measuring in `diffMeasure.ts`, find highlight boxes in `diffMarks.tsx`.
_Avoid_: content-based painter remount keys, item.index === 0 at call sites

**Diff chrome**:
The painted bars on a Diff that are not code: Expand controls, Hunk header / unmodified / EOF spans, and the change-bar column. Virtual paint and wrap both use it. Wrap does not use FlatDiff.
_Avoid_: painting those bars separately in each painter

**Change bar**:
Which rows the change-bar column covers, and which row of each run shows the stage check. Inline is consecutive changed lines; split is the taller side of a dirty pair run. Virtual paint passes row heights; wrap passes unit height and reads the same blocks.
_Avoid_: each painter finding the first changed line itself

**Subject follow**:
Delayed Inspector / File view after a list cursor moves (ADR-0008). Graph highlight (`selectedOid`) updates immediately; `inspectorSubject` and the File view trail after idle (or now on click / edge row). Graph selection writes only through `select` / `setSelection` — `seedGraphTip` included (ADR-0025). Each list cursor owns a follower instance; the idle policy lives in one module. The Graph store keeps the fields; Subject follow owns the write path (MultiDiff sync + trail).
_Avoid_: `setState({ selectedOid })` in Graph UI, a single global timer for every list

**File dock**:
The File view surface plus the Inspector list cursor for the same path. Opening or closing Diff / Blame / File history updates both together.
_Avoid_: updating list cursor and File view through separate one-off paths for the same open/close

**Inspector file list**:
The file list inside the Inspector, one for Working copy and one for Commit details, with a single outline cursor: a folder, a change group, or a file. Tree and Group by change are modes of this list, not separate lists.
_Avoid_: Working copy selection, File dock, First file open

**Graph scope**:
Which refs the Graph walk starts from, remembered per Repository, plus whether Current branch includes incoming changes. Incoming sits beside the scope kind, so it survives a switch to All branches or picked refs. One fact — not mirrored into UI chrome prefs.
_Avoid_: reading scope or incoming from the UI store, folding incoming into the Current branch kind

**Panel host**:
How Panels open. Kind-based chrome dialogs (`dialog`: Settings, clone, rebase, …) and ask/settle prompts (confirm, branch switch, …) are two adapters behind the same Panel idea. Prefer the existing adapter that matches the interaction; do not invent a third.
_Avoid_: putting a confirm-style ask into the chrome dialog slot, or a Settings-style panel into a prompt store

**Repo session**:
Opening or finishing a Tip Frame boot for one Repository: tabs, provisional clear, Graph home / rescope.
_Avoid_: embedding tab / home-select policy inside raw open callers

**Focus request**:
A seq bump asking a pane to take DOM focus once (ADR-0015). Consume advances the mark; DOM focus stays out of stores.
_Avoid_: storing which element is focused in a store

**Inspector subject**:
What the Inspector column shows, named rather than inferred: working copy, a commit, a stash, or nothing (ADR-0025). `showsWorkingCopy(surface)` is the only place a surface decides what an empty selection means: Changes is the working copy, History is not. Changes mounts `WorkingCopyPane` by name, so no subject reaches that column. The Graph has no WIP row (ADR-0026).
_Avoid_: `inspectorOid == null` as "the working copy", a layout check at each reader, one `Inspector` routing all three slots

**Blame**:
A File view: line authorship of the selected file at the Inspector's current subject — the Working copy, or a commit. A large file paints immediately, windowed the same way as Diff.
_Avoid_: Blame panel（当指一块独立工作面）, Blame target（一份独立的 file+rev）, 注解, 追溯（口头）

**Hunk**:
One `@@` region of a Diff: the changed lines plus whatever context is currently visible.
_Avoid_: chunk, change, 片段（口头）

**Range diff**:
A Diff between two commits, from a Graph multi-select or from Preview diff on a pull request. Not a File view: the subject is the two commits, not the Inspector's current file.
_Avoid_: Preview Pull Request（作为独立工作面）, PR 预览（当指一块新界面）

**MultiDiff**:
A File-dock view of one commit: every changed file's Diff stacked. Opens when selecting a side-lane (other-branch) Graph commit. Both layouts drop the Inspector column (Graph | File dock). The toolbar is tools only, same as Diff — no commit hash, summary, or a second copy of the current file. The highlighted section is the selection. `[` / `]` step files and flash the header. Side-by-side uses the same Diff setting; each file and the whole stack can collapse. The current branch keeps Inspector → single-file Diff.
_Avoid_: multi-file DiffPanel, commit Diff editor（口头）

**Conflict resolver**:
A full-window editor for one conflicted file, with sides A, B, and Result.
_Avoid_: merge-tool overlay（合并工具浮层）, conflict dialog（冲突对话框）

**File history**:
A File view: the commits that touched one file. Esc returns to Diff of the same path. Leaving it via Open commit selects that commit on the Graph with all of its files in the Inspector.
_Avoid_: Blame（那是选中文件的看法，不是这段历史）

**Repo switcher**:
The toolbar control that shows the current Repository, Worktree, Branch, and Profile together.
_Avoid_: repository dropdown（仓库下拉 — Desktop 的单仓切换）, 顶栏三件套（口头说法，不是术语）

**Repository tab**:
One open working tree in the tab strip. A linked Worktree is its own tab.
_Avoid_: window（窗口）, session（会话）, 仓库列表（Desktop ⌘T）

**Welcome**:
The no-repository screen: recents, Open, Clone. Not a Repository tab.
_Avoid_: start page（启动页）, home（首页）, Recent repositories（那是 ⌘O 面板）

## Panels

A **Panel** is a transient overlay you open and dismiss. A Surface stays in the layout.
_Avoid_: surface（工作面）, dialog（当统称这类入口时用 Panel）, 弹窗（口头说法）

**Command palette**:
The ⌘K list of operations. Branch commands sit in the **Branches manager** group (switch, create, rename, delete, graph filter, merge / squash / rebase, compare, preview PR, discard). Other ops stay under Actions. Pickers still need a second step after you choose the command.
_Avoid_: Go to Panel（面板索引）, Actions（那是组名，不是这块面板）

**Go to Panel**:
The ⌘⇧? index of Panels only — Settings, Switch branch, Manage tags / stashes / worktrees, Recent repositories, and the rest.
_Avoid_: Command palette（命令面板）, 快捷键帮助

**Settings**:
The Panel of app-wide preferences. A Filter field narrows its options; Enter lands on the first match.
_Avoid_: preferences, options, Find（那是 Graph / Diff）, Settings search（口头可以，术语是 Filter）

**Recent repositories**:
The ⌘O Panel of recents. While it is open, ⌘1–9 pick a row; after it closes they switch Repository tabs again.
_Avoid_: Open（打开文件选择器）, Welcome（欢迎页也列出最近仓库，但不是这块面板）, 最近项目

**Switch branch**:
The ⌘B / ⌘K Panel of branches (current first, then locals, remotes, pull requests). One list, Enter checks out. Create branch… is ⌘K / ⌘⇧N, not in this list. Show on graph, Merge, Squash and merge, Rebase, and Compare to branch are ⌘K pickers. Rename, Discard all, Update from main/master, Compare on remote, and Preview pull request are ⌘K commands (same as the native Branch menu).
The toolbar chip next to the repository name opens a **dropdown of the same list** — that dropdown is only from the chip, not from ⌘B.
_Avoid_: Branches list（分支列表）

**Manage tags**:
The Palette of tags: filter, enter a row for push / checkout detached / delete.

**Manage stashes**:
The Palette of stashes: show on graph, apply, pop, drop. ⌘K still pops the latest stash.

**Manage worktrees**:
The Palette of worktrees: switch, reveal, remove, prune. ⌘K still has a switch group.

## Layout

Graph | Inspector | File dock (**Standard**), or **Preview** (Changes = Working copy | File dock; History = Graph | Inspector | File dock, no Graph WIP — ADR 0024). Diff, Blame, and File history stay in the right dock. Switch layouts from the StatusBar (`Columns3` / `PanelLeft`). Browse refs from Switch branch, Manage tags, Manage stashes, and Manage worktrees — not a fourth column.
_Avoid_: Preview diff（预览 diff — 那是操作）, Preview PR, 预览模式（当指 PR 预览）

**Island**:
A stable spatial keyboard scope. It does not draw its own active frame; the active Island item
identifies the current scope. The five names are **Toolbar island**, **Graph island**,
**Inspector island**, **File-view island**, and **Terminal island**. An Island is the place that
hosts a Surface; its name does not change when its content changes. Working copy and Commit details
are therefore Surfaces in the Inspector island, never Island names.
_Avoid_: Working copy island, Commit details island, pane（当指键盘作用域）

**Island item**:
One atomic action inside an Island, such as a button, search field, or checkbox. Direction keys move
spatially between Island items.
_Avoid_: focusable（实现术语）, control（当需要表达岛屿导航单位时）

**Composite**:
One Island item with its own internal cursor and an owned direction axis. A vertical list owns
up/down, a horizontal tab strip owns left/right, and an editor or terminal owns both while being
used. At its cursor boundary—or on an axis it does not own—the Composite returns direction
navigation to its Island.
_Avoid_: list item（那是 Composite 内的一行）, nested island

## Chrome

**Editable focus**:
The active treatment for editable Island items: a highlighted border plus a soft outer halo.
A standalone field owns its frame; a compound editor uses one `EditableShell` around all nested
fields.
_Avoid_: input ring（当复合编辑器的外壳才是 active item）, focus-within classes in feature code

**Theme registry**:
The design-system contract that owns theme identity, palette, light/dark pairing, swatches, semantic
role derivation, and generated CSS.
_Avoid_: theme list（仅指设置页显示的数据）, themes.css（生成产物，不是主题定义）

**File type icon**:
The glyph for what kind of file a path is, keyed by the current path's filename. It sits next to the path on a File view, and on file lists in the Working copy, Commit details, Range diff, and Conflict resolver. It does not replace the Surface's own icon.
_Avoid_: language icon（那是高亮的 languageOf）, editor icon（那是 External Editor）, folder icon（目录仍是 lucide Folder）, vscode-icons, file preview icon

## Operations

**Find**:
Stepping through matches without changing the set: commits on the Graph, or text in a Diff.
_Avoid_: filter（筛选）, search（搜索）

**Filter**:
Hiding non-matches in place: Graph refs, file paths, or Settings options. The underlying set is unchanged.
_Avoid_: find（查找）, search（当指 Find）

**Discard**:
Putting a path back to HEAD, whether the change is unstaged or staged. Not Unstage, not Drop.
_Avoid_: revert（回滚提交）, restore（恢复）, 还原, 撤销（那是 Undo）

**Apply** (stash files):
Writing chosen paths from a Stash into the working copy, leaving the Stash in place.
_Avoid_: restore（恢复）, pop（弹出）, 还原

**Pop**:
Applying the latest Stash and dropping it.
_Avoid_: Apply（应用文件并留下 Stash）, 恢复

**Checkout** (remote):
Making a local branch match a remote-tracking branch: create and track if missing, fast-forward if behind, leave alone if diverged.
_Avoid_: pull（拉取）, Update from default branch（从默认分支更新）

**Reset branch to remote**:
Hard-resetting a diverged local branch onto its remote chip. Offered only when the local is ahead.
_Avoid_: checkout（检出）, 重置（口头过宽）

**Fetch**:
Downloading from a Remote without moving HEAD. Not Pull, not Sync.
_Avoid_: Sync（同步）, Pull（拉取）, 刷新（那是 Refresh）

**Pull**:
Fetching, then integrating the current branch with its upstream.
_Avoid_: Fetch（获取）, Sync（同步）

**Push** (from tip):
Publishing a local branch whose tip is the selected commit, via that branch's upstream Remote.
_Avoid_: Sync（同步）

**Unpushed**:
A commit reachable from HEAD that is not on the branch's upstream tip — or, when the branch has no upstream but the repo has remotes, not on any remote-tracking tip. The Graph marks each one with ↑.
_Avoid_: unpublished（那是分支没有 upstream 的状态文案）, ahead（那是计数）, 没提交（那是 Working copy 未 commit）

**Expand**:
Growing a Hunk by a block of unchanged lines above or below it. Not showing the whole file. Binary and oversized files have no text to splice, so they get neither Expand nor Show whole file.
_Avoid_: Show whole file（整文件）, unfold, 展开全部

**Show whole file**:
Replacing trimmed Hunks with the entire file in the Diff, then back to those original Hunks.
_Avoid_: Expand（那是按方向长一块）, 展开全部（口头时容易和 Expand 混）

**Preview diff**:
Opening a Range diff of the current branch against the pull-request base, from the create-PR Panel. Same surface as a Graph multi-select Range diff.
_Avoid_: Preview（预览布局）, Preview Pull Request（作为另一块产品）, 预览 PR（当指独立功能）

**View on remote**:
Opening the current branch (or the repository root if detached) in the Forge's browser page. Menu id may say forge; the label is View on Remote.
_Avoid_: View on Forge（在 Forge 上查看 — 不是按钮文案）

**Open commit**:
Leaving File history and selecting that commit on the Graph, with all of its files in the Inspector.
_Avoid_: Open in browser（在浏览器中打开）

**Open submodule**:
Opening a submodule path as its own Repository tab.
_Avoid_: Open in editor（在编辑器中打开）

**Amend**:
Replacing the last commit from the Working copy, instead of creating a new one.
_Avoid_: Undo（撤销）, 修改提交（过宽）

**Reorder mode**:
A session switch on the Graph (Hand). Dragging uses a Desktop-style floating card (stacked when multi-selected): drop on a commit opens a squash message dialog; drop on the row edge reorders. Interactive rebase stays for right-click plan editing.
_Avoid_: drag mode（拖动模式）, History reorder（Desktop 的叫法）, 默认可拖

**Fetch and clear local branches**:
Fetch, then delete local branches whose upstream on that Remote is gone. Default Fetch does not do this.
_Avoid_: Fetch（获取 — 默认 Fetch 不清分支）, 清理分支（过宽）
