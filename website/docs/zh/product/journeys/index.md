---
description: Bayon 用户旅程全局地图 — 从欢迎页到日常开发闭环。
---

# 用户旅程 · 全局地图

Bayon 的产品形状不是功能菜单，而是几条每天会走的路。下面是全局视角；细节在子页。

## 全局闭环

```mermaid
flowchart TB
  Welcome[欢迎与最近仓库] --> OpenRepo[打开或克隆]
  OpenRepo --> Workspace[工作区主界面]
  Workspace --> WorkingCopy[查看与挑选变更]
  WorkingCopy --> Diff[阅读 Diff]
  Diff --> Commit[写说明并提交]
  Commit --> Sync[Fetch_Pull_Push]
  Workspace --> Graph[浏览提交图]
  Graph --> Inspect[检视提交与文件]
  Graph --> BranchOps[分支切换与集成]
  Sync --> Conflict{出现冲突?}
  BranchOps --> Conflict
  Conflict -->|是| Recover[冲突恢复]
  Conflict -->|否| Workspace
  Recover --> WorkingCopy
```

## 五条核心旅程

| 旅程 | 用户目标 | 文档 |
| --- | --- | --- |
| 开仓 | 进入一个可工作的本地仓库 | [打开与克隆](./open-repo) |
| 日常提交 | 把今天的改动干净地记上一笔 | [日常提交](./daily-commit) |
| 分支与集成 | 换线、合线、与远程对齐 | [分支与集成](./branch-integrate) |
| 历史检视 | 搞清楚「谁、何时、改了什么」 | [历史检视](./inspect-history) |
| 冲突恢复 | 卡住时知道怎么继续或撤出 | [冲突恢复](./conflict-recover) |

## 界面心智（用户语言）

不要用工程模块名教用户。对外与对内统一用这些概念：

| 概念 | 用户理解 |
| --- | --- |
| 欢迎页 | 还没进仓：最近仓库、打开、克隆 |
| 提交图 | 历史长什么样，我在哪 |
| 工作区 / 变更 | 还没提交的改动 |
| Diff | 具体改了哪几行 |
| 检视区 | 当前选中对象的详情（提交或工作区） |
| 同步 | 和远程交换提交 |

## 引导总原则

1. **默认走主路**：最常见选择放在最显眼处。  
2. **危险后置**：强制推送、硬重置、丢弃全部 —— 确认之后才出现。  
3. **卡住时说状态**：合并中 / 变基中 / 有冲突 —— 用户必须一眼看见「卡在哪」。  
4. **失败可理解**：权限、网络、路径 —— 说明下一步，不丢技术栈栈。  

跨旅程复用的决策点见 [触发与引导](../flows/)。
