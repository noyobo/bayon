---
description: 安装依赖，以 Demo 模式或 Tauri 运行 Bayon，并开发官网。
---

# 从源码运行

## 应用开发

在仓库根目录：

```bash
bun install
bun run dev          # 浏览器 Demo 模式
bun tauri:dev        # 完整桌面应用
```

## 官网

本站位于 `website/`，基于 [Rspress](https://rspress.rs/)。**一键启动用 `make docs`**。

```bash
make docs                # rspress dev（唯一推荐入口）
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

## 下一步

- 仓库内的 [中文文档索引](https://github.com/noyobo/bayon/tree/main/docs)（`*-zh.md`）
- 在 [noyobo/bayon](https://github.com/noyobo/bayon/issues) 讨论产品问题
