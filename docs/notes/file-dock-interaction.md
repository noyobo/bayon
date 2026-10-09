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
  picked -->|yes| lane{"Another branch?"}
  lane -->|yes| multi["Right floor: Multi-diff / middle collapsed"]
  lane -->|"no, including stash"| files{"This commit has files?"}
  files -->|no| nofiles["Middle has no row / right: No files"]
  files -->|yes| frow["Middle: one row selected"]
  frow --> diff["Right floor: this file's Diff"]
  diff --> layer{"Open Blame or File history?"}
  layer -->|yes| over["Right: the same file"]
  over -->|"Back or Esc"| diff
```

Multi-diff has no close. Esc stops on it. Leaving it means changing the left selection: pick a commit on the current branch and the right column becomes that commit's single-file Diff; switch to Working copy and the right column follows the selected change.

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

`DiffViewPurpose` is independent of the inline/split layout. `working` belongs to working-copy files: change bars and hunk staging are shown, and split gutters face the center. `review` belongs to commits, ranges, file history and multi-diff: bars are absent and each gutter is on the left of its code. DiffViewer defaults to review; DiffPanel opts into working only for a working-copy target. Ignore-whitespace status is always visible while enabled. Staging warnings appear only in working views.

Reading positions use a code-line anchor and an offset within that line, rather than a pixel fraction of the whole file. A removed/hidden line uses the nearest available line on the same side. Geometry changes restore the anchor; an ordinary repaint must not undo an intentional jump. Session caches hold at most 100 entries per family and are scoped by repository, file and revision. File history also remembers its selected revision and the loaded page depth. New commits in multi-diff reset folds; toggling whitespace in the same commit keeps them.

Click the Multi-diff file readout to search paths, including renamed paths, and choose with arrows and Enter. A separate Change stepper and N/P walk the changed blocks across files. Binary and image files have no text-change targets. Brackets still step through files. First/last change stops at the boundary.

## Regression walkthrough

Use `bun run dev` for manual demo checks; automated browser checks use a production build. Open bayon → History → the feature/lanes side-branch tip for multi-diff.

| Check | Steps and expected result |
| --- | --- |
| Reading anchor | Scroll partway through reviewRows.ts, note a visible code line, then toggle inline/split, wrap, whole file and ignore whitespace. Stay near that line; whitespace-hidden lines fall back to a nearby line. Fold another file and toggle whitespace: folds remain. |
| File picker | Click File X of Y, search a path, press arrows and Enter. The picked file expands and its title aligns at the top. Search an unknown path: show an empty result; Escape dismisses and returns focus. |
| Change navigation | From the top press N repeatedly, then P. Traverse blocks and cross file boundaries; active file/readout follows. Buttons stop at the first/last change. Brackets still step files; typing N/P in the picker must type text. |
| Reading options | Enable Ignore whitespace. Keep a visible Whitespace hidden badge after closing the menu. Review menus omit the staging warning; working-copy menus include it. |
| View round trips | Scroll a Diff, open History, select an older revision and scroll, then return to Diff. Restore the original reading line. Reopen History: restore the selected revision and positions. Repeat a Blame round trip on a long file. Another repository or revision has its own state. |
| Purpose | Inspect a working-copy text file in split mode: inner gutters, change bar and hunk checks remain. Inspect a commit, range, history and multi-diff: no change bar, gutters on each side's left. Stage/unstage a hunk in working mode; enable whitespace filtering and verify those actions are unavailable. |

## View module ownership

- `features/file-view/fileViewContext.ts` owns working/review purpose and session identity (repository, view, file, revisions, staging area and optional scroll pane). `DiffViewer` and `DiffOptionsToolbar` consume the same context; layout is a separate preference.
- `features/file-view/viewSession.ts` owns bounded session storage. Diff anchors, horizontal pan, History selection and ordinary scroll positions each keep their own cache, capped at 100 entries. `useViewScrollPosition.ts` restores ordinary scroll panes after their content is ready; diff anchors remain in `diffReadingPosition.ts` because they depend on diff row geometry.
- `DiffPanel`, `FileHistoryPanel` and `BlamePanel` own their data requests and view-specific actions. They share context and reading sessions without sharing working-copy editing state.
- `MultiDiffPanel` owns commit loading and toolbar composition. `MultiDiffFile` owns each file's lazy document, header and diff rendering; the document remains mounted when folded. `useMultiDiffNavigation` owns folding, file/change navigation, shortcuts and shared viewport geometry. `multiDiffScroll.ts` contains the pure stack calculations.

For regression, use the table above and check working-copy hunk staging, review gutters, multi-file collapse/expand and N/P navigation, and returning from History/Blame to the same reading position.
