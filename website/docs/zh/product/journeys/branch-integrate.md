---
description: 旅程 — 切换分支、合并或变基、与远程 Fetch/Pull/Push。
---

# 分支与集成

## 1. 用户目标

换到正确的线上工作，或把别人的提交合进来，并与远程对齐。

## 2. 何时进入

- 开始新任务要换分支  
- 本地落后 / 超前于远程  
- 需要把 `main`（或其它分支）合入当前线  
- 需要拣一两个提交过来  

## 3. 主路径

```mermaid
flowchart TD
  Start[在工作区或图上] --> Intent{意图?}
  Intent -->|换分支| Switch[选择目标分支]
  Intent -->|取远程| Fetch[Fetch]
  Intent -->|拉入| Pull[Pull]
  Intent -->|推送| Push[Push]
  Intent -->|合并| Merge[选来源合并到当前]
  Intent -->|变基| Rebase[选目标变基]
  Intent -->|拣选| Cherry[Cherry-pick 提交]
  Switch --> Dirty{工作区有未提交变更?}
  Dirty -->|是| Carry[引导：携带 / 暂存后再切 / 取消]
  Dirty -->|否| OnBranch[已在目标分支]
  Carry --> OnBranch
  Fetch --> Updated[远程引用更新]
  Pull --> Conflict{冲突?}
  Merge --> Conflict
  Rebase --> Conflict
  Cherry --> Conflict
  Conflict -->|是| Recover[进入冲突恢复旅程]
  Conflict -->|否| Done[回到干净可继续状态]
  Push --> PushOk{成功?}
  PushOk -->|否| Auth[引导凭证或权限]
  PushOk -->|是| Done
```

### 切换分支

1. 选出目标分支。  
2. 若有未提交变更：明确三选一 —— **带着变更切** / **先 stash** / **取消**。  
3. 成功后图与工作区反映新分支。  

### 同步

1. **Fetch**：只更新远程视图，不改工作区。  
2. **Pull**：取回并合入当前分支；冲突则进入恢复。  
3. **Push**：推送当前分支；需设上游时一次说清。  

### 集成

1. **Merge**：来源合入当前；保留合并提交心智简单。  
2. **Rebase（常用）**：当前变基到某引用；完整交互变基不作为主推。  
3. **Cherry-pick**：少量提交；大批量不鼓励。  

## 4. 分支与异常

| 情况 | 引导原则 |
| --- | --- |
| 强制推送 | 不放在主按钮；确认文案说清会改远程历史 |
| 删除未合并分支 | 二次确认 |
| 拉取/合并中冲突 | 横幅显示进行中操作 + 入口到恢复 |
| 想中止 | 随时可 Abort 回到操作前（在 Git 允许的前提下） |

## 5. 成功标准

- 用户始终知道：**当前分支名**、**相对远程超前/落后**（在信息可得时）。  
- 脏工作区切分支时，不会默默丢掉改动。  
- 冲突时自动衔接到 [冲突恢复](./conflict-recover)，不丢在空白页。  

## 6. 产品边界

- 不做分支策略机器人（自动删远程、复杂保护规则 UI）。  
- 交互式 rebase / 拖拽改写历史 → Later，不在本旅程主路径宣传。  
- 账号中心不是同步的前置课。配了 SSH 就该能 Push；不想登录托管账号是正常用法。
