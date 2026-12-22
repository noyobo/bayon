---
description: Bayon 用户旅程全局地图 — 从欢迎页到日常开发闭环。
---

# 用户旅程 · 全局地图

Bayon 的产品形状不是功能菜单，而是几条每天会走的路 —— 而且这些路接在 **外部 IDE** 旁边：写代码在那边，管理与 Diff 在这边。

## 全局闭环

```mermaid
flowchart TB
  Ide[外部IDE写代码] --> Welcome[欢迎与最近仓库]
  Welcome --> OpenRepo[打开或克隆]
  OpenRepo --> Workspace[Preview主界面]
  Workspace --> WorkingCopy[查看与挑选变更]
  WorkingCopy --> Diff[阅读Diff]
  Diff --> Commit[写说明并提交]
  Commit --> Sync[Fetch_Pull_Push]
  Workspace --> History[History按需看图]
  History --> Inspect[检视提交与文件]
  History --> BranchOps[分支切换与集成]
  Sync --> Conflict{出现冲突?}
  BranchOps --> Conflict
  Conflict -->|是| Recover[冲突恢复]
  Conflict -->|否| Ide
  Recover --> WorkingCopy
  Commit --> Ide
```

## 五条核心旅程

| 旅程 | 用户目标 | 文档 |
| --- | --- | --- |
| 开仓 | 进入一个可工作的本地仓库 | [打开与克隆](./open-repo.md) |
| 日常提交 | 把今天的改动干净地记上一笔 | [日常提交](./daily-commit.md) |
| 分支与集成 | 换线、合线、与远程对齐 | [分支与集成](./branch-integrate.md) |
| 历史检视 | 搞清楚「谁、何时、改了什么」 | [历史检视](./inspect-history.md) |
| 冲突恢复 | 卡住时知道怎么继续或撤出 | [冲突恢复](./conflict-recover.md) |

## 界面心智（用户语言）

不要用工程模块名教用户。对外与对内统一用这些概念：

| 概念 | 用户理解 |
| --- | --- |
| 欢迎页 | 还没进仓：最近仓库、打开、克隆 |
| 提交图 / History | 需要时再看：历史长什么样 |
| 工作区 / 变更 | 日常主界面：还没提交的改动 |
| Diff | 具体改了哪几行 |
| 检视区 | 当前选中对象的详情（提交或工作区） |
| 同步 | 和远程交换提交 |

## 引导总原则

1. **默认走主路**：最常见选择放在最显眼处。
2. **危险后置**：强制推送、硬重置、丢弃全部 —— 确认之后才出现。
3. **卡住时说状态**：合并中 / 变基中 / 有冲突 —— 用户必须一眼看见「卡在哪」。
4. **失败可理解**：权限、网络、路径 —— 说明下一步，不丢技术栈栈。

跨旅程复用的决策点见 [触发与引导](../flows/index.md)。
