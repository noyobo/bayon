# Bayon 文档索引

> 人读这份。Codex 和 Cursor 都从英文 [AGENTS.md](../AGENTS.md) 进入，其中包含共享主题约束。再读 [README.md](./README.md) 和相关 `.cursor/skills/`。不要找 `CLAUDE.md`。本仓 issue / PR / 评论只用英文；源码不写中文；文档中英双语。

[English](./README.md)

[内部使用指南](./guides/zh/guide/start/introduction.md) · [内部产品文档](./product/index.md) · [官网维护](../website/README.md)

## 文档分类

### 入门

1. **[根 README](../README-zh.md)** — 安装、命令、目录
2. **[开发](./Development-zh.md)** — 日常命令、demo 模式、Rust 引擎、AI 接入
3. **[上游](./Upstream-zh.md)** — `noyobo/angkorgit` 仍是上游 fork；本机路径在 `.env.local` 的 `UPSTREAM_CHECKOUT`

### 质量

1. **[质量清单](./Quality-Checklist-zh.md)** — 设计 → 测试 → 提交前 → CI
2. **[测试指南](./Testing-Guide-zh.md)** — 测试金字塔：单元 vs E2E
3. **[E2E 测试](./E2E-TESTING-zh.md)** — E2E 必须打生产包，禁止对着 `dev` 跑

### 规范

- [Diff 代码组织](./notes/diff-organization-zh.md) — model、document、layout、render 和 interaction 的职责归属。

1. **[编码规范](./Coding-Standards-zh.md)** — Fragment、无障碍、commit 格式
2. **[焦点与划选](./notes/focus-interaction-zh.md)** — 键盘框、列表浅底、标题、文字划选
3. **[列表样式](./notes/list-style-zh.md)** — Changes、commit 文件列表、提交图共用的内边距和圆角行浅底
4. **[列之间的方向键](./notes/column-arrows-zh.md)** — 左右在点名的列之间走，上下留在列表里
5. **[决策记录](./adr/)** — 难改的决定。[代码色跟着主题走](./adr/0028-code-color-follows-the-theme-zh.md)、[Standard 与 Preview 布局](./adr/0012-standard-and-preview-layouts.md)、[Preview 布局模式](./adr/0024-preview-layout-mode-zh.md)、[Changes / History 是唯一布局](./adr/0026-changes-history-is-the-only-layout-zh.md)、[Staged 是勾，不是分组](./adr/0027-staged-is-a-check-not-a-group-zh.md)、[Blame 是 file view](./adr/0003-blame-is-a-file-view.md)、[列表焦点框是键盘光标](./adr/0007-list-focus-ring-is-the-keyboard-cursor.md)、[File view 跟着列表光标走](./adr/0008-file-view-follows-the-list-cursor.md)、[大 Diff 直接画、按视口切行](./adr/0009-large-diffs-wait-for-show-diff.md)、[标识符 JetBrains / 句子 Inter+ss02](./adr/0010-identifiers-jetbrains-prose-inter-ss02-zh.md)

### 调研

1. **[GitHub Desktop Git 命令](./research/github-desktop-git-zh.md)** — dugite 场景 / argv 对照，供 Bayon 借鉴
2. **[WebStorm Diff 交互对照](./research/webstorm-diff-zh.md)** — Diff Viewer vs Bayon 分阶段（导航 / overview / code lens）
3. **[纯 Swift + 系统 git 成本](./research/swift-native-cost-zh.md)** — 仅 macOS 重写可行性 / 人月粗算（非 ADR）
4. **[Rust git 库](./research/rust-git-libs-zh.md)** — 引擎的 `git2` / `gix` 选型笔记（非 ADR）
5. **[语法高亮](./research/syntax-highlight-zh.md)** — 桌面端 syntect，demo 用 highlight.js；giallo 和 tree-sitter 包装不进（非 ADR）

### React 19.x

1. **[react/](./react/README.md)**（英文）— React 19 / 19.2 / 19.3 发行说明本地镜像 + 本仓用法（View Transitions 等）。改相关 API 前先读；挂在 [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md)。

---

## Skills

共享工作流放在 [`.cursor/skills/`](../.cursor/skills/)。Codex 通过 [`.agents/skills/`](../.agents/skills/) 的相对软链接发现同一份原稿。两者共用根目录 [AGENTS.md](../AGENTS.md) 的入口和主题 token 约束。`bayon-feat`、`bayon-fix`、`bayon-hotfix` 可以显式调用，`AGENTS.md` 也规定了哪些任务需要直接读取这三份工作流。由用户执行验证的规则优先于通用测试清单，Codex 不附加旧的 Cursor 署名。

| Skill | 何时用 | 要点 |
| --- | --- | --- |
| **bayon-hotfix** | 没 push 的本地改动 — 不算 bug，不开 issue，改原 commit | [SKILL.md](../.cursor/skills/bayon-hotfix/SKILL.md) |
| **bayon-feat** | 新能力 — 先有 issue | [SKILL.md](../.cursor/skills/bayon-feat/SKILL.md) |
| **bayon-fix** | 上游原有问题 — 先有 issue | [SKILL.md](../.cursor/skills/bayon-fix/SKILL.md) |
| **angkorgit-workflow** | 功能 / bug / PR | bun 命令、测试金字塔、husky 只管 format 不管 import |
| **angkorgit-frontend** | 改 UI / IPC / React 19.x | `ipc.ts` 必须同时写 demo 分支；颜色只用 token；交互元素四件套；[`docs/react`](./react/README.md) |
| **angkorgit-engine** | 改 Rust git | command 保持薄、阻塞走 `blocking()`、冲突返回 `OpOutcome` |
| **angkorgit-issue** | 用户要求起草或向上游提交讨论 | [SKILL.md](../.cursor/skills/angkorgit-issue/SKILL.md) |

新 git 操作要前后端一起改：Rust `core/` → 薄 command → `generate_handler` → `ipc.ts` + `demo.ts` → `git_engine.rs` 测试。

---

## 按任务找

### 加功能

1. **`/bayon-feat`** — 先有本仓 issue（可搜可建，标题正文用英文）— [workflow skill](../.cursor/skills/angkorgit-workflow/SKILL.md)
2. [质量清单](./Quality-Checklist-zh.md)。UI 看 frontend skill；git 操作再加 engine skill
3. 先写单元测试；只有关键用户路径才加 E2E
4. Commit 英文，末尾 `(#N)`。用户能看见的变化写 `CHANGELOG.md`

### 热修（没 push，我们自己引出的）

1. **不算 bug。** 分支还没 push。**不开新 issue。** 可选 `/bayon-hotfix`。
2. 改共享处。折进未 push 的 commit（改原提交）。用户能看见的变化写 `CHANGELOG.md`，不带 `(#N)`（除非已有票覆盖）。

### 修 bug

1. 仅当问题 **源自上游**。`/bayon-fix` — 先有本仓 issue（已有票就评论，不要另开）
2. [质量清单](./Quality-Checklist-zh.md) § 6：先截图。E2E「找不到元素」多半是缺 `role`，不是超时
3. 先写会失败的单元测试。Commit 英文，末尾 `(#N)`
4. 反复出现的坑，补一行到质量清单

### 开 PR / Review

1. 质量清单的 PR 段 + [编码规范](./Coding-Standards-zh.md)
2. 本地：`bun run format:check && bun run typecheck && bun test`

### 看懂代码

```
apps/desktop/src/          React（features/、components/、core/ipc.ts + demo.ts）
apps/desktop/src-tauri/    Tauri + git 引擎
packages/core/             纯 TS
tests/                     单元 + E2E
```

别名：`@/` → `apps/desktop/src`，`/core`，`/design-system`。

---

## 中英对照

| 中文 | 英文 |
| --- | --- |
| [README-zh.md](./README-zh.md) | [README.md](./README.md) |
| [Development-zh.md](./Development-zh.md) | [Development.md](./Development.md) |
| [Upstream-zh.md](./Upstream-zh.md) | [Upstream.md](./Upstream.md) |
| [Quality-Checklist-zh.md](./Quality-Checklist-zh.md) | [Quality-Checklist.md](./Quality-Checklist.md) |
| [Testing-Guide-zh.md](./Testing-Guide-zh.md) | [Testing-Guide.md](./Testing-Guide.md) |
| [E2E-TESTING-zh.md](./E2E-TESTING-zh.md) | [E2E-TESTING.md](./E2E-TESTING.md) |
| [Coding-Standards-zh.md](./Coding-Standards-zh.md) | [Coding-Standards.md](./Coding-Standards.md) |
| [research/github-desktop-git-zh.md](./research/github-desktop-git-zh.md) | [research/github-desktop-git.md](./research/github-desktop-git.md) |
| [research/webstorm-diff-zh.md](./research/webstorm-diff-zh.md) | [research/webstorm-diff.md](./research/webstorm-diff.md) |
| [research/swift-native-cost-zh.md](./research/swift-native-cost-zh.md) | [research/swift-native-cost.md](./research/swift-native-cost.md) |
| [research/rust-git-libs-zh.md](./research/rust-git-libs-zh.md) | [research/rust-git-libs.md](./research/rust-git-libs.md) |
| [notes/file-dock-interaction-zh.md](./notes/file-dock-interaction-zh.md) | [notes/file-dock-interaction.md](./notes/file-dock-interaction.md) |
| [notes/branch-menu-keyboard-zh.md](./notes/branch-menu-keyboard-zh.md) | [notes/branch-menu-keyboard.md](./notes/branch-menu-keyboard.md) |
| [notes/focus-interaction-zh.md](./notes/focus-interaction-zh.md) | [notes/focus-interaction.md](./notes/focus-interaction.md) |
| [notes/list-style-zh.md](./notes/list-style-zh.md) | [notes/list-style.md](./notes/list-style.md) |
| [notes/column-arrows-zh.md](./notes/column-arrows-zh.md) | [notes/column-arrows.md](./notes/column-arrows.md) |
| [TESTING_STRATEGY-zh.md](../TESTING_STRATEGY-zh.md) | [TESTING_STRATEGY.md](../TESTING_STRATEGY.md) |
| [根 README-zh.md](../README-zh.md) | [根 README.md](../README.md) |

约定：新人读 `*-zh.md`；Agent / CI / 对外仍以不带 `-zh` 的英文为准。改文档时两份一起改。

---

*更新：2026-09-20*
