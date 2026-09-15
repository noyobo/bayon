# Sidebar → Cmd+K 面板：测试备忘

> 工作笔记，中文。还没人工验收、没跑套件、没开 issue、没 commit。后面再整理进正式文档 / PR。
>
> 日期：2026-09-15。范围：去掉 Graph 上的 Sidebar 浮层，浏览 + 操作改走 `PaletteShell`（和 ⌘K / ⌘B / Manage tags 同一套）。

## 1. 做了什么

工作区仍是 **Graph | Inspector | File dock**。Graph 是当前分支单车道。refs 不再盖住 Graph。

| 切片 | 入口 | 行为 |
| --- | --- | --- |
| P0 | `⌘B`、⌘K「Switch Branch…」、Go to Panel「Switch branch…」、原生菜单、状态栏分支名 | **居中 PaletteShell。** 一份列表（当前在上，然后本地 / 远程 / PR）。Enter = checkout。Create branch… 在 ⌘K。 |
| P0b | 标题栏项目名旁的分支芯片 | **仅此处**打开 Desktop 式下拉（同一份列表）。⌘B 不打开这块下拉。 |
| P2 | 同一块 Switch Branch（不另做 PR 面板） | 已连 forge 且 Settings「Pull requests」开着才出现 PR 组。Enter = checkout。 |
| P1 | ⌘K / Go to Panel「Manage stashes…」 | 列表 → Show on graph / Apply / Pop / Drop。Actions：Stash changes…。工具栏「最新 stash」没动 |
| P3 | ⌘K / Go to Panel「Manage worktrees…」、原生 View → Manage Worktrees… | 当前标记、Switch、Reveal、Copy path、Remove/Forget、Prune missing、New worktree… |
| P4 | ⌘K 组「Submodules」（有 submodule 才出现） | Open as repository、Update。没有单独面板 |
| P5 | — | 删掉 `Sidebar.tsx` / `sidebarSections.ts`、`⌘L`、工具栏 Panel、`previewSidebarOpen`、Esc 先剥浮层、⌘K Show/Collapse sidebar、Settings 快捷键里的 Toggle sidebar |

相关文件（不必全看）：

- 面板：`SwitchBranchPanel.tsx`、`ManageStashesPanel.tsx`、`ManageWorktreesPanel.tsx`
- 入口：`CommandPalette.tsx`、`PanelsDialog.tsx`、`App.tsx`、`menu.rs` / `menuHandler.ts`
- 布局：`WorkspaceLayout.tsx`、`workspace.ts`、`store.ts`、`Toolbar.tsx`、`RepositoryPage.tsx`
- 文档：`CONTEXT.md`、ADR 0001/0003/0011、frontend/workflow skill、`CHANGELOG.md` Unreleased
- 单元：`tests/unit/refPalettes.test.ts`（读源码字符串）。旧 `sidebarSections.test.ts` 已删；若干测试从 Sidebar 改挂到新面板

顺手：原生 **Rename branch** 从「去 Sidebar 右键」改成打开已有 Rename 对话框。

## 2. 建议怎么测

### 2.1 Demo（大部分 UI）

```bash
bun run dev
```

Demo 有：远程分支、1 条 stash、多个 worktree（含 missing）。**没有 submodule。没有真实 PR**（要 `bun tauri:dev` + 已连账号 + Settings → Pull requests）。

Demo 里 Checkout / Switch worktree / Open submodule 会打到假路径，失败是预期；看面板结构、键盘即可。Show on graph 在 ⌘K，不在 ⌘B。

### 2.2 真仓库（写操作）

```bash
bun tauri:dev
```

用带 remote、stash、worktree、（可选）PR / submodule 的仓。

### 2.3 清单

**Switch branch（⌘B）**

- [ ] 一份列表：当前分支在上，然后本地、远程、PR；无 Recent / Local / Remotes 分组标题；过滤有效
- [ ] 任意行 Enter = checkout；已是当前分支则直接关；没有嵌套菜单
- [ ] 远程 Enter 直接 checkout（不再出 Checkout / Show on graph / Merge）
- [ ] Checkout 真切过去（`bun tauri:dev`）
- [ ] 没有 Create branch…（在 ⌘K / ⌘⇧N）
- [ ] Go to Panel 有「Switch branch…」

**⌘K pickers（Show on graph / Merge / Rebase / Squash / Compare）**

- [ ] 「Show on graph…」列出 locals+remotes；选一条后 Graph **还在**，出现过滤条
- [ ] 「Merge into current…」不含当前本地分支；接到现有 merge + undo
- [ ] 「Squash and merge into current…」单亲提交（`bun tauri:dev`）
- [ ] 「Rebase current branch…」接到现有 rebase + undo
- [ ] 「Compare to branch…」打开 Range diff
- [ ] 「Rename branch…」预填当前分支名
- [ ] 「Discard all changes…」确认后丢掉未暂存
- [ ] 「Update from main/master」在非默认分支出现；允许 fast-forward
- [ ] 「Compare on remote」「Preview pull request」在非默认分支 + 有 remote 时出现
- [ ] 原生 Branch 菜单 Merge / Rebase / Discard 打开同一套，不再 toast stub
- [ ] 空搜索时 Backspace 回到命令列表（和 Theme / File history 一样）
- [ ] Fetch、Edit remotes… 仍在 ⌘K，不在 ⌘B

**PR（tauri + forge）**

- [ ] Settings 关掉 Pull requests 后组消失
- [ ] Switch Branch 里 Enter = checkout
- [ ] 关设置或没账号时不出现空组

**Stashes（⌘K → Manage stashes…）**

- [ ] Demo 能看到那条 WIP stash
- [ ] Show on graph 选中对应 commit
- [ ] Apply / Pop / Drop 真改仓库（tauri）
- [ ] Stash changes… 仍开原对话框
- [ ] 工具栏最新 stash 仍可用

**Worktrees**

- [ ] 当前有勾；missing 有标记
- [ ] Switch / Reveal / Remove / Prune / New worktree…
- [ ] 原生 View → Manage Worktrees… 打开同一块面板

**Submodules（有 submodule 的仓）**

- [ ] ⌘K 能搜到 Open / Update
- [ ] 不必有第三块「Manage submodules」面板

**Sidebar 已死**

- [ ] 没有 ⌘L、没有工具栏 Panel、⌘K 没有 Show/Hide/Collapse sidebar
- [ ] Esc 不再先关一层 refs 浮层（直接剥 editor / range / Blame / Diff）
- [ ] Graph 列一直在（打开面板是 cmdk 居中层，不是替掉 Graph）
- [ ] Settings 快捷键表是 Switch branch ⌘B，不是 Toggle sidebar ⌘L

**回归（别只测新入口）**

- [ ] ⌘K 其它命令、⌘B 本地 checkout、Manage tags、终端 Ctrl+\`
- [ ] 冲突解决器仍全屏，不被旧 Sidebar 逻辑挡住
- [ ] 选 commit 仍自动打开右侧第一个文件

### 2.4 套件（这次 agent 没跑）

```bash
bun run format:check && bun run typecheck && bun test
```

改了 `menu.rs` 的话再加：

```bash
cd apps/desktop/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings
```

`refPalettes.test.ts` 只断言源码里有那些字符串，**过了不等于面板好用**。

## 3. 遗留（后面处理）

### 必须先过的

- 上面清单的人工点测；尤其 tauri 下 remote / stash / worktree / PR
- `format:check` / `typecheck` / `bun test`；`menu.rs` 的 clippy
- 要不要本仓 issue、commit、PR（当前工作区一堆未提交，含本次 + 更早的 Standard 布局删除）

### 产品缺口（以前 Sidebar 行上有、现在弱了或没了）

- **删单个本地分支 / 标签**：不再有 Sidebar 行右键。删分支走 Delete branches…；删标签走 Manage tags。若有人习惯「对着那一行删」，会觉得少了
- **远程行右键的其它项**：Checkout 在 ⌘B；Show on graph / Merge 在 ⌘K。Create branch here 没迁。若旧 Sidebar 还有别的远程动作，没对照过
- **Unpushed tags 的 ↑**：以前在 Sidebar 段。Manage tags 仍有 unpushed 排序/标记，但浮层没了，发现路径变了
- **Submodule**：只有 ⌘K，列表一长会难受（计划里写了「痛再做面板」）
- **PR**：demo 测不了；没账号的人在 Switch Branch 里看不到这组

### 实现毛刺（知道但没修）

- Switch Branch 里 checkout（含 PR checkout）的 undo `kind` 都是 `'checkout'`；⌘K merge 用 `'merge'`
- `ctrl+n` / `ctrl+p` 在 Switch / Stashes / Worktrees 各写了一份，没抽
- 单元测试是读文件，没有组件行为测试，没有新 E2E
- persist 里可能还躺着旧的 `sidebarSections`，代码已不读；一般无感

### 文案 / 注释还写着 Sidebar（不影响跑）

- `CHANGELOG.md` 更早的版本记录
- `docs/research/github-desktop-git.md` 的 Unpushed tags 一行
- `PaneHeader` 注释仍写 Sidebar
- `operations.ts` 注释仍写 Sidebar 入口
- `demo.ts` 假文件列表里还有 `src/features/sidebar/Sidebar.tsx`
- `demo.ts` 注释「Sidebar ↑」

### 明确不做（除非以后改主意）

- 第四列 refs、Sidebar 浮层、⌘L
- 单独的 PR 面板、单独的 Submodules 面板
- 为这次加 GitHub issue（当时按纯 UI 做的）
- Graph 引擎「HEAD-only」清理（计划里就跳过；Show on graph 靠 `filters.branch` 改 walk）

## 4. 怎么算过

- ⌘B 能浏览并 **checkout** 本地 + 远程（+ 有 forge 时的 PR）；Show on graph / Merge 走 ⌘K，不拆掉 Graph 列
- stash / worktree 能从 ⌘K 和 Go to Panel 管到（不只 pop 最新 / 只 switch）
- 有 submodule 时 ⌘K 能 Open / Update
- 界面上再也找不到 Sidebar / ⌘L / 工具栏 Panel
- 冲突解决、Blame/Diff Esc、⌘K 其它命令没有明显回退
