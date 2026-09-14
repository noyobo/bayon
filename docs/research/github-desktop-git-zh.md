# GitHub Desktop — Git 命令用法（调研笔记）

[English](./github-desktop-git.md)

> **用途**：梳理 [GitHub Desktop](https://github.com/desktop/desktop) 如何通过 shell 调用 Git，供 AngKorGit（libgit2 / Tauri）后续对照借鉴。不是 ADR，仅作参考。
>
> **源码**：本地 checkout `…/github/desktop`，主目录 `app/src/lib/git/`。若要据此争论行为，请再对一下上游。
>
> **整理日期**：2026-09-14

---

## 1. 架构

Desktop **产品路径不用 libgit2**，用 **[dugite](https://github.com/desktop/dugite)**（捆绑 Git 二进制）。

| 层 | 行为 |
| --- | --- |
| 入口 | `app/src/lib/git/core.ts` 的 `git(args, path, name, options?)` |
| 执行 | dugite `exec`（缓冲）。`spawnGit` 存在但**几乎无调用方** |
| 环境（每次） | `TERM=dumb` + trampoline 凭证 + 可选 hooks / proxy / LFS progress |
| 错误 | `successExitCodes` / `expectedErrors` 白名单；auth、冲突、「不是仓库」常为预期 |
| 进度 | `--progress` + stderr 解析；LFS 用 `GIT_LFS_PROGRESS` 临时文件 |
| 长路径列表 | **stdin + `-z`**（避开 Windows argv 限制） |

`git()` 包装：默认成功码 `{0}` → 截取 ≤256KB 终端输出供错误/UI → `withHooksEnv` → `withTrampolineEnv` → `GitPerf.measure` → dugite `exec`。除非 exit/error 在白名单，否则抛 `GitError`。

对外 re-export：`app/src/lib/git/index.ts`。

---

## 2. 场景 → 命令

### 日常刷新

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| Changes / 冲突刷新 | `status --porcelain=2 -z --branch`（± `--untracked-files=all`、`--no-optional-locks`） | exit 128 → 非仓库；并读 `.git/*_HEAD` / rebase / cherry-pick 文件 |
| 历史图 | `log` + 自定义 NUL format（`git-delimiter-parser`） | `--no-show-signature --no-color` |
| 分支列表 | `for-each-ref` / `branch` + format | `refs/heads` + `refs/remotes` |
| ahead / behind | `rev-list --left-right --count <range>` | 角标 |

### Diff / 暂存

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| 提交 / WD / 区间 diff | `diff` / `log … --patch-with-raw -z` | WD 一律 `--no-ext-diff` |
| 未跟踪文件 | `diff --no-index -- /dev/null <path>` | 成功 0\|1 |
| 选择性暂存 | `update-index -z --stdin`（± `--add` / `--remove` / `--force-remove`） | 按 UI 勾选重建 index |
| 行级暂存 / 丢弃 | `apply --cached\|… --unidiff-zero --whitespace=nowarn -` | stdin 喂生成 patch |
| 丢弃路径 | `checkout-index -f -u -q --stdin -z` 或 `checkout HEAD -- paths` | 批量走 stdin |
| staged vs HEAD | `diff-index --cached --name-status --no-renames -z HEAD` | 未出生 HEAD 回退 NullTree SHA |
| 残留冲突标记 | `diff --check` | 成功 0\|2 |
| blob / 冲突 stage | `show <commitish>:<path>`（buffer）；`:2` / `:3` | 图片 / 二进制 |

### 网络

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| Fetch | `fetch ±--progress --prune --recurse-submodules=on-demand <remote>` | auth + proxy |
| Fetch 后本地 tracking FF | `fetch . --show-forced-updates --no-write-fetch-head --stdin` | stdin `upstream:ref`；`GIT_REFLOG_ACTION=pull` |
| Push | `push <remote> <refspec> ±--set-upstream ±--force-with-lease ±--progress` | 拦截 `pre-push`；LFS progress |
| Pull | `[-c rebase.backend=merge] pull ±--ff --recurse-submodules ±--progress` | 仅当用户未设 `pull.ff` 才注入 `--ff` |
| Clone | `[-c init.defaultBranch=…] clone --recursive ±-b … -- <url> <path>` | `GIT_CLONE_PROTECTION_ACTIVE=false` |
| 待推 tag | `push --dry-run --porcelain --follow-tags --no-verify` | 走网络 dry-run，不做本地猜测 |

### 分支 / 提交 / stash

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| 切换 / 从远程建本地 | `checkout ±--progress <name> ±-b <local>` | 随后 `submodule update` |
| 游离提交 | `checkout <sha>` | |
| 冲突 ours/theirs | `checkout --ours\|--theirs -- <path>` 再 `add` / `rm` | rebase 时 UI 标签要小心映射 |
| Commit / amend | `commit -F -`（± `--amend` `--no-verify` `--signoff` `--allow-empty`） | **总是**先清空 staging 再按勾选 stage |
| 完成 merge commit | `commit --no-edit --cleanup=strip` | |
| 分支 CRUD | `branch` / `-m`/`-M` / `-D`；远程删除 `push remote :branch` | 仅大小写改名会重试 `-M` |
| 切分支自动 stash | `stash push -m '!!GitHub_Desktop<branch>'` | 消息里带标记；列表用 `log -g refs/stash` |

### 多步操作 / 冲突

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| Merge / squash-merge | `merge ±--squash ±--no-verify <branch>` | 状态靠 `MERGE_HEAD` / `SQUASH_MSG` |
| 无触碰 WD 的 merge 预览 | `merge-tree --write-tree --name-only --no-messages -z <ours> <theirs>` | tree id 后 NUL 个数 = 冲突文件数 |
| Rebase | `[-c rebase.backend=merge] rebase <base> <target>` | 强制 **merge** 后端（不支持 apply） |
| 交互 rebase（squash/reorder） | `sequence.editor=cat todo >` + `rebase -i` | 假 editor；todo 由应用写 |
| Continue / abort | `rebase --continue\|--skip\|--abort`；`GIT_EDITOR=:` | 进度来自 stderr + `.git/rebase-merge/*` |
| Cherry-pick | `cherry-pick … --empty=keep -m 1` | 状态靠 `CHERRY_PICK_HEAD` |
| Revert | `revert ±-m 1 <sha>` | LFS progress |

### 其它产品能力

| 场景 | 命令模式 | 备注 |
| --- | --- | --- |
| Co-authored-by | `interpret-trailers --parse` / `--trailer k=v` | 消息走 stdin |
| 建 PR 用 patch | `format-patch --unified=1 --minimal --stdout <range>` | |
| Worktree | `worktree list --porcelain -z`；`add` / `remove` / `move` | |
| LFS | `lfs install`；`lfs track --json`；`check-attr filter` | |
| Config / safe.directory | `config -z …`；`config --global --add …` | dubious ownership |
| 作者身份 | `var GIT_AUTHOR_IDENT` | 提交前 |
| Init | `[-c init.defaultBranch=…] init` | 新建仓库 |

---

## 3. 模块索引（`app/src/lib/git/`）

| 文件 | 职责 |
| --- | --- |
| `core.ts` | `git()`、`GitError`、`gitRebaseArguments()` → `rebase.backend=merge` |
| `spawn.ts` | dugite spawn + trampoline；产品未用 |
| `authentication.ts` / `environment.ts` | `GIT_TERMINAL_PROMPT=0`、proxy |
| `credential.ts` | `credential fill\|approve\|reject` **直接** dugite（避免 trampoline 递归） |
| `status.ts` `log.ts` `diff.ts` `diff-index.ts` `diff-check.ts` | 读模型 |
| `fetch.ts` `push.ts` `pull.ts` `clone.ts` | 远程 |
| `commit.ts` `checkout.ts` `branch.ts` `for-each-ref.ts` | 本地历史 / refs |
| `merge.ts` `merge-tree.ts` `rebase.ts` `cherry-pick.ts` `revert.ts` | 多提交流 |
| `stash.ts` `reset.ts` `update-index.ts` `apply.ts` `add.ts` `rm.ts` `checkout-index.ts` | index / WD |
| `show.ts` `config.ts` `remote.ts` `rev-list.ts` `rev-parse.ts` | 杂项 plumbing |
| `refs.ts` `update-ref.ts` `var.ts` `reflog.ts` `tag.ts` | refs / tags / 最近 |
| `submodule.ts` `lfs.ts` `worktree.ts` `init.ts` | 嵌套 / 大文件 / 新仓 |
| `format-patch.ts` `interpret-trailers.ts` | PR / trailers |
| `stage.ts` | 手动解冲突时编排 checkout/add/rm（本身不调 git） |
| `squash.ts` / `reorder.ts` | 写 interactive rebase todo → `rebaseInteractive` |
| `gitignore.ts` / `description.ts` | 多半是文件系统 |
| 辅助 | `git-delimiter-parser`、`coerce-to-*`、`create-tail-stream`、`push-terminal-chunk`、`multi-operation-terminal-output` |

---

## 4. 横切模式（AngKorGit 借鉴清单）

| 模式 | Desktop | 对 libgit2 客户端的意义 |
| --- | --- | --- |
| 机器可读 I/O | Porcelain v2、`-z`、自定义 `%x00` format | 优先结构化 API；若 shell out 则抄 NUL 约定 |
| 路径长度 | 路径列表走 stdin + `-z` | Windows argv 限制 |
| 忽略用户工具 | `--no-ext-diff`、`TERM=dumb`、假 `GIT_EDITOR` | GUI 必须可预期 |
| 凭证继承 | `GIT_CONFIG_PARAMETERS` 凭证 helper（能穿透 LFS filter）；`GIT_ASKPASS=''` | 子进程要看到同一套 auth |
| 后台 vs 前台 | `isBackgroundTask` 控制是否弹凭证 | 定时 fetch 不能弹窗 |
| 冲突 | index 码 + `diff --check` + `.git/*_HEAD` | status + 文件系统状态机 |
| Merge 预览 | `merge-tree --write-tree -z` 不碰 WD | 「会不会冲突」高价值 |
| Rebase 后端 | 强制 `rebase.backend=merge` | 他们不支持 apply 后端 |
| 提交保真 | 清空 staging → 按 UI 勾选 stage → commit | 勾选 === 提交内容 |
| Null tree | 写死 `4b825dc642cb6eb9a060e54bf8d69288fbee4904` | 未出生 HEAD / 空树 |
| Hooks | 可选拦截 + 用户继续/中止 | 暴露 pre-push / pre-commit 失败 |
| LFS 进度 | `GIT_LFS_PROGRESS` 文件 | 偏 CLI；AngKorGit 若做 LFS 要单独设计 |

---

## 5. 刻意特殊的包装

- 强制 `rebase.backend=merge`，直到 Git 弃用 apply 后端。
- `credential.ts` 绕过 `git()`，避免 trampoline 递归。
- 凭证 helper 走 `GIT_CONFIG_PARAMETERS` 而不只靠 `-c`，让 LFS 继承 Desktop helper。
- 不做递归 submodule status（「没有好故事」）；Windows 上从磁盘读 `commondir` 省 spawn。
- Pull 若用户已设 `pull.ff` 则不覆盖。
- 本地 tracking FF 用 `git fetch .` stdin，不用逐分支 `merge --ff-only`。
- 待推 tag 用**网络** `push --dry-run --porcelain --follow-tags`。
- 行级暂存靠 patch + `git apply --cached`，不是 libgit2 index API。
- Clone 拦截敏感家目录路径，并向导里关掉 clone protection env。

---

## 6. 后续（对照 AngKorGit）

做能力差距对比时用本文。建议对照轴（尚未做）：

1. Status / 冲突状态机 vs 我们的 Rust status  
2. 选择性 + 行级暂存/丢弃  
3. 不碰工作区的 merge 预览  
4. Auth / LFS / hooks  
5. Commit 路径：UI 勾选是否总等于提交树  
6. Ahead/behind、未推 tag、stash 标记  

某模式落地后，在此链 issue/PR；难改的决定再开 ADR。

---

*最后更新：2026-09-14*
