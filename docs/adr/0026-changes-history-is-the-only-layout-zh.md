# Changes / History 是唯一工作区布局

**取代** [0012](./0012-standard-and-preview-layouts.md) 的双模式，以及 [0024](./0024-preview-layout-mode-zh.md) 里「第二种 StatusBar 布局 / 默认仍是 Standard」。0024 的 Changes / History 形态保留。

Standard（Graph | Inspector | Diff）删掉。工作区就是 0024 的 Preview：

| 表面 | 形态 |
| --- | --- |
| **Changes** | 左侧（Changes \| History 标签 + Working copy）\| File view。WIP 在这里。 |
| **History** | 左侧（标签 + CommitGraph，无 WIP 行）\| Inspector \| File view。MultiDiff 打开时去掉 Inspector。 |

`previewSurface` 仍只在会话内有效，重新加载后落在 **Changes**。不再有 `workspaceLayout` 偏好。StatusBar 只留一个 Reset layout（左右 `32% / 68%`，以及 History 里 Inspector \| Diff 的默认比例）。已存的 `workspaceLayout` 在下次保存 UI 状态时丢掉。旧的 `mode: 'standard'` 冷启动戳按这个布局读，画出 Changes 的两块板。

Graph 不画 WIP 行。`showsWorkingCopy` 只看表面（[0025](./0025-inspector-subject-is-explicit-zh.md)）。

## 考虑过的方案

- **StatusBar 图标后面留着 Standard** — 否决。日常使用里三列 Graph 是慢路径；要看 commit 时 History 已经是那组 island。
- **History 的 Graph 上留 WIP 行** — 否决。Working copy 是 Changes。
