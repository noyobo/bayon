---
description: 旅程 — 在提交图与检视区搞清楚历史与文件改动。
---

# 历史检视

## 1. 用户目标

回答：「这个改动是什么时候来的？改了哪些文件？某文件一路怎么变的？」

## 2. 何时进入

- 在提交图上浏览  
- 代码评审前自己先看历史  
- 从某个文件追责任或演进（Blame / 文件历史）  

## 3. 主路径

```mermaid
flowchart TD
  Graph[浏览提交图] --> Scope{范围?}
  Scope -->|当前分支| BranchView[当前线]
  Scope -->|全部| AllView[全部分支]
  BranchView --> Select[选中一次提交]
  AllView --> Select
  Select --> Inspect[检视区：说明与文件列表]
  Inspect --> OpenFile[打开某文件 Diff]
  OpenFile --> Deeper{还要更深?}
  Deeper -->|行责任| Blame[Blame]
  Deeper -->|文件演进| FileHistory[文件历史]
  Deeper -->|否| Done[得到答案]
  Blame --> Done
  FileHistory --> Jump[跳回图上对应提交]
  Jump --> Select
```

### 步骤

1. 在图上滚动、搜索或过滤，找到目标提交。  
2. 选中后，检视区展示说明与文件列表。  
3. 打开文件看 Diff。  
4. 需要时：对该文件做 Blame，或打开文件历史再跳回图。  

## 4. 分支与异常

| 情况 | 引导原则 |
| --- | --- |
| 超大 Diff | 先给概要，按需展开，避免一进来卡死 |
| 二进制 / 图片 | 说明无法文本 Diff；图片可预览则预览 |
| 找不到提交 | 搜索与作者过滤；不假装「智能猜」 |

## 5. 成功标准

- 选中提交与检视区**始终一致**（用户不会怀疑「我看的是不是这个」）。  
- 从图到文件 Diff ≤ 两次明确操作。  
- Blame / 文件历史是增强，**不挡**「点提交看改动」主路。  

## 6. 产品边界

- 不做托管站上的 PR 讨论流、CI 红绿板。  
- 不做仓库级代码搜索引擎。  
- 历史改写（交互 rebase 等）不属于「检视」旅程。
