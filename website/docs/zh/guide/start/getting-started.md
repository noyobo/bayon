---
description: 安装依赖，以 Demo 模式或 Tauri 运行 Bayon，并开发文档站点。
---

# 快速开始

## 应用开发

在仓库根目录：

```bash
bun install
bun run dev          # 浏览器 Demo 模式
bun tauri:dev        # 完整桌面应用
```

## 文档站

本站位于 `website/`，基于 [Rspress](https://rspress.rs/)。

```bash
make docs                # rspress dev（推荐）
bun run website          # 等同于 make docs
bun run website:build    # 生产构建 → website/doc_build
bun run website:preview  # 预览构建结果
```

或在包目录内：

```bash
cd website
bun run dev
bun run build
bun run preview
```

## AI 可读输出

生产构建启用 Rspress SSG-MD（`llms: true`）。输出目录包含 `llms.txt`、`llms-full.txt` 以及逐页 `.md`，方便 Agent 索引文档。

## 下一步

- 仓库内的 [中文文档索引](https://github.com/noyobo/bayon/tree/main/docs)（`*-zh.md`）
- 在 [noyobo/bayon](https://github.com/noyobo/bayon/issues) 讨论产品问题
