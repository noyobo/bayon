# File dock 交互

[English](./file-dock-interaction.md)

状态：2026-09-23 定下的交互边界。本地资料，不是文档站上的用户旅程。

左列有一行，右列才有视图。右列是这行的内容，不能单独关掉。

## Working copy

左列是改动文件。有文件就有一行选中，右列是这一行。

```mermaid
flowchart TD
  list["左列: 改动文件"]
  list --> any{"列表里有文件?"}
  any -->|没有| empty["右列: No changes"]
  any -->|有| row["一行选中"]
  row --> diff["右列地板: 这个文件的 Diff"]
  diff --> layer{"打开 Blame 或 File history?"}
  layer -->|是| over["右列: 同一个文件"]
  over -->|"Back 或 Esc"| diff
```

Diff 没有关闭。Esc 在 Diff 上停住。Blame 和 File history 是这一行上的一层，退回的是同一个文件的 Diff。

同一路径是一行。Staged 是这一行的 checkbox。Diff 是一条滚动：每个 Hunk 上的勾就是 staged，没有 staged 分组。画出来之后，勾不会再挪动视图（[ADR-0027](../adr/0027-staged-is-a-check-not-a-group-zh.md)）。

## History

左列是图上的 commit。当前分支的 commit 再往里含一列文件。其他分支的 commit 直接是 Multi-diff，中列收起。

```mermaid
flowchart TD
  graph["左列: 图上的 commit"]
  graph --> picked{"有选中的 commit?"}
  picked -->|没有| none["中列和右列: No commit selected"]
  picked -->|有| lane{"其他分支?"}
  lane -->|是| multi["右列地板: Multi-diff / 中列收起"]
  lane -->|"否, 含 stash"| files{"这个 commit 有文件?"}
  files -->|没有| nofiles["中列没有行 / 右列: No files"]
  files -->|有| frow["中列一行选中"]
  frow --> diff["右列地板: 这个文件的 Diff"]
  diff --> layer{"打开 Blame 或 File history?"}
  layer -->|是| over["右列: 同一个文件"]
  over -->|"Back 或 Esc"| diff
```

Multi-diff 没有关闭。Esc 在它上面停住。离开它只能换左列的选中：点回当前分支，右列变成那个 commit 的单文件 Diff；切到 Working copy，右列跟着改动列表里的那一行。

## 一份文件的三种姿态

Dock 里一份文件只有 Diff、Blame、File history。Diff 是底。Blame 和 File history 叠在这份文件上，离开只能回到这份 Diff，两者之间不叠栈：从 Blame 再进 File history，返回也落到 Diff。

Dock 允许空着，只因为没有东西可看：Working copy 没有任何文件，或 History 没有 commit，或当前 commit 是 empty commit。

```mermaid
flowchart TD
  subgraph dock [FileDock]
    diff["Diff 地板"]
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
  blame -->|"Back 或 Esc"| diff
  history -->|"Back 或 Esc"| diff
```

## Esc 先揭掉不是这一行的东西

这些盖层不是左列的内容。Esc 揭掉一层，底下还是原来的地板：Diff，或 Multi-diff。

```mermaid
flowchart TD
  esc[Esc]
  esc --> conflict{"冲突解决?"}
  conflict -->|是| stay["停住"]
  conflict -->|否| term{"终端?"}
  term -->|是| closeTerm["关掉终端"]
  term -->|否| editor{"编辑器?"}
  editor -->|是| closeEd["关掉编辑器"]
  editor -->|否| range{"Range diff 盖住图?"}
  range -->|是| closeRange["关掉 Range diff"]
  range -->|否| browser{"Browser 盖住右列?"}
  browser -->|是| closeBrowser["关掉 Browser"]
  browser -->|否| floor["地板停住: Diff 或 Multi-diff"]
```

Multi-diff 和 Browser 会整块换掉 dock。Range diff 和编辑器盖住中间。终端在底下。冲突解决是全屏。

Multi-diff 在 inline 和 split 视图中隐藏 change bar 整列及其底色，换行和全文展开模式也遵循同样规则。split 视图两栏的行号分别放在各栏左侧。行号与增删行底色保留；单文件 diff 继续显示 change bar 和暂存操作。
