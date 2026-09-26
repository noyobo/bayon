# Staged 是勾，不是分组

Working copy 和它的 diff 不按 staged 分组。

**Changes。** 一个路径一行。Staged 是这一行的 checkbox：纳入、未纳入，或部分纳入。没有 Staged 区，同一路径也没有第二行。Group by change（modified、new、deleted、renamed）是另一种分组，保留。

**Diff。** 这个路径的 hunk 在一条滚动里。Staged 是每个 hunk 上的勾。没有 staged / unstaged 切换，没有 side 徽章，也不按 `onlySide` 画。Diff 上的文件勾和列表行是同一个纳入状态。

**画出来之后，视图不再动。** 渲染 diff 是这次视图最后一次移动。勾上或取消文件、hunk，只确认纳入状态。不打开另一侧，不把滚动换成另一份文档，不把 hunk 挪进 staged 组，也不把文件跳到另一行。之后的刷新可以更新勾。不重新编排布局。

[0016](./0016-diff-document-owns-load-and-expand.md) 仍把 working copy 的两侧都载入 document。那是加载，不是第二个视图。绘制把它们合成这一条滚动。Expand 留在拥有该 hunk 的那一侧。

## 考虑过的方案

- **一个路径两行**，方便 dock 选中某一侧 — 否决。Checkbox 就是那一侧。
- **标题栏徽章在 staged 和 modified 之间切换**（`onlySide`）— 否决。两侧 hunk 已经在同一条滚动里；勾标记哪些已纳入。
- **勾上 hunk 就把它挪进 staged 组** — 否决。Hunk 留在画出来的位置。
