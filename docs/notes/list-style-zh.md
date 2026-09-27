# 列表样式

[English](./list-style.md)

状态：交互定稿 2026-09-27。谁拥有方向键仍见 [ADR 0015](../adr/0015-semantic-workspace-focus.md)。键盘框怎么画仍见 [焦点与划选](./focus-interaction-zh.md)。这篇是这些列表共用的盘面。

## 一块盘面

Changes、commit 文件列表、提交图用同一块列表盘面。

内边距属于滚动视口：

- 左右 `px-2`。
- 上下 `pt-2 pb-2`，以及对应的滚动内边距，来自 `ScrollView`。
- 已经有标题贴住顶边时，`topFlush` 去掉 `ScrollView` 自己的上内边距。Group by change 的吸顶分组标题是这种情况。提交图的列头在滚动视口外面：滚动容器仍用 `topFlush`，这样 `scroll-pt-9` 不会被换掉，列表自己再加 `pt-2`，第一行才不贴着列头。

键盘框是落在这圈内边距里的内描边，圆角和行浅底一样，用 `--list-radius`。行画在内容盒里，盖不住框。线框主题把这个半径设为 0，框在那里仍是直角。

## 行不是通栏

行的浅底停在滚动视口的内边距里面。浅底用 `rounded-list`（`--list-radius`）。线框主题把这个半径设为 0，那些行在那里仍是直角。不要写死半径。

文件行（`fileRowClass`）：高 `--list-height`（28px），左右垫 `--list-pad-x`，间距 `--list-gap`。

提交图的行：高 32px（`h-8`），给车道留位。内容垫仍是 `px-1.5`（`GRAPH_ROW_INSET_CLASS`）。列头在同一圈 `px-2` 里用同一份垫，文字才和行对齐。

选中和悬停是行上的 `bg-list-selected` 和 `bg-list-hover`。它们不是第二只框。

## 不要这样

- 浅底铺到岛的边缘。
- `--list-radius` 不是 0 时，行仍是直角。
- 每一行一只框。
