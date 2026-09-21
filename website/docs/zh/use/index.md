---
description: Bayon 是什么、适合谁 — IDE 旁边的 Git 搭档。
---

# Bayon 是什么

**Bayon** 是面向 macOS、Windows 与 Linux 的桌面 Git 客户端。

**Git，去掉多余的。**

你在 **VS Code、Cursor、JetBrains** 里写代码；Bayon 负责 IDE 之外那一段 —— 看变更、Diff、挑选、提交、分支、同步、冲突，以及需要时再看历史。把这些事做到清楚、快、少打扰。

## 适合谁

- 主要用外部 IDE 编程，需要顺手的 Git 管理与 Diff 的人  
- 不想在 Git 客户端里再养一个编辑器或账号宇宙的人  
- 配了 SSH 就能推代码、不想先登录托管账号的人  

## 不适合谁（也没关系）

- 想在 Git 客户端里直接写业务代码  
- 需要完整的托管站管理台（CI、Issue、组织治理）  

写代码请留在你的 IDE。Bayon 把旁边那一段 Git 做到极致。

## 你每天怎么用

见 [日常使用](./everyday)。若想先建立心智模型，见 [核心概念](./concepts)。

```mermaid
flowchart LR
  Ide[IDE写代码] --> Bayon[Bayon看变更]
  Bayon --> Diff[Diff与提交]
  Diff --> Sync[同步]
  Bayon --> History[需要时看历史]
  Sync --> Conflict[有冲突就解决]
  Conflict --> Ide
```

## 设计取向

- **简单即极致**：少一步好过多个开关  
- **IDE 搭档，不是第二 IDE**：注意力在外部编辑器；Bayon 管 Git  
- **改代码在你的编辑器**：一键打开外部工具，不在 Bayon 里写业务代码  
