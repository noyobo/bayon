# 纯 Swift + 系统 git 重写成本评估

[English](./swift-native-cost.md)

> **用途**：评估把 AngKorGit 重写成纯原生 macOS 应用（Swift / SwiftUI），并通过 PATH 上的系统 `git`（如 2.55）驱动，替代 Tauri + React + libgit2 的成本与可行性。不是 ADR，供后续立项决策。
>
> **整理日期**：2026-09-20
>
> **默认假设**：仅 macOS（放弃 Win/Linux）；PATH git + 最低版本门禁；不捆绑 git 二进制。

---

## 结论（先看这个）

**可行，但接近从零再做一个同等产品。** 系统 git（仓库已要求 ≥2.36 以跑 `git hook run`；2.55 完全够用）与 [GitHub Desktop / dugite 模型](./github-desktop-git-zh.md)一致；省不掉的是 **整棵 UI + 领域状态机 + ~140 条 git 场景的解析层**，不是「把 libgit2 换成 `Process`」就能完事。

粗算（1 名熟悉 SwiftUI + git 产品的全职工程师，做到**接近当前功能 parity**、可日常自用）：

| 范围 | 人月 | 说明 |
| --- | --- | --- |
| MVP（开仓、status、log/graph 简版、diff、commit、fetch/push、基础分支） | **3–5** | 可演示，不是现产品 |
| 核心 parity（含 hunk/line stage、conflict UI、worktree、hooks、签名、rebase/cherry-pick + OpOutcome） | **8–12** | 对标现在「能干活」的主体 |
| 全量 parity（AI、forge/PR、embedded terminal、updater、现有 UX 细节与 boot Tip Frame 级打磨） | **14–20+** | 接近再写一遍现仓库 |

现仓库累计投入若按「定型产品」理解，Swift 重写大约是 **再付 0.7–1.2× 同等工程量**，且 **Win/Linux 直接归零**。

---

## 当前资产（重写时几乎搬不走）

```mermaid
flowchart LR
  subgraph today [Today]
    React["React UI ~38k LOC"]
    IPC["ipc.ts ~134 methods"]
    Rust["Rust core ~13k + libgit2"]
    CoreTS["packages/core algorithms"]
  end
  subgraph swift [Swift rewrite]
    SwiftUI["SwiftUI/AppKit UI"]
    GitExec["git Process wrapper"]
    Parsers["porcelain/NUL parsers"]
  end
  React -->|rewrite| SwiftUI
  Rust -->|rewrite as CLI| GitExec
  IPC -->|new types| Parsers
  CoreTS -->|port algorithms only| SwiftUI
```

| 层 | 规模 | 到 Swift |
| --- | --- | --- |
| React 前端 [`apps/desktop/src`](../../apps/desktop/src) | ~38k LOC，18 个 features | **整棵重写**（SwiftUI/AppKit） |
| Rust 引擎 [`apps/desktop/src-tauri/src/core`](../../apps/desktop/src-tauri/src/core) | ~19 模块，几乎全 `git2`；[`proc::git`](../../apps/desktop/src-tauri/src/proc.rs) 仅 hooks/LFS/credential/stash 回退 | **整棵重写为 CLI 包装** |
| IPC 面 [`ipc.ts`](../../apps/desktop/src/core/ipc.ts) | ~134 async 方法 / ~100 Tauri commands | 变成 Swift 内部 API；契约要重定 |
| [`packages/core`](../../packages/core) | graph layout、forge URL、conflict/diff 纯逻辑 | **可移植算法**（手迁 Swift），不能链 TS |
| 测试 | `git_engine.rs` ~100+ 集成测；unit ~118 文件 | **重写**（Swift Testing / XCTest + 真 git fixture） |
| Demo / 浏览器路径 | [`demo.ts`](../../apps/desktop/src/core/demo.ts) ~2.8k 行 | macOS 原生一般不需要；可砍 |

产品面参考 [`apps/desktop/CONTEXT.md`](../../apps/desktop/CONTEXT.md)：Graph、Working copy、Diff/Blame、Conflict resolver、forge、terminal、AI、worktrees……都是独立大块。

---

## 系统 git 2.55：能不能用？

**能，而且比继续绑 libgit2 更贴近 GitHub Desktop。**

- 仓库已要求 **PATH 上 git ≥ 2.36**（[`README.md`](../../README.md)：`git hook run`）；2.55 覆盖 hooks、worktree porcelain、merge-tree、rebase backend 等。
- 现成蓝图：[github-desktop-git-zh.md](./github-desktop-git-zh.md)（~40+ 场景 argv、NUL/`-z`、credential trampoline、exit code 白名单）。
- **两种策略**：
  - **跟系统 PATH 的 git**（本文默认）：安装包小、行为与用户 CLI 一致；风险是版本碎片（仍要设最低版，如 2.40/2.45）与「用户装了很怪的 git」。
  - **捆绑 git**（dugite 式）：版本钉死、行为可测；包体积 + 签名/公证成本上升。

建议默认：**PATH git + 启动时版本门禁**（与现 hooks 策略一致），不自带二进制，除非要做 App Store / 无 Homebrew 用户。

CLI 相对 libgit2 的真实成本不在「能不能调」，而在：

1. **稳定解析**：`status --porcelain=2 -z`、自定义 `log` format、`diff`/`apply` stdin、冲突时 `:2:`/`:3:` + `*_HEAD`。
2. **进程与并发**：每次 refresh 多进程；大仓 status/log 要队列、取消、缓存（今日 libgit2 进程内更省）。
3. **语义对齐**：现有 [`OpOutcome`](../../apps/desktop/src-tauri/src/core/types.rs)（`ok` / `conflicts` / `up_to_date` / `fast_forward`）和 [`operation.rs`](../../apps/desktop/src-tauri/src/core/operation.rs) journal（多 commit cherry-pick/revert）要在 exit code + `.git` 状态文件上重做。
4. **难场景**：交互 rebase、行级 stage（`git apply --cached`）、签名提交、LFS smudge、credential helper（防递归）、watcher 与 UI 刷新节流。

这些 Desktop 都做过；调研文档已经列了清单，**不是未知领域，是已知苦活**。

---

## 成本拆分（按子系统）

按「核心 parity」量级拆（人月，可并行则日历时间更短）：

1. **Git exec 内核**（统一 `git(args)`、env、credential、进度、错误分类）— **1.5–2.5**  
   直接抄 Desktop 模式 + research doc。
2. **日常读写**（repo open、status、diff、stage/discard/hunk/line、commit、hooks、blame）— **2–3**
3. **历史 / Graph**（revwalk 数据 + Swift 侧 lane 绘制；可迁 [`packages/core` graph](../../packages/core)）— **1.5–2.5**
4. **网络与分支**（fetch/pull/push、merge/rebase、cherry-pick、OpOutcome、worktree）— **2–3**
5. **冲突三方 UI** — **1–1.5**
6. **App 壳**（SwiftUI 布局、菜单、设置、keychain accounts、文件监视、PTY 终端）— **2–3**
7. **Forge / AI / 打磨与回归** — **2–4**（可砍 scope）

**不可用「复用 React」省时间**：WebView 嵌 Swift 就不是「纯原生」；纯原生 = UI 全重写。

**可省的**：demo 模式、跨平台 CI 矩阵、Tauri/Rspack 工具链、Win 路径/编码坑。

---

## 相对「继续维护现仓库」的取舍

| | 继续 Tauri + libgit2 | Swift + 系统 git |
| --- | --- | --- |
| 平台 | macOS / Win / Linux | **仅 macOS**（默认假设） |
| UI 手感 | Web 像素控、冷启动已打 Tip Frame | 真原生控件、辅助功能、能耗通常更好 |
| Git 行为 | libgit2 ≠ 用户 CLI 边角 | **与本机 git 一致**（大卖点） |
| 工程债 | 已定型、CI/测试在 | 新栈从零；旧资产算法级可迁 |
| 团队技能 | 现有 React/Rust | 需 SwiftUI 产能 |

若目标是「macOS 体验极致 + 跟系统 git 完全一致」，Swift 有意义。  
若目标是「少花钱继续迭代已定型产品 / 保留 Win·Linux」，**不要重写**；最多在现引擎里扩大 `proc::git()` 占比（hybrid），那是另一条小一个数量级的路。

---

## 建议决策默认（本评估采用）

- **平台**：macOS only（Swift 纯原生的自然边界）。
- **Git**：PATH 上系统 git，最低版本门禁（建议 ≥2.40，本机 2.55 已满足）；不捆绑。
- **UI**：SwiftUI 为主，必要时 AppKit（graph/diff 性能热点）。
- **不做**：把现有 React 塞进 WKWebView 冒充原生；不做 Win/Linux 并行。

---

## 若真要开干：最小验证（2–3 周 spike，非全量重写）

在决定 8–12 人月之前，只验证三块高风险：

1. `status -z` + 大仓刷新延迟 vs 现 libgit2
2. hunk/line stage 经 `git apply` 的正确性
3. Graph：CLI `log` 喂数据 + Swift 绘制一屏流畅度

不过关再停；过关再谈 MVP。

---

## 待后续拍板

- [ ] 是否接受 macOS-only（放弃 Win/Linux）？
- [ ] PATH 系统 git + 版本门禁，还是捆绑 git？
- [ ] 若倾向重写：先做 2–3 周 spike，再承诺全量 parity。

---

## 不在本次范围

不写代码、不开 issue、不改架构。本笔记是 **成本与可行性判断**，供决定是否立项。
