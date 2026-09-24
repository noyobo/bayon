# 分支芯片的键盘

[English](./branch-menu-keyboard.md)

状态：2026-09-24 已按 combobox 落地。过滤列表是 Radix Popover 里的 cmdk `Command`。没有自写的方向键下标。这篇笔记本身没有单独 commit。

分支芯片、仓库芯片、Find author 用这套。Search commits 仍是匹配跳转。模式切换仍是菜单。

下面是当时的排查。

点标题栏分支芯片（`title-bar-branch-chip`，文案 “Switch branch”）。焦点在 “Filter branches…”。按 ↓ 高亮不动。按 Tab 焦点也不动。指针停在某一行之后，Enter 会切到那条分支。

仓库芯片是同一个洞。

## 每个键实际发生了什么

芯片是 Radix 下拉菜单。过滤框 `autoFocus`，所以 DOM 焦点在输入框，不在菜单节点，也不在某一行。

`@radix-ui/react-menu` 2.1.24，`MenuContentImpl` 的按键处理：

- 菜单内部任意目标的 Tab 都会 `preventDefault`。Tab 不按 DOM 顺序走。所以在输入框里按 Tab 没有反应。
- ArrowDown / ArrowUp / Home / End / PageUp / PageDown 只有在 `event.target` 就是菜单内容节点时才跑。目标是输入框，↓ 直接返回。高亮不会动。

`MenuItem` 只在 `event.target` 是这一行时才响应 Enter。指针移入会 `item.focus()`，并写上 `data-highlighted`。下一次 Enter 打在这一行上，于是切换发生。是指针制造了有焦点的行，不是方向键。

输入框的父节点故意放行 ArrowDown、ArrowUp、Enter、Tab（`apps/desktop/src/components/SwitchBranchPanel.tsx` 里的 `SwitchBranchDropdown`）。其它键 `stopPropagation`，避免菜单的 typeahead 吃掉过滤文字。放行不够：Radix 在目标不是菜单节点时不理方向键，并且取消菜单里所有 Tab。

Escape 仍然有效。`SearchInput` 先清空，再 `onClose`，并在菜单看见事件之前停掉它。

## 破了哪条约定

[ADR 0015](../adr/0015-semantic-workspace-focus.md)：

- Tab 和 Shift+Tab 按 DOM 顺序走。
- 方向键只属于拥有这条轴的 composite。
- 一个表面只有一个焦点主人。DOM 焦点是真相。
- Radix 拥有菜单。cmdk 拥有 palette。

过滤框持有焦点时，这个弹层没有主人。菜单拥有方向键并取消 Tab，但它只在焦点已经在菜单节点或某一行时才动手。输入框占着按键，却不移动列表。指针悬停在某一行上造出第二个真正的 DOM 焦点，所以 Enter 突然有效。

一旦第一站是过滤框，菜单就是错误的控件。WAI-ARIA 的 menu：方向键移动条目，Tab 离开菜单。可编辑 combobox：焦点留在输入框，方向键移动当前项，Enter 选中，Tab 离开控件。这个弹层两条都不走。它是套了自动聚焦输入框的菜单壳，所以 ↓ 和 Tab 一起死掉。

## 已经走通的表面

| 表面 | 主人 | 焦点在输入框时按 ↓ |
| --- | --- | --- |
| ⌘B 切换分支（`SwitchBranchPanel` → `PaletteShell` + `Command.Item`） | cmdk | 移动 palette 选中项。焦点留在输入框。 |
| 欢迎页最近仓库（`useListFocus`） | 这个 list hook | 移动 `activeIndex`。Tab 聚焦第一行。Shift+Tab 回到输入框。 |
| 标题栏分支芯片、仓库芯片 | Radix 菜单 + 自动聚焦的 `SearchInput` | 不动。Tab 被取消。只有某一行拿到焦点之后 Enter 才切换。 |

`useListFocus` 适合「输入框 + 列表、而且不是菜单」。把它套到 `DropdownMenuItem` 上，会多出一个不是 DOM 焦点的高亮，Radix 仍会高亮指针所在的行。两个光标。这和 ADR 0015 冲突。

## 已落地

Popover 负责定位和关闭。cmdk 负责输入框和行（`shouldFilter={false}`）。

- [`BranchChip`](../../apps/desktop/src/components/BranchChip.tsx) + [`SwitchBranchDropdown`](../../apps/desktop/src/components/SwitchBranchPanel.tsx)
- [`RepositoryChip`](../../apps/desktop/src/components/RepositoryChip.tsx) + [`SwitchRepositoryMenu`](../../apps/desktop/src/components/SwitchRepositoryMenu.tsx)（懒加载，cmdk 不进工具栏首屏）
- [`GraphFindBar`](../../apps/desktop/src/features/graph/GraphFindBar.tsx) 的 Find author。输入框留在图头。选中之后 Enter 仍跳匹配。Search commits 不动。

## 以后怎么验

`bun run dev`。打开分支芯片。不要动指针。

1. ↓ 把高亮从当前分支移到下一行。
2. Enter 检出那一行。
3. 再打开。Tab 让焦点离开输入框。光标不会一直停在那里。
4. 打几个字过滤，再按 ↓。高亮在过滤后的行里移动。
5. 仓库芯片：同样这三个键。
6. Find author：↓ 在作者之间移动，Enter 选中。再按 Enter 跳到下一条该作者的提交。
7. Search commits：↑↓ 和 Enter 仍在匹配之间跳，不出现作者列表。

旁边的回归是居中的 ⌘B 列表：那里的 ↓ 和 Enter 已经能选中分支。
