# Column arrows

[中文](./column-arrows-zh.md)

Status: design settled 2026-09-28. The lists still move only up and down. This note is the interaction to build. Who owns focus stays [ADR 0015](../adr/0015-semantic-workspace-focus.md). How a frame is painted stays [Focus and selection](./focus-interaction.md).

## Why

Tab follows document order. It visits the toolbar, the tabs, and the buttons between columns. It is not the way to the column on the right.

Arrow keys have a direction. Up and down move rows in the current list. Left and right move between the fixed neighbor columns. Go to Panel still reaches Terminal, which is not in that row. The Changes and History tabs still switch surface. Arrows do not.

## Columns

Neighbors are named. They are not measured from pixels.

- **Changes:** working-copy file list, then the file dock.
- **History:** Graph, then commit files, then the file dock.
- **MultiDiff open:** the commit-files column is absent. Graph's right neighbor is the dock. The dock's left neighbor is Graph.

A row cursor is the selected row the user sees. Graph rows and ordinary file rows keep DOM focus on the list shell. Do not make each row a tab stop.

```mermaid
flowchart LR
  workingCopy[WorkingCopyFiles]
  changesDock[FileDock]
  workingCopy -->|"Right when the outline has nothing to do"| changesDock
  changesDock -->|Left| workingCopy
```

```mermaid
flowchart LR
  graphCol[Graph]
  commitFiles[CommitFiles]
  historyDock[FileDock]
  graphCol -->|Right| commitFiles
  commitFiles -->|"Left when the outline has nothing to do"| graphCol
  commitFiles -->|"Right when the outline has nothing to do and the dock is open"| historyDock
  historyDock -->|Left| commitFiles
```

## Outline first

A file tree and a group header already use left and right. Right expands a folder or a group, or steps into the first child. Left collapses an expanded title, or returns to the parent. Those actions win.

A column jump happens only when that outline would otherwise do nothing: Right on a file, or Left on a row that has no parent. Graph rows do not expand, so Right on a selected commit enters the commit file list. Left on Graph stays. Left on the working-copy list stays. Right on the dock stays.

```mermaid
flowchart TD
  press[LeftOrRightOnARow]
  press --> column{Column}
  column --> graphNode[Graph]
  column --> listNode[FileList]
  column --> dockNode[FileDock]
  graphNode --> graphSide{Side}
  graphSide -->|Left| stayGraph[Stay]
  graphSide -->|Right| enterFiles[EnterTheColumnOnTheRight]
  listNode --> outline{OutlineHasALocalAction}
  outline -->|RightOnAFolderOrGroup| expandNode[ExpandOrEnterTheFirstChild]
  outline -->|LeftOnAnExpandedTitle| collapseNode[Collapse]
  outline -->|LeftOnAFileWithAParent| parentNode[ReturnToTheParent]
  outline -->|Otherwise| jumpNode[MoveToTheNeighborColumn]
  jumpNode --> neighbor{NeighborExists}
  neighbor -->|Yes| landNode[FocusThatColumn]
  neighbor -->|No| stayList[Stay]
  dockNode --> dockSide{Side}
  dockSide -->|Left| backList[ReturnToTheListThatOwnsTheFile]
  dockSide -->|Right| stayDock[Stay]
```

Enter the column on the right means commit files in History, the dock when MultiDiff is open, and the dock from the working-copy list. Return to the list that owns the file means commit files in History and the working copy in Changes.

## Landing

- **Graph, Right:** focus the commit file list. The frame appears. Do not change the commit. Keep the selected file. If none is selected, land on the first file.
- **File list, Left,** when the outline has no parent: focus Graph. The selected commit stays. Do not close the dock.
- **File list, Right,** when the outline has no child: focus the dock the same way Go to Panel focuses File view. If no file is open, stay.
- **Dock, Left:** return to the list that owns the open file.
- **Changes:** there is no Graph. Right from a working-copy file enters the dock. Left from the dock returns to the working copy.

## Not this

- Left from Graph closes the file view.
- Left and right always change column, so a folder expands only on Enter.
- Switching Changes and History with the arrow keys.
- Picking the neighbor from where the columns sit on screen.
- A tab stop on every graph row or file row.
