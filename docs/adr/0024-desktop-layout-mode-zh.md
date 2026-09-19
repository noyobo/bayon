# Desktop 布局模式（Changes / History）

在 [0012](./0012-standard-and-preview-layouts.md) 之外增加第三种 StatusBar 工作区布局。对齐 GitHub Desktop 侧栏标签（`repository.tsx` 的 `RepositorySectionTab`），落到 AngKorGit 的 island 上。

| 标签 | 形态 |
| --- | --- |
| **Changes** | 两列：左侧边栏（**Changes \| History** 标签 + Working copy）\| File view。WIP 在这里，不在 Graph。 |
| **History** | 三列：左（**标签** + CommitGraph，无 WIP 行）\| Inspector \| File view — 与 Standard 相同的 island。 |

首次启动默认仍是 **Standard**。选择 Desktop 会持久化为 `workspaceLayout: 'desktop'`。Changes / History 标签（`desktopSurface`）仅会话有效，进入该布局或重新加载时总是落在 **Changes** — History 需主动点开。

⌘1–9 仍是仓库标签。Changes / History **仅**在 Desktop 布局内是表面（见 `apps/desktop/CONTEXT.md`）。

面板尺寸使用共享的 left|right 外壳（`angkorgit-desktop-cols-v1`），Changes ↔ History 左列宽度不变；History 在右侧嵌套 Inspector | Diff（`angkorgit-desktop-history-right-v1`）。在 Changes 时用 React `<Activity>` 保持 History 的 Graph 挂载，切回时滚动 / walk 还在。

Boot stamp（`mode: 'desktop'`）冷启动先画 Changes 两块板（ADR-0023），不画 Graph。

## 曾考虑

- **History 严格照抄 Desktop（提交列表 \| 文件+diff）** — 否；复用 CommitGraph + 现有三列 Inspector \| Diff。
- **Desktop 下 Graph 仍保留 WIP 行** — 否；Changes 标签才是 WIP 表面。
- **跨重启记住 History 标签** — v1 不做；首次总是 Changes。
- **把 Desktop 设为默认布局** — 不在范围。
