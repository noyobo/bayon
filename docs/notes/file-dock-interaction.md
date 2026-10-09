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

Multi-diff hides the change-bar column and its background in inline and split views, including wrapped and whole-file diffs. In split view, each side keeps its line numbers on its own left edge. Line numbers and added/deleted line colors remain; single-file diffs retain change bars and staging controls.
