---
description: Bayon 是什么 — 基于 React、Tauri 与 libgit2 的聚焦型跨平台 Git 客户端。
---

# 简介

Bayon 是面向 macOS、Windows 与 Linux 的现代 Git 客户端。

**Git，去掉多余的。**

别人追一百个功能，Bayon 只把最重要的二十五个做到极致 — 提交图、工作区、diff、blame、commit，以及你每天真正用到的流程。

## 技术栈

- **前端**：React 19.3 + TypeScript 7 + Rspack 2 + Tailwind CSS 4
- **后端**：Tauri v2 + Rust + libgit2
- **文档站**：Rspress 2（本包）

```mermaid
flowchart LR
  UI[React UI] --> IPC[IPC]
  IPC --> Engine[Rust + libgit2]
  Engine --> Git[(Git repo)]
```

## 环境要求

系统需要 **Git 2.36 或更高**，且在 `PATH` 中可用。仓库 hook 通过 `git hook run` 执行。更旧的 Git 上，Bayon 会拒绝操作，而不是假装 hook 已通过。

## 下一步

见 [快速开始](/zh/guide/start/getting-started)，了解本地开发与文档站命令。
