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
  picked -->|有| lane{"全文件偏好且不是 stash?"}
  lane -->|是| multi["右列地板: Multi-diff / 中列收起"]
  lane -->|"否, 含 stash"| files{"这个 commit 有文件?"}
  files -->|没有| nofiles["中列没有行 / 右列: No files"]
  files -->|有| frow["中列一行选中"]
  frow --> diff["右列地板: 这个文件的 Diff"]
  diff --> layer{"打开 Blame 或 File history?"}
  layer -->|是| over["右列: 同一个文件"]
  over -->|"Back 或 Esc"| diff
```

Multi-diff 没有关闭按钮，Esc 在它上面停住。切换到单文件会恢复 commit files 列，并打开当前文件的 Diff。全文件模式跟随任意分支的 commit 选择；切到 Working copy，右列跟随选中的改动。返回全文件时恢复文件内阅读位置和卡片折叠状态。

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

Multi-diff 在 inline 和 split 视图中隐藏 change bar 整列及其底色，换行和全文展开模式也遵循同样规则。split 视图两栏的行号分别放在各栏左侧。行号与增删行底色保留；working-copy diff 继续显示 change bar 和暂存操作。

## Working 与 review 用途

`DiffViewPurpose` 和 inline/split 布局独立。`working` 用于 working-copy 文件：显示 change bar、hunk 暂存操作，split 行号靠中间。`review` 用于 commit、range、文件历史和 multi-diff：不显示 change bar，两栏行号各自靠左。DiffViewer 默认 review，DiffPanel 只有 working-copy 目标才启用 working。忽略空白状态保留在选项菜单及描述中，不单独添加会挤动相邻控件的提示，暂存说明仅在 working 视图出现。

阅读位置保存代码行和行内偏移，不使用整份文件的像素比例。原行被隐藏或删除时，回到同一侧最近的可见行。只有布局几何变化才恢复位置，普通重绘不能覆盖主动跳转。各类会话缓存最多保存 100 项，按仓库、文件、版本隔离。文件历史还保留选中的提交和已加载的分页深度。multi-diff 换提交会重置折叠，同一提交切换忽略空白会保留折叠。

点击 Multi-diff 的文件计数可以按路径搜索（包括重命名前路径），用方向键和 Enter 选择。独立的 Change 导航和 N/P 跨文件浏览改动块。图片、二进制文件不参与文本改动导航。方括号继续切换文件，改动导航到首尾停止。

## 回归操作

手动用 `bun run dev`，自动化浏览器使用生产构建。打开 bayon → History → feature/lanes 支线顶部提交，进入 multi-diff。

| 检查项 | 操作与预期 |
| --- | --- |
| 阅读位置 | 滚动到 reviewRows.ts 中部，记住一行代码，依次切换 inline/split、换行、全文、忽略空白。仍在同一行附近；空白行被过滤时回到附近可见行。折叠其他文件后切换忽略空白，折叠状态保留。 |
| 文件定位 | 点击 File X of Y，搜索路径，用方向键和 Enter 选择。目标文件展开，标题对齐顶部。搜索不存在的路径显示空结果；Esc 关闭并恢复焦点。 |
| 改动导航 | 从顶部连续按 N，再按 P，跨改动块和文件移动，文件计数跟随。首尾按钮禁用，不循环。方括号仍切换文件；搜索框里 N/P 只输入文字。 |
| 显示选项 | 开启忽略空白，选项描述包含 Whitespace hidden，不出现独立徽标，相邻控件位置不变。review 菜单不显示暂存说明，working-copy 菜单显示。 |
| 视图往返 | 滚动 Diff，进入 History，选择较旧提交并滚动，再返回 Diff，应恢复原阅读行。重新进入 History，提交与位置保留。长文件中重复 Blame 往返；其他仓库和版本单独记忆。 |
| 视图用途 | working-copy 的 split 文件保留中间行号、change bar 和 hunk 勾选。commit、range、history、multi-diff 都没有 change bar，两栏行号各自靠左。working 中暂存/取消暂存 hunk 仍有效；忽略空白时不能执行这些操作。 |

## 视图模块职责

- `features/file-view/fileViewContext.ts` 管理 working/review 用途及会话标识（仓库、视图、文件、版本、暂存区和可选滚动区域）。`DiffViewer` 与 `DiffOptionsToolbar` 消费同一份上下文；布局仍是独立偏好。
- `features/file-view/viewSession.ts` 管理有容量上限的会话缓存。Diff 行锚点、水平位置、History 选择和普通滚动位置各自使用独立缓存，每类最多 100 项。`useViewScrollPosition.ts` 在内容就绪后恢复普通滚动区域；Diff 行锚点依赖行几何，仍由 `diffReadingPosition.ts` 管理。
- `DiffPanel`、`FileHistoryPanel` 和 `BlamePanel` 管理各自的数据请求和操作，共享上下文与阅读会话。
- `MultiDiffPanel` 管理 commit 加载和工具栏组合。`MultiDiffFile` 管理单文件的懒加载文档、标题和 Diff 渲染，折叠时保留文档状态。`useMultiDiffNavigation` 管理折叠、文件/变更导航、快捷键和共享视口几何；`multiDiffScroll.ts` 保留纯计算。

回归时使用上方表格，重点检查 working-copy 的 hunk 暂存、review 行号位置、MultiDiff 折叠/展开与 N/P 导航，以及从 History/Blame 返回后的阅读位置。

## 文件视图视觉与交互回归

`FileViewIdentity` 统一文件路径和可选的版本上下文，不重复展示视图名称。working-copy 标题只展示文件信息，通过已有文件与 hunk 勾选表达纳入状态，不增加比较说明。History 只显示选中提交的短 hash，悬浮提示展示第一个父提交 → 当前提交，根提交以 Empty tree 标记。Blame 保留已有版本标记。查看选项保持图标按钮，阅读模式与启用选项在悬浮提示和菜单中说明。Diff、History、MultiDiff 的变更导航统一使用 Stepper；破折号表示尚未跳转到某个变更。

窄窗口按身份与操作组换行，路径通过 token 保留最小阅读宽度。目录始终使用弱化文字，选中行也保留层次；文件名使用主文字。History 选中行使用列表选中底色，键盘焦点显示内圈。勾选框扩大实际点击区域但保持视觉尺寸；Stepper 箭头也扩大命中区域。

| 回归操作 | 预期结果 |
| --- | --- |
| 打开部分暂存文件，再打开仅暂存文件 | 标题保留文件路径，不出现额外的 working-copy 比较说明。两种布局的文件与 hunk 勾选操作均可用。 |
| 打开 History，选择另一提交，按 N/P | 短 hash 与比较版本悬浮提示更新，Change 读数随导航更新并在首尾停止。review 无 change bar，双栏行号仍各自靠左。 |
| 拖动 History 分隔条，返回 Diff 后重新打开 | 恢复宽度；双击在最小宽度约束内复位至 288px。聚焦分隔条后可用方向键调整。 |
| 切换全文件、忽略空白和换行 | 按钮保持纯图标，悬浮提示和菜单说明阅读模式与启用选项。大文件提示换行不可用；暂存限制提示仅在 working 视图出现。 |
| 查看存在冲突的 working-copy | Commit 按钮附近只展示冲突或 sequencer 阻塞原因；解决冲突沿用已有操作提示区入口。未选择文件或缺少提交信息时，仅在按钮悬浮提示说明原因。 |
| 窗口缩至 900px，并检查深浅主题 | 文件身份持续可见，统计与操作成组换行；选中态与键盘焦点可区分。 |
| 选择侧分支提交，折叠/展开并使用方括号、N/P | 文件和变更读数保持正确，review 不出现 change bar 或内侧行号。 |

多文件 commit review 通过分段图标组切换单文件／全部文件；Inline／Side-by-side 使用相同样式。文件范围作为全局偏好持久保存，默认单文件，跨提交和分支共用；切换保留当前文件，返回同一文件时恢复之前的全部文件滚动位置，并保留折叠状态。working-copy、Range 和 stash 不提供文件范围切换。

回归：将多文件提交切到单文件，用方括号切换文件，再返回全部文件并检查当前文件定位。切换单栏／双栏，检查选中分段与 review 行号。未换文件时往返两种模式，检查全部文件滚动位置恢复。只有一个文件的提交不显示范围切换组。

`FileViewHeader` 在单文件、多文件 Diff、History 与 Blame 中复用文件信息、统计、纳入勾选及查看、编辑器操作。右键菜单复用 `FileActionsMenu`，提供相对/绝对路径复制等文件操作；聚焦文件头控件后可用 Shift+F10 打开。History/Blame 图标组省略当前视图自身的入口。卡片折叠使用独立按钮，文件操作不会触发折叠。History/Blame 临时替换多文件内容，保留全文件模式；返回时恢复文件内滚动位置与折叠状态。

多文件工具栏的短 hash 打开 `CommitDetailsPopover`，显示标题/描述、作者/时间及完整 hash 复制。按需加载，点击外部或 Esc 关闭；仓库或 commit 变化时重置。提交消息复用 Inspector 使用的 `IssueText` 与 `CommitBody`。

共享阅读片段：`DiffFileMetadata` 统一 Diff/History 的大小与文本统计，`DiffLineCopyItems` 统一复制选区、复制行与全选，暂存仍由 Diff 管理。多文件切换单文件和打开跟随视图共用阅读位置保存逻辑；恢复仅定位，不展开卡片，主动切换文件仍会展开目标。
