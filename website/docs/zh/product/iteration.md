---
description: 2026-09-21 体验 review 的迭代跟进 — 待产品确认后交给研发。
---

# 迭代跟进

> **状态：待产品 review。** 通过后研发按本文做，不另开方案。  
> 来源：Demo 第二轮体验（`bun run dev`），对照 [宪章](./index)、[对标](./vs-github-desktop)、[路线图](./roadmap) 里已经拍板的决定。  
> 本文不管排期日期，只管这一轮做什么、不做什么。

## 怎么用

1. 产品改下面表格里的「决定」。有异议就改这一列，不要在实现时再辩。  
2. 通过后，研发只做「动作」列。不在本文里的，不要顺手做。  
3. 做完用文末验收路径自测，不必等产品再走一遍 Demo。

## 已确认，本迭代不动

这些在第二轮里是对的，不要改回去。

| 看到的 | 决定 |
| --- | --- |
| 日常停在 Working Copy + Diff；History 才是提交列表，并有「回到 Working Copy」 | 图按需看。不要把图做回常驻栏 |
| 提交框默认关着；合并进行中时不能打开 | 保持可隐藏。不要假定用户配了 AI |
| `bayon` 合并条：正在合并谁、还剩几个冲突、Use ours / Use theirs / Open in Cursor / Abort | 冲突主路径保持。文案可以以后再人话化，本轮不改 |
| `spike` 显示 Not published — no upstream，且该状态不可点成「去登录」 | 同步不要求托管账号 |
| `assets/logo.png` 是可分辨的前后图 | 图片 Diff 保持能看 |
| 长路径列表分成两行，文件名完整（文件夹行可以中间省略） | 省略必须留住文件名 |
| 八个 Demo 仓的同步数字对得上（见下） | 状态矩阵保留，不要合成一个仓 |

| 仓库 | 应保持的状态 |
| --- | --- |
| bayon | `main`，脏 + 合并冲突，3↑2↓ |
| temple-ui | `beta`，脏、无冲突，4↑0↓ |
| shop-api | `develop`，干净，0↑4↓ |
| landing | `main`，干净，3↑2↓ |
| notes | `main`，干净，0↑0↓ |
| handbook | `main`，少量文档变更，0↑0↓ |
| spike | 本地分支、无 upstream，工作区干净 |
| api-gateway | 只出现在最近列表，路径缺失，打不开 |

## 离开主路径

方向上次已定，界面还在。本轮做掉。

| # | 现在 | 决定 | 动作 |
| --- | --- | --- | --- |
| 1 | 已去掉。底栏只留 Reset layout | **去掉** Standard。只留 Preview | 工作区是 Changes / History。Working Copy 与 History 仍是这两个页 |
| 2 | 顶栏在 Fetch / Pull / Push 旁边是一排图标：创建分支、打 tag、Stash、Pop、终端 | Core 三个同步留文字。创建分支可留在顶栏。其余低频收起 | Stash、Tag、Pop、终端进溢出菜单，不删能力 |
| 3 | 没配 AI 时，底栏一直挂着 Not tested | 未配置 AI 不得占主路径 | 没配置、也没打开提交框时，底栏不显示这条。配置入口留在设置里 |
| 4 | `spike`（无 upstream）、`shop-api`（只落后、工作区干净）仍有 Create pull request | PR 是可选旁路，不是同步的下一步 | 没有 upstream、或没有可推送的提交时，不显示 Create pull request。有可推送提交时可以留 |

## 补洞

第二轮新发现。不补的话，换仓之后 Diff 不可信。

| # | 现在 | 决定 | 动作 |
| --- | --- | --- | --- |
| 5 | `handbook` 的 `docs/glossary.md` 打开后是 `CommitGraph.tsx` 的代码 Diff | 点开的 Diff 必须就是该文件 | 轻量仓的每个路径用自己的 Diff，禁止套用 bayon 的 hunk |
| 6 | `temple-ui` 的变更列表几乎就是 `bayon` 那一份（只是没有冲突） | 换仓要像另一个仓库 | `temple-ui` 用自己的一小份文件，不要复用 bayon 的清单 |
| 7 | 一打开仓库，抓取时间立刻变成 Fetched just now | Demo 要能看出「刚抓过」和「有一会儿没抓」 | 自动 fetch 不要覆盖各仓预设的抓取时间；`shop-api` 应仍显示约 45 分钟前 |

## 本轮不做

- 不把提交框改成默认打开，也不做「生成说明」  
- 不把图做回 Working Copy 旁边的常驻栏  
- 不做账号中心，不把 Push 失败引导到「请登录」  
- 不改冲突条的按钮集合  
- 不新增同步矩阵仓库。那八个够覆盖 ahead/behind。`syntax-lab` 与 `commit-lab` 是观测仓，不参与 ahead/behind。  

## 验收

`bun run dev`，从仓库切换器依次打开：

1. **bayon**：无 Standard 开关；合并条仍在；底栏无 Not tested（未配置 AI 时）；长文件名完整。  
2. **temple-ui**：文件列表和 bayon 不是同一份；无冲突条；4↑0↓。  
3. **shop-api**：工作区干净；Pull 为 4；无 Create pull request。  
4. **landing**：工作区干净；Pull 2、Push 3。  
5. **handbook**：三个文档；点 `docs/glossary.md` 看到的是这份文档的 Diff，不是图组件源码。  
6. **spike**：Not published — no upstream；无 Create pull request。  
7. **顶栏**：Fetch / Pull / Push 有文字；Stash、Tag、终端不在主排。  
8. **History**：从 Working Copy 切过去能看提交列表，能回到 Working Copy。图不出现在 Working Copy。  
9. **commit-lab**：History 第一条是 `fix: typo`；带三个 tag 的那条 subject 是 `release: 1.1.0`。
