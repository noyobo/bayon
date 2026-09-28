# 列之间的方向键

[English](./column-arrows.md)

状态：交互定稿 2026-09-28。列表现在仍只走上下键。这篇是要做的交互。谁拥有焦点仍见 [ADR 0015](../adr/0015-semantic-workspace-focus.md)。框怎么画仍见 [焦点与划选](./focus-interaction-zh.md)。

## 为什么

Tab 按文档顺序走。它会经过工具栏、标签，以及列与列之间的按钮。它不是去右边那一列的办法。

方向键有方向。上下在当前列表的行之间走。左右在固定的相邻列之间走。Go to Panel 仍负责终端，终端不在这一排里。Changes 和 History 仍用顶上的标签换。方向键不换。

## 列

邻居是点名的，不按像素量。

- **Changes：** 工作区文件列表，然后是文件 dock。
- **History：** Graph，然后是 commit 文件列表，然后是文件 dock。
- **MultiDiff 打开：** commit 文件列表那一列不在。Graph 的右邻居是 dock。dock 的左邻居是 Graph。

行光标是使用者看到的选中行。Graph 行和普通文件行的 DOM 焦点仍在列表外壳上。不要把每一行做成 Tab 停点。

```mermaid
flowchart LR
  workingCopy[工作区文件列表]
  changesDock[文件dock]
  workingCopy -->|"右键 大纲无动作"| changesDock
  changesDock -->|左键| workingCopy
```

```mermaid
flowchart LR
  graphCol[Graph]
  commitFiles[commit文件列表]
  historyDock[文件dock]
  graphCol -->|右键| commitFiles
  commitFiles -->|"左键 大纲无动作"| graphCol
  commitFiles -->|"右键 大纲无动作且dock已开"| historyDock
  historyDock -->|左键| commitFiles
```

## 大纲优先

文件树和分组标题已经使用左右键。右键展开文件夹或分组，或走进第一项。左键折叠已展开的标题，或回到父级。这些动作优先。

只有大纲本来会什么都不做时，才跳列：文件行上的右键，或没有父级的行上的左键。Graph 的行不能展开，所以在选中的 commit 上按右键，进入 commit 文件列表。Graph 上的左键留在原地。工作区列表上的左键留在原地。dock 上的右键留在原地。

```mermaid
flowchart TD
  press[左右键且光标在行上]
  press --> column{当前列}
  column --> graphNode[Graph]
  column --> listNode[文件列表]
  column --> dockNode[文件dock]
  graphNode --> graphSide{哪一侧}
  graphSide -->|左键| stayGraph[留下]
  graphSide -->|右键| enterFiles[进入右侧列]
  listNode --> outline{大纲有本地动作}
  outline -->|右键 文件夹或分组| expandNode[展开或走进第一项]
  outline -->|左键 已展开的标题| collapseNode[折叠]
  outline -->|左键 文件有父级| parentNode[回到父级]
  outline -->|否则| jumpNode[跳到相邻列]
  jumpNode --> neighbor{有这一侧的邻居}
  neighbor -->|有| landNode[焦点进入那一列]
  neighbor -->|没有| stayList[留在当前列表]
  dockNode --> dockSide{哪一侧}
  dockSide -->|左键| backList[回到拥有该文件的列表]
  dockSide -->|右键| stayDock[留在dock]
```

进入右侧列：History 是 commit 文件列表，MultiDiff 打开时是 dock，从工作区列表出发则是 dock。回到拥有该文件的列表：History 是 commit 文件列表，Changes 是工作区列表。

## 落到哪

- **Graph，右键：** 焦点进入 commit 文件列表。框出现。不换 commit。已有选中文件就留着。没有才落到第一项。
- **文件列表，左键，** 且大纲没有父级可回：焦点回到 Graph。选中的 commit 不动。不要关掉 dock。
- **文件列表，右键，** 且大纲没有子项可进：焦点进入 dock，和 Go to Panel 聚焦 File view 一样。没有打开的文件就留下。
- **dock，左键：** 回到拥有当前文件的那份列表。
- **Changes：** 没有 Graph。工作区文件行上的右键进入 dock。dock 的左键回到工作区。

## 不要这样

- 从 Graph 按左键时关掉文件视图。
- 左右键一律换列，文件夹只能用 Enter 展开。
- 用方向键切换 Changes 和 History。
- 按列在屏幕上的位置找邻居。
- 每一条 Graph 行或文件行一个 Tab 停点。
