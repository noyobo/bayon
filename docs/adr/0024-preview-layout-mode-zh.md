# Preview 布局模式（Changes / History）

**部分被 [0026](./0026-changes-history-is-the-only-layout-zh.md) 取代。** 这个形态现在是唯一工作区，不再是 StatusBar 上的第二种模式，冷启动就是 Changes。下面是当初怎么选定这个形态的。

**取代** [0012](./0012-standard-and-preview-layouts.md) 里 Inspector 叠 Graph 的旧 Preview。Preview 现在是第二种 StatusBar 布局：对齐 GitHub Desktop 侧栏标签（`repository.tsx` 的 `RepositorySectionTab`），落到 Bayon 的 island 上。

| 标签 | 形态 |
| --- | --- |
| **Changes** | 两列：左侧边栏（**Changes \| History** 标签 + Working copy）\| File view。WIP 在这里，不在 Graph。 |
| **History** | 三列：左（**标签** + CommitGraph，无 WIP 行）\| Inspector \| File view — 与 Standard 相同的 island。侧车道 MultiDiff 收掉 Inspector（Graph \| File dock，与 Changes 同形）。 |

首次启动默认仍是 **Standard**。选择 Preview 会持久化为 `workspaceLayout: 'preview'`。Changes / History 标签（`previewSurface`）仅会话有效，进入该布局或重新加载时总是落在 **Changes** — History 需主动点开。

⌘1–9 仍是仓库标签。Changes / History **仅**在 Preview 布局内是表面（见 `apps/desktop/CONTEXT.md`）。

面板尺寸使用共享的 left|right 外壳（`angkorgit-preview-cols-v2`），Changes ↔ History 左列宽度不变；History 在右侧嵌套 Inspector | Diff（`angkorgit-preview-history-right-v1`）；MultiDiff 打开时右侧只留 File dock。在 Changes 时用 React `<Activity>` 保持 History 的 Graph 挂载，切回时滚动 / walk 还在。

Boot stamp（`mode: 'preview'`）冷启动先画 Changes 两块板（ADR-0023），不画 Graph。

## 曾考虑

- **把旧 Preview 留作第三种模式** — 否；Changes 已经覆盖“Working copy 挨着 diff”的同一意图，少一种布局。
- **History 严格照抄 GitHub Desktop（提交列表 \| 文件+diff）** — 否；复用 CommitGraph + 现有三列 Inspector \| Diff。
- **Preview 下 Graph 仍保留 WIP 行** — 否；Changes 标签才是 WIP 表面。
- **跨重启记住 History 标签** — v1 不做；首次总是 Changes。
- **把 Preview 设为默认布局** — 不在范围。
