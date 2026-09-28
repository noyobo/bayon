# Rust git 库 — 选型笔记

[English](./rust-git-libs.md)

> **用途**：记下 Bayon 用哪套 Rust git 库、另一套实际能做什么、以及什么时候重开这次选择。选型笔记，不是 ADR。
>
> **整理日期**：2026-09-28
>
> **来源**：Bayon 引擎（`apps/desktop/src-tauri`，`git2` 0.20，开启 `vendored-libgit2` 与 `vendored-openssl`）。当天读的 gitoxide `main` 上的 `crate-status.md` — 那是上游自己的清单，勾上的是底层积木，不是一条做完的 `git` 命令。把写操作迁到本机 `git` 的六刀草案在 [git-cli.md](../specs/git-cli.md)，是搁置的方向，不是这次选型。

---

## 选型

**日常闭环留在 `git2`（libgit2）。** status、graph、diff、blame、stage、commit、checkout、merge、rebase、cherry-pick、stash、fetch、push 继续在进程内做。

PATH 上的系统 `git` 只补 libgit2 不做的事，引擎已经在调：`git hook run`、checkout 之后的 Git LFS smudge、`git credential fill` / `approve`、脏 index 时的 stash 回退。hook 仍要求 git ≥ 2.36。

**不把引擎迁到 `gix`。** 它是唯一的纯 Rust git 实现，覆盖不了 Bayon 已经在跑的写闭环。

**不把这条写闭环当成一个项目迁到 `git` 二进制。** 只有某一处 libgit2 补丁比把这一条交给 `proc::git()` 更贵时，才迁这一条。

## 两套实现

Rust 里能撑起 git 客户端的库有两个。`git2` 绑定 C 库 libgit2。`gix`（gitoxide）是 Rust 重写。`auth-git2`、提交说明解析、子进程包装都不是第三套实现。

| | `git2` 0.20（Bayon 现在） | `gix`（gitoxide） |
| --- | --- | --- |
| 是什么 | 绑定 libgit2 | 纯 Rust |
| 构建 | 内置 libgit2 和 OpenSSL，要编 C | 普通 crate。无 C，无 OpenSSL |
| 许可证 | libgit2：GPL-2.0 with Linking Exception | MIT 或 Apache-2.0 |
| API | 多年稳定。Bayon 锁在 0.20；上游已有 0.21 线 | 小版本会打破调用方 |
| 谁在用 | 桌面客户端和工具链，包括本引擎 | Cargo 的部分读路径；Jujutsu 的本地 git 存储 |
| 强项 | checkout、merge、rebase、cherry-pick、stash、push 已经在进程内跑 | 对象库、pack、revwalk、status、diff、clone、fetch |
| 和用户 `git` 的差 | 真实存在，而且已经碰到（见下） | 更宽：写工作流在上游仍未勾上 |

Jujutsu 是这个缺口的实证。本地对象访问改到了 `gix`。push 和 fetch 改成子进程，因为 `gix` 做不了 push。

## 日常闭环

| 操作 | 本引擎里的 `git2` | `gix`（`crate-status.md`） |
| --- | --- | --- |
| status | 能。绑定不能中途停住遍历，所以启动戳不去猜脏工作区 | 能。index 对工作区、未跟踪文件、重命名 |
| history / graph | 能 | 能。revwalk、merge-base、describe |
| diff | 能，含 patch 文本 | 行级 diff、重命名、textconv。与 `git apply` 兼容的补丁、hunk 合并未勾 |
| blame | 能。未提交编辑要从 commit 读作者；`blame_buffer` 可能留下空作者 | 单文件标注。不含工作区改动，不含重命名跟踪 |
| stage / index | 能，含按行、按 hunk | 能读 index V2–V4。增删条目未勾 |
| commit | 能。签名把配置搜索指到空目录，因为 libgit2 忽略 `GIT_CONFIG_GLOBAL` | 能从 tree 建 commit。签名 commit 和 tag 未勾 |
| checkout / switch | 能。不跑外部 filter；`checkout.rs` 事后用系统 `git` 对这些路径做 smudge | 底层 checkout 有，含 `text`、`ident`、filter process。`switch` / `restore` / `reset` 的编排未勾，clean/smudge 也没接到 checkout 上 |
| merge，然后继续 | 能。冲突是 `OpOutcome`，不是错误 | blob、tree、多 merge-base 的 commit 合并有。写下 `MERGE_HEAD`、`--continue` / `--abort` 未勾 |
| rebase | 能，含 interactive todo | `gix-rebase` 是一张空清单 |
| cherry-pick / revert | 能。队列在 `operation.rs` | `gix-cherry-pick` 和 `gix-sequencer` 是空清单 |
| stash | 能 | `gix-stash` 是一张空清单 |
| fetch / clone | 能，带进度 | 能，含 shallow、协议 v2、进度 |
| push | 能。被拒绝的 ref 仍可能返回 `Ok`；`Remote::push` 不展开 `refs/tags/*` | send-pack 未勾 |
| hooks | 不做。引擎调用 `git hook run` | `gix-hook` 是一张空清单。`core.hooksPath` 未勾 |
| LFS | 不做。smudge 在 checkout 之后跑 | `gix-lfs` 还是设想 |
| 凭证 | SSH agent、发现的私钥、账号 token，然后 `git credential fill` | `gix-credentials` 去启动 `git credential` |
| worktree | 能建、能列 | 能打开、能建 linked worktree。移动、删除、修复未勾 |
| SHA-256 / reftable | 不是 Bayon 的路径 | 列在未完成的 Git 3.0 兼容里 |

## 不是第三选择

| crate | 角色 |
| --- | --- |
| `auth-git2` | 给 `git2` 补 SSH agent、私钥文件、credential helper。Bayon 自己写了这层回调 |
| 子进程工具包 | 跑用户的 `git` 再解析输出。行为和终端一致，每次调用一个进程 |
| `git-conventional`、`vergen` 一类 | 提交说明，或把版本写进二进制。不读写仓库 |

## 已经在 `git2` 上补过的缺口

这是留下的成本。下次再比，从引擎出发，而不是从 libgit2 的 README 出发：

- checkout 只跑内置的 `crlf` 和 `ident`。否则 Git LFS 仓库的工作区是指针文本，`git status` 仍显示干净（`checkout.rs`）。
- `Remote::push` 在服务器拒绝 ref 时可以返回 `Ok`，并且不展开 `refs/tags/*`（`remote.rs`）。
- `blame_buffer` 复制 commit id，未提交 hunk 上留下空作者（`blame.rs`）。
- 按 hunk 暂存时行号和补丁不一致；`isolate_hunk_for_apply` 在补这个偏移（`stage.rs`）。
- 签名忽略 `GIT_CONFIG_GLOBAL`（`sign.rs`）。
- status 绑定是一次完整遍历（`repo.rs`）。

## 何时重开

下面两条有一条成立，就重开这份笔记：

1. `crate-status.md` 勾上了 push、checkout/switch 编排、merge 的继续与中止（含 `MERGE_HEAD`）、以及 rebase。这四项没勾上之前，换成 `gix` 是用一张空清单替换已经能跑的写闭环。
2. Bayon 某一条操作的 libgit2 补丁，比把这一条交给 `proc::git()` 更贵。迁这一条。其余留在 `git2`。
