# File dock interaction

[中文](./file-dock-interaction-zh.md)

Status: settled 2026-09-23. Local reference, not a product-site page.

The left column owns the row. The right column is that row. It cannot be dismissed on its own.

## Working copy

The left column is the changed files. A file in the list means one row is selected, and the right column is that row.

```mermaid
flowchart TD
  list["Left: changed files"]
  list --> any{"Any files?"}
  any -->|no| empty["Right: No changes"]
  any -->|yes| row["One row selected"]
  row --> diff["Right floor: this file's Diff"]
  diff --> layer{"Open Blame or File history?"}
  layer -->|yes| over["Right: the same file"]
  over -->|"Back or Esc"| diff
```

Diff has no close. Esc stops on Diff. Blame and File history are a layer on this row; leaving them returns to the same file's Diff.

A path is one row. Staged is that row's checkbox. The diff is one scroll: each hunk's check is staged, with no staged group. After paint, a check does not move the view ([ADR-0027](../adr/0027-staged-is-a-check-not-a-group.md)).

## History

The left column is commits on the graph. A commit on the current branch also has a file column. A commit on another branch is Multi-diff, and that file column stays collapsed.

```mermaid
flowchart TD
  graph["Left: a commit on the graph"]
  graph --> picked{"A commit selected?"}
  picked -->|no| none["Middle and right: No commit selected"]
  picked -->|yes| lane{"All-files preference and not a stash?"}
  lane -->|yes| multi["Right floor: Multi-diff / middle collapsed"]
  lane -->|"no, including stash"| files{"This commit has files?"}
  files -->|no| nofiles["Middle has no row / right: No files"]
  files -->|yes| frow["Middle: one row selected"]
  frow --> diff["Right floor: this file's Diff"]
  diff --> layer{"Open Blame or File history?"}
  layer -->|yes| over["Right: the same file"]
  over -->|"Back or Esc"| diff
```

Multi-diff has no close button; Esc stops on it. Switching to One file restores the commit files column and opens the current file in Diff. All-files scope follows commit selection on any branch; Working copy uses its selected change. Returning to All files restores the file-relative reading position and collapsed cards.

## One file, three poses

Inside the dock, one file is only Diff, Blame, or File history. Diff is the floor. Blame and File history sit on that file. Leaving them returns to that file's Diff. They do not stack on each other: File history opened from Blame still returns to Diff.

The dock may be empty only when there is nothing to show: Working copy has no files, or History has no commit or an empty commit.

```mermaid
flowchart TD
  subgraph dock [FileDock]
    diff["Diff floor"]
    blame[Blame]
    history[FileHistory]
  end
  subgraph enter [Enter]
    diffBar[DiffToolbar]
    blameBar[BlameToolbar]
    menus[ContextMenu]
    palette[CommandPalette]
  end

  diffBar --> blame
  diffBar --> history
  blameBar --> history
  menus --> blame
  menus --> history
  palette --> blame
  palette --> history
  blame -->|"Back or Esc"| diff
  history -->|"Back or Esc"| diff
```

## Esc peels what is not the row

These covers are not the left column's content. Esc removes one layer. The floor underneath stays: Diff, or Multi-diff.

```mermaid
flowchart TD
  esc[Esc]
  esc --> conflict{"Conflict resolver?"}
  conflict -->|yes| stay["Stop"]
  conflict -->|no| term{"Terminal?"}
  term -->|yes| closeTerm["Close terminal"]
  term -->|no| editor{"Editor?"}
  editor -->|yes| closeEd["Close editor"]
  editor -->|no| range{"Range diff over the graph?"}
  range -->|yes| closeRange["Close Range diff"]
  range -->|no| browser{"Browser over the right column?"}
  browser -->|yes| closeBrowser["Close Browser"]
  browser -->|no| floor["Stop on the floor: Diff or Multi-diff"]
```

Multi-diff and Browser replace the dock. Range diff and the in-app editor cover the middle. The terminal sits below. The conflict resolver is fullscreen.

Multi-diff hides the change-bar column and its background in inline and split views, including wrapped and whole-file diffs. In split view, each side keeps its line numbers on its own left edge. Line numbers and added/deleted line colors remain; working-copy diffs retain change bars and staging controls.

## Working and review purposes

`DiffViewPurpose` is independent of the inline/split layout. `working` belongs to working-copy files: change bars and hunk staging are shown, and split gutters face the center. `review` belongs to commits, ranges, file history and multi-diff: bars are absent and each gutter is on the left of its code. DiffViewer defaults to review; DiffPanel opts into working only for a working-copy target. Ignore-whitespace status stays in the options menu and its description, without a separate toolbar badge that moves neighbouring controls. Staging warnings appear only in working views.

Reading positions use a code-line anchor and an offset within that line, rather than a pixel fraction of the whole file. A removed/hidden line uses the nearest available line on the same side. Geometry changes restore the anchor; an ordinary repaint must not undo an intentional jump. Session caches hold at most 100 entries per family and are scoped by repository, file and revision. File history also remembers its selected revision and the loaded page depth. New commits in multi-diff reset folds; toggling whitespace in the same commit keeps them.

Click the Multi-diff file readout to search paths, including renamed paths, and choose with arrows and Enter. A separate Change stepper and N/P walk the changed blocks across files. Binary and image files have no text-change targets. Brackets still step through files. First/last change stops at the boundary.

## Regression walkthrough

Use `bun run dev` for manual demo checks; automated browser checks use a production build. Open bayon → History → the feature/lanes side-branch tip for multi-diff.

| Check | Steps and expected result |
| --- | --- |
| Reading anchor | Scroll partway through reviewRows.ts, note a visible code line, then toggle inline/split, wrap, whole file and ignore whitespace. Stay near that line; whitespace-hidden lines fall back to a nearby line. Fold another file and toggle whitespace: folds remain. |
| File picker | Click File X of Y, search a path, press arrows and Enter. The picked file expands and its title aligns at the top. Search an unknown path: show an empty result; Escape dismisses and returns focus. |
| Change navigation | From the top press N repeatedly, then P. Traverse blocks and cross file boundaries; active file/readout follows. Buttons stop at the first/last change. Brackets still step files; typing N/P in the picker must type text. |
| Reading options | Enable Ignore whitespace. The options description includes Whitespace hidden; no standalone badge appears and neighbouring controls stay in place. Review menus omit the staging warning; working-copy menus include it. |
| View round trips | Scroll a Diff, open History, select an older revision and scroll, then return to Diff. Restore the original reading line. Reopen History: restore the selected revision and positions. Repeat a Blame round trip on a long file. Another repository or revision has its own state. |
| Purpose | Inspect a working-copy text file in split mode: inner gutters, change bar and hunk checks remain. Inspect a commit, range, history and multi-diff: no change bar, gutters on each side's left. Stage/unstage a hunk in working mode; enable whitespace filtering and verify those actions are unavailable. |

## View module ownership

- `features/file-view/fileViewContext.ts` owns working/review purpose and session identity (repository, view, file, revisions, staging area and optional scroll pane). `DiffViewer` and `DiffOptionsToolbar` consume the same context; layout is a separate preference.
- `features/file-view/viewSession.ts` owns bounded session storage. Diff anchors, horizontal pan, History selection and ordinary scroll positions each keep their own cache, capped at 100 entries. `useViewScrollPosition.ts` restores ordinary scroll panes after their content is ready; diff anchors remain in `diffReadingPosition.ts` because they depend on diff row geometry.
- `DiffPanel`, `FileHistoryPanel` and `BlamePanel` own their data requests and view-specific actions. They share context and reading sessions without sharing working-copy editing state.
- `MultiDiffPanel` owns commit loading and toolbar composition. `MultiDiffFile` owns each file's lazy document, header and diff rendering; the document remains mounted when folded. `useMultiDiffNavigation` owns folding, file/change navigation, shortcuts and shared viewport geometry. `multiDiffScroll.ts` contains the pure stack calculations.

For regression, use the table above and check working-copy hunk staging, review gutters, multi-file collapse/expand and N/P navigation, and returning from History/Blame to the same reading position.

## File-view visual and interaction regression

`FileViewIdentity` shares the path and optional revision chrome without repeating view names. Working-copy headers show only the file identity; existing file and hunk checkboxes communicate inclusion state without extra comparison labels. History shows the selected short hash; its tooltip describes first-parent → selected commit (Empty tree for a root commit). Blame keeps its existing revision badge. The icon-only View options button describes the mode and enabled options in its tooltip and menu. Change navigation uses the shared Stepper in Diff, History and MultiDiff; an em dash means no change has been visited yet.

Identity and actions wrap as groups at narrow widths. The path has a token-backed minimum reading width. Directory text stays faint even on selected rows; filenames use the primary text role. History selection uses the selected-list plate and keyboard focus has an inset ring. Checkbox pointer targets extend beyond their visual boxes; Stepper arrows have larger hit areas.

| Check | Expected result |
| --- | --- |
| Open a partially staged file, then a staged-only file | The header keeps the file path without an extra working-copy comparison label. File and hunk checkboxes still work in both layouts. |
| Open History, choose a different commit, press N/P | Short hash and comparison tooltip update; Change readout follows navigation and stops at both ends. Review bars stay hidden and split gutters stay left. |
| Drag the History separator, return to Diff and reopen History | Width is restored; double-click resets to 288px subject to pane minimums. Arrow keys on the separator resize it. |
| Toggle Whole file, whitespace and wrapping | The options button stays icon-only; its tooltip and menu describe the mode and enabled options. Wrapping unavailable is described for large files; staging warning remains working-only. |
| View a conflicted working copy | Disabled Commit shows a conflict or sequencer blocker nearby. The existing operation banner owns Resolve conflicts. Routine missing-file/message reasons appear only in the button tooltip. |
| Use a 900px window and compare light/dark themes | File identity stays visible; statistics/actions wrap together. Selected rows and keyboard focus remain distinct. |
| Open a side-lane commit, collapse/expand and use bracket/N/P keys | File and change readouts remain coherent; review bars and inner gutters stay absent. |

Commit review offers One file / All files as a segmented icon group when more than one file changed. Inline / Side-by-side uses the same chrome. The scope is a global persisted preference (default: one file), shared across commits and branches; switching keeps the current file, restores the previous file-relative stack position when returning to that file, and retains collapsed files. Working copy, range and stash views do not offer the scope switch.

Regression: switch a multi-file commit to one file, navigate with brackets, then return to all files and check the active file. Toggle inline/split and verify the selected segment and review gutters. Return to the same stack after switching without changing files and verify its scroll offset. A one-file commit should have no scope group.

`FileViewHeader` shares the file identity, metadata, inclusion control, History, Blame, and editor actions across single-file and multi-file diffs, File History, and Blame. Its context menu reuses `FileActionsMenu` for relative/absolute path copy and file operations; Shift+F10 opens it from a focused header control. History and Blame omit their own action from the icon group. Card collapse is a separate button, so file actions never fold the card. Follow views temporarily replace the multi-file stack without changing the all-files preference; Back restores its file-relative scroll position and collapsed cards.

In multi-file mode, the toolbar short hash opens `CommitDetailsPopover`: title/body, author/time, and full hash copy. It loads on demand, closes on outside click or Esc, and resets when repository or commit changes. Message rendering reuses `IssueText` and `CommitBody` from Inspector.

Shared reading fragments: `DiffFileMetadata` keeps size/text statistics consistent in Diff and History; `DiffLineCopyItems` owns Copy/Copy line/Select all, with staging kept in Diff. Multi-file mode uses one position-saving path for both single-file switching and follow views. Restore locates a card without unfolding it; explicit file navigation still unfolds its target.
