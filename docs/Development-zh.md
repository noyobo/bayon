# 开发指南

[English](./Development.md)

快捷链接：[质量清单](./Quality-Checklist-zh.md) · [测试指南](./Testing-Guide-zh.md) · [编码规范](./Coding-Standards-zh.md) · [Skills](./README-zh.md#skills)

> 命令以根目录 `package.json` 为准：**bun**，不是 pnpm。英文版里的 pnpm / Vitest 已过时。

## 环境

- Node 20+，包管理器 **bun**（`packageManager` 已钉死版本）
- [rustup](https://rustup.rs) 的稳定版 Rust
- 本机有 `sccache` 时，`make start` / `make build-app` / `make release-mac` 会设 `RUSTC_WRAPPER`（不改全局 cargo config）。直接在 `src-tauri` 里跑 `cargo` 不会走缓存
- Tauri v2 系统依赖见 [官方列表](https://v2.tauri.app/start/prerequisites/)：
  - **macOS**：Xcode Command Line Tools
  - **Linux**：`libwebkit2gtk-4.1-dev` 等
  - **Windows**：WebView2 + MSVC

## 日常命令

| 命令 | 做什么 |
| --- | --- |
| `bun install` | 装依赖 |
| `make logo` | 生成 App / Dock 图标（PNG + icns + ico） |
| `make start` | 完整桌面应用，端口 `:1421`（前端 + Rust 热更新）。`make dev` 仍占 `:1420`。启动前清 coverage / 旧 crate，incremental 超过 1GB 才丢掉 |
| `make dev` | 只跑前端，浏览器里用 **demo 假数据** |
| `make docs` | Rspress 文档站（`website/`） |
| `bun typecheck` | 全仓库 TypeScript |
| `bun test` / `bun test --watch` | 单元测试（`bun:test`，不是 Vitest） |
| `bun test:e2e` | E2E（rstest + Playwright，要对着生产包） |
| `cd apps/desktop/src-tauri && cargo test` | git 引擎集成测试（真临时仓库） |
| `make build-app` | 本地 `.app`，`--debug`，复用 `make start` 的 `target/debug` |
| `make release-mac` | 发版：fat LTO + `.app` + DMG（另一份 `target/release`，依赖没变也会慢） |
| `make install-mac` | 把 `make release-mac` 编出的 release `.app` 拷到 `/Applications` 并启动 |
| `make prune-target` | 清 coverage 残留、旧 crate 名；incremental 超过 1GB 才删 |
| `make clean-target` | 删掉 `src-tauri/target`（下次 Rust 全量重编） |

## Demo 模式

`apps/desktop/src/core/ipc.ts` 用 `isTauri()` 判断是否在桌面里。浏览器里每一条 IPC 都由 `demo.ts` 回答：一份确定的合成仓库（约 400 commit、分支、合并、脏工作区默认 **merge** 冲突两文件 + Continue/Abort、可变更的 stage/discard、image/binary Diff、多 stash、两条 remote：`origin` 为 HTTPS、`upstream` 为 SSH，用来看 Edit remotes 和 Push to / Pull from）。**做 UI 用这个**；CI 的 Playwright 也走这条路。完整对照表见 `.cursor/skills/angkorgit-workflow/SKILL.md` Demo fixtures。

连续 Multi-diff 验证：在浏览器 demo 中打开 Bayon，切到 History，点击 `feature/lanes` 分支尖端。第一个文件高于视口；在代码上滚动到下一个文件，再检查左右对比、换行、整文件模式、折叠吸顶标题，以及首尾文件的 `[` / `]` 跳转。整个文件栈负责纵向滚动；`DiffViewer.viewportRef` 提供共享视口，`scrollRef` 限定各文件的文本选择范围。文件布局变化时，会刷新所有文件的可见行范围。

## 改 Rust 引擎

代码在 `apps/desktop/src-tauri/src/core/`，一个领域一个模块。

- `commands.rs` 保持薄：解析参数、调 `core::*`、返回 serde 类型
- 所有会堵线程的 IO 走 `blocking()`（内部是 `spawn_blocking`）
- 可能把仓库停在半截的操作（merge / rebase / cherry-pick）返回 `OpOutcome`，`status: "conflicts"`，**不要当 error 扔**
- 每个新引擎函数在 `tests/git_engine.rs` 加集成测试

完整步骤见 skill `angkorgit-engine`。

## 加 AI 供应商

1. 在 `packages/core/src/ai/providers.ts` 写适配器（大约一个函数）
2. 登记到 `createAiProvider` 和 `AI_PROVIDER_PRESETS`
3. 设置页、能力、传输会自动接上

本机 CLI 智能体（Claude Code、Codex、Gemini CLI、OpenCode）走另一条：`packages/core/src/ai/cliAgents.ts` 的 argv/stdin，以及 `apps/desktop/src-tauri/src/ai_cli.rs` 的二进制白名单。

## 发版

打 `v*` tag 并 push：`.github/workflows/release.yml` 用 `tauri-action` 打 macOS 通用包、Windows、Linux，挂到 GitHub draft release。
