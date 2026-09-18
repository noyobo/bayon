# WebStorm Diff — 交互对照（调研笔记）

[English](./webstorm-diff.md)

> **目的**：对照 [WebStorm Diff Viewer](https://www.jetbrains.com/help/webstorm/differences-viewer.html) 与 AngKorGit Diff 面板的交互，并分阶段记录要借鉴什么。**不是 ADR** — 仅供参考；Phase 1 落地后再升格到 `docs/adr/`。
>
> **来源**：JetBrains Help（Diff Viewer；编辑器滚动条 / code lens）。AngKorGit 代码：`apps/desktop/src/features/diff/`（2026-09-18）。不依赖本机安装 WebStorm。
>
> **Issue**：[#107](https://github.com/noyobo/angkorgit/issues/107)

---

## 1. 心智模型

| 角色 | WebStorm | AngKorGit 现状 |
| --- | --- | --- |
| **地图** | 滚动条 overview 色条（变更 / 问题在哪） | `DiffMinimap` 变更色标 + 视口滑块 |
| **导航** | Previous / Next Difference（`Shift+F7` / `F7`） | `P` / `N` + 工具栏（`changeBlocks` + `scrollToFraction`） |
| **操作** | 行 gutter 三角（Accept / Append / Revert）；可编辑面板 | Stage / Unstage hunk 或行；文本 Diff 只读 |
| **窥视** | “Show code lens on scrollbar hover” — 预览视口外代码 | 无 |

WebStorm 把 **精确操作放在行 gutter**，滚动条只做 **粗定位**。Overview 色条不是复制/编辑主入口。因此长文件里 1–2px 色标「点击 + hover 复制」价值很低。

---

## 2. 对照表

| 关注点 | WebStorm | AngKorGit 现状 | 决策 |
| --- | --- | --- | --- |
| 上/下一处变更 | 工具栏 + `F7` / `Shift+F7`；可跳到下一脏文件 | `N` / `P`、工具栏；`changeIndex` + hunk 高亮 | **Phase 1** — 保持主导航；接通 minimap 当前色标 |
| Overview / minimap 色条 | 滚动条色标；可点跳转；非主编辑/复制 UI | 浮动 minimap 色标；**未**接 `changeIndex`；不可点 | **Phase 1** — 色条 **只读**；当前变更 = 脉冲 + 常亮 |
| 滚动条 code lens | 悬停预览远处代码 | 无 | **Phase 2** |
| 双栏 vs 单栏 | 内置切换；双栏可 **对齐** 变更（补空白） | `DiffViewToggle`；`pairHunkLines` 配对；无 JetBrains 式空白对齐 | **以后**（布局轮）— 不在 Phase 1–2 |
| 同步滚动 | 双栏设置 | Split 共用纵向虚拟列表 / 滚动父级 | **保持** |
| 折叠未改动 | Collapse Unchanged Fragments | Hunk / 整文件展开（`textDiffExpansion`） | **保持** 我们的 expand；Phase 1 不抄折叠 UI |
| 忽略空白 / 高亮粒度 | Diff & Merge 设置 | Word diff；无 ignore-whitespace 模式 | **以后** |
| 跨面板应用变更 | Chevron Accept / Append / Revert（改文件） | Working Copy **stage/unstage**（索引），不是「应用到另一缓冲」 | **不做** WebStorm chevron — 与 stage 模型冲突 |
| 可编辑 Diff | 右侧（本地）可编 | Diff 只读；编辑走外部编辑器等 | Phase 1–2 **不做** |
| 点 overview → 复制 unified 块 | 非产品主路径 | 曾考虑；长文件色标过小 | **不做** |
| 浮动 overlay 滚动条 | 原生 / 平台 | 自定义 macOS 风格滑块；挂载时藏原生条（`DiffMinimap`） | **保持** |
| 从 Diff 进 Blame | Gutter 菜单 Annotate | 独立 Blame 视图（[ADR 0003](../adr/0003-blame-is-a-file-view.md)） | **保持** 分离 |

---

## 3. 分阶段借鉴

### Phase 1 — 导航清晰

1. 以 **N/P**（及工具栏上/下）作为变更间主导航。
2. 把 **`activeIndex`**（来自 `changeIndex`）传入 `DiffMinimap`。
3. 索引变化时：overview 色标 **短脉冲 + 常亮**（`reduceMotion` → 仅常亮）。
4. Overview 色标保持 **只读**（不点击跳转、无 hover 复制浮层）。
5. File History 复用同一 minimap；在有 N/P 之前可不传 `activeIndex`。

**状态（2026-09-18）：** 1–4 已在 `DiffMinimap` / `DiffPanel` 落地（`activeIndex={changeIndex}`、`animate-minimap-tick`）。第 5 项仍延后。

### Phase 2 — 滚动条 code lens

1. 悬停 overlay 滚动条（非 scrubbing）时，按文件比例 **预览** 附近代码。
2. 须尊重虚拟列表、大 Diff 门闸（[ADR 0009](../adr/0009-large-diffs-wait-for-show-diff.md)）以及拖动锁。
3. 实现时另开 issue。

### 明确非目标（本调研）

- 可点 minimap 色标 + unified 块复制。
- WebStorm 式 Accept/Append chevron 改写对侧面板。
- 完整 “Align Changes in Side-by-Side Diff” 空白对齐重写。
- Phase 1 落地前把本文升格为 ADR。

---

## 4. 代码锚点

| 模块 | 路径 |
| --- | --- |
| Diff 壳 / N/P | `DiffPanel.tsx`（`changeBlocks`、`jumpChange`、`changeIndex`） |
| Minimap / overlay 滚动条 | `DiffMinimap.tsx` |
| 虚拟行 / 展开 | `VirtualDiff.tsx`、`textDiffExpansion.ts` |
| 视图模式 | `DiffViewToggle.tsx`、`features/ui/store.ts`（`diffView`） |
| File History | `FileHistoryPanel.tsx` |

---

## 5. 参考链接

- [Diff Viewer for files](https://www.jetbrains.com/help/webstorm/differences-viewer.html)
- [Editor basics](https://www.jetbrains.com/help/webstorm/using-code-editor.html)
- [Appearance](https://www.jetbrains.com/help/webstorm/settings-editor-appearance.html)
