# Git 后端：常用操作留在 libgit2

状态：订正稿。日常闭环用 libgit2 完成，写操作不迁。近期只在设置页加一张只读卡片。
日期：2026-09-23

选型结论见 [Rust git 库](../research/rust-git-libs-zh.md)（2026-09-28）。本文是搁置的方向：不把写操作迁到本机 git。文末六刀不执行。

## 定位

Bayon 是本机 git 上的界面，重心是常用操作的 GUI。终端、AI、hook、LFS 继续直接调用用户自己的 git，仓库在应用外面照常被改。

不做成专业 git 客户端。专业路径要自己解释罕见命令和边界；解释一旦和本机 git 不一致，用户和外面的 AI 就不确定刚才仓库里发生了什么。少做这种解释，把力气放在常用点击上。

常用指这条日常闭环，libgit2 已经能做完，包括 `git push` 这种基础操作：

- 看：status、graph、diff
- 改：stage、commit、discard、切换分支
- 同步：fetch、pull、push

这些点击留在现有的 libgit2 实现上。不因为「要和终端逐条一致」再迁一遍。界面里没有的命令留在终端。

本机 git 只补 libgit2 不做的事，而且现在已经在补：`git hook run`、checkout 之后的外部 smudge（Git LFS）、`git credential fill` / `approve`、脏 index 时的 stash 回退。范围停在这里。

没有合格的 git 时，history、diff、以及不依赖 hook 的常规写入仍然能做。Bayon 不因此变成一份可以独立于用户 git 的专业客户端；hook 仍要求本机 git ≥ 2.36。

## 可行性

常规工作留在 libgit2。push、commit、fetch、checkout 都已经有实现，日常闭环不依赖再写一套 git 命令。

曾经考虑把写路径和网络按六刀交给本机 git。那是另一份实现，会把常用点击重新解释一遍，和「不做专业客户端」相反。不执行。草案留在文末，避免以后再排一次。

原文另一处也不可行：把下限降到 2.30、用编译时间减 20% 当成功标准、用一个 feature flag 让两套实现并存 12 周。libgit2 继续链接，编译时间和依赖树保持原样。

`git` 下限维持 **2.36**。这是 `git hook run` 的版本。Bayon 不自己执行 `.git/hooks/*`，否则会漏掉 `core.hooksPath`、可执行位，以及 Windows 的 shebang。版本只能维持或提高。

新的进程调用一律走已有的 `proc::git()`（`LC_ALL=C`、`GIT_TERMINAL_PROMPT=0`，Windows 不弹控制台）。`proc.rs` 里已有测试禁止 `Command::new("git")`。

## 现状

引擎已经是混合的。

- **libgit2：** status、history、diff、blame、stage、commit 对象、merge / rebase / cherry-pick、fetch / push 的主体
- **本机 git：** `git hook run`、`git credential fill` / `approve`、checkout 之后的外部 smudge（Git LFS）、脏 index 时的 stash 回退

fetch 的凭证回调会按顺序尝试 SSH agent、发现的私钥、Bayon 账号 token，然后才是 `git credential fill`。

## 和 git 差多少

没有官方对照表。libgit2 的 README 写明：它不替代 git 这个工具，也不实现用户会敲的那些命令；上游行为变了，它可能落后，不兼容记在 issue 的 `git change` 标签上。那是一份滞后清单，不是功能矩阵。差多少因此说不出一个数。

不为这个未知数把常用操作再实现一遍，也不宣称和 git 逐条一致。差到界面会出错时，按已经碰到的那一处补，用本机 git 补丁，不扩大范围。

引擎里已经写明、并且已经在补的缺口：

- 不跑 hook。commit 等路径旁路调用 `git hook run`。
- checkout 只跑内置的 `crlf` 和 `ident`，不跑外部 filter。Git LFS 会把指针文本写进工作区，而且 `git status` 仍显示干净。`checkout.rs` 再用本机 git 把这些路径滤一遍，并补上 libgit2 跳过的 `post-checkout`。
- `Remote::push` 不展开 `refs/tags/*`。推 tag 时逐个写名字。
- 忽略 `GIT_CONFIG_GLOBAL`。签名路径把配置搜索指到空目录来躲开。
- `blame_buffer` 在签名为空时会留下空指针。blame 路径单独躲开。
- 按 hunk 暂存时，libgit2 的行号和补丁假设不一致。`isolate_hunk_for_apply` 在补这个偏移。

这不是完整清单。没碰到的差，就还没碰到。

## 分界

留在 libgit2 的，是常用闭环，读和写都在内：

- 读：`repo::status`、`history::*`（含 graph 和 `file_history`）、`diff::*`、`blame::blame_file`
- 写和网络：stage、commit、discard、切换分支、fetch、pull、push

界面只有一份 `FileDiff`。blame 和搜索不再单独走 CLI 解析。

本机 git 只留现有的补丁：hook、credential、外部 smudge、脏 index 的 stash 回退。

## 明确不做

- 用 Bayon 换掉用户的 git，或补齐界面里没有的命令。
- 做成专业 git 客户端。罕见流程留在终端；界面只把上面的常用闭环覆盖好。
- 把 push、commit、fetch、checkout 从 libgit2 迁到 git 命令。这些基础操作 libgit2 已经支持。
- 100% CLI。graph 和 status 继续在进程内做增量读取。
- 自带 git，以及「优先系统 git，没有就用自带」的回退。自带二进制解决的是没装 git 也能写仓库，并锁死 porcelain 版本。Bayon 要和终端、AI、hook、LFS 用同一份 git。回退一旦发生，分歧正好出现在最难对照的机器上。打包、签名、`GIT_EXEC_PATH` 换不来这个目标。
- 设置里的 git 路径选择器、「改用自带 git」开关、libgit2 版本。也不加「从 shell 加载 hook 环境」的勾选：macOS 和 Linux 的 hook 已经走登录 shell，Windows 由系统把用户 PATH 交给进程。
- 盖住所有操作的 `hybrid-backend` flag。一块迁完、旧路径删掉，再开下一块。
- 用「按键时 diff <5ms」或「status 每秒 10 次」当保留 libgit2 的理由。diff 发生在选中文件时（`diff_file`）。
- 把编译变快、依赖变小写成目标。
- 进程池。等某条 CLI 路径真的被进程启动拖住再加。
- 自己执行 `.git/hooks/*`。继续用 `git hook run`，否则会漏掉 `core.hooksPath`、可执行位，以及 Windows 的 shebang。

## 同类里 Bayon 站在哪

按「仓库操作由谁执行」划，不按界面像不像。同一组是能自己走完打开仓库、看 history、暂存提交、切换分支、fetch / push 的桌面客户端。编辑器里的 Git 面板、终端界面、代码托管网站不拿来证明「大家都内置 git」。

| 产品 | 仓库操作 | 二进制 |
| --- | --- | --- |
| GitHub Desktop | 产品路径是 git 命令 | 应用内自带 |
| Sourcetree | git 命令 | 默认 Embedded Git，可改系统 git |
| Tower | 远程等操作是 git 命令 | 自带官方 git，Preferences 里可换 |
| Fork | 界面能看到实际 git 命令 | 自带 git，可换自定义路径 |
| Sublime Merge | 读用自研库；stage、commit、checkout 交给 git | 默认自带，可改成系统 git |
| GitKraken | 从 libgit2 迁到 git 可执行文件 | 自带 git，也可选系统 git |
| Bayon | 常用读写留在 libgit2；hook、LFS smudge、credential 用本机 git | 不自带；hook 要求 ≥ 2.36 |

这些产品的默认值是应用里放一份 git。自带的那份经常偏旧，也不含 `git-lfs`。Bayon 不跟随这个默认值。

## 终态

常用闭环不经过 git 解析，留在 libgit2，包括 push。解析出来的系统 git 只给 hook，以及已经在用的 LFS smudge、credential、stash 回退。找不到 git 时，这些补丁做不了；status、diff、push 这类不依赖 hook 的操作仍可做。原因只出现在设置页。工作区横幅先不做。

```mermaid
flowchart TD
  probe[解析一次并缓存]
  platform{平台}
  unix[登录 shell 里的 git]
  win[进程 PATH 里的 git]
  check{版本不低于 2.36}
  good[使用这份系统 git]
  bad[找不到或版本过低]

  probe --> platform
  platform -->|macOS 或 Linux| unix
  platform -->|Windows| win
  unix --> check
  win --> check
  check -->|合格| good
  check -->|不合格| bad

  common[status graph diff stage commit fetch push checkout] --> libgit2[libgit2]
  gaps[hook 以及已有的 LFS credential stash 回退] --> good

  bad --> settingsBad[设置里显示拒绝原因]
  good --> settingsOk[设置里显示路径和版本]
```

### 解析

卡片上的路径必须和 hook 用的是同一份 git。现在 `unusable_git()` 用 `proc::git()` 的应用 PATH，macOS 的 hook 启动器是登录 shell 的 `shell -ilc`。从 Dock 启动时，卡片会写没装 git，hook 却找得到。

新增一个解析函数，卡片和 hook 的版本检查都用它。结果缓存在进程内。不改写操作。

- macOS 和 Linux：登录 shell 里的 `git`，再核对版本不低于 2.36。
- Windows：进程 PATH 里的 `git`。
- 不合格时沿用现在的两句，不改文案：`git was not found. Bayon needs git 2.36 or newer on PATH to run repository hooks.`，以及 `git {major}.{minor} cannot run repository hooks. Bayon needs 2.36 or newer, which is where git hook run was added.`
- 不读用户配置的自定义路径，不引入自带 git。

## 界面

设置页 Git 分区有一张只读卡片（`settingId="git-install"`）。Command line tool（`settingId="cli-tool"`）在 General。

- 合格：路径、`git version`、满足 2.36。
- 不合格：同一句拒绝原因，没有按钮。
- 搜索能搜到这张卡。
- 不展示 libgit2 版本。
- 不加工作区横幅，不改现有失败 toast。hook 自己拒绝仍只显示 hook 输出。

`demo.ts` 返回一份合格的探测结果，让 `bun run dev` 画出这张卡。找不到和版本过低的文案由单元测试锁住。

## 近期只做这一步

设置页这张卡片，加上让卡片和 hook 看到同一份 git 的解析函数。不迁任何写操作。文末六刀不执行。

## 贯穿规则

下面几条约束文末那份不执行的草案。近期的设置卡片不改写函数的仓库语义。

- `commands.rs` 的参数和返回值不变。变的是 `core/*.rs` 里函数的实现。
- 会暂停仓库的操作继续返回 `OpOutcome`：`ok`、`conflicts`、`up_to_date`、`fast_forward`。冲突是状态，不是 `Err`。
- 常见失败映射成现有 `AppError`（认证被拒、hook 拒绝、无 upstream、工作区不干净）。其余显示 git 的 stderr 原文。
- 对照测试放在 `apps/desktop/src-tauri/tests/git_engine.rs`：夹具仍用 git 搭仓库，然后断言 Bayon 函数留下的 HEAD、index、工作区与同参数的 git 一致。同一测试里再查一次 status 或一页 history，确认读路径没被写操作弄坏。
- 低于 2.36 或找不到 git：依赖这份 git 的操作拒绝执行，文案用解析函数的那两句。原因写在设置卡片上。读路径不拒绝。

## 不执行的草案：把写操作全部交给本机 git

常规工作 libgit2 已经能完成。这一节留下，是为了说明为什么不把 push、commit、fetch、checkout 再实现一遍。不排期，不开工。

## 实施顺序

### 1. 分支切换与路径 checkout

**动：** `branch::checkout_branch`、`checkout_detached`、`remote::checkout_remote_ref`，以及 `stage.rs` 里 discard 调用的路径级 checkout。

**保持：**

- 远程分支尚无本地分支时，创建本地分支并 `set_upstream`。
- 本地分支落后且是祖先关系时，快进再切换。
- 该分支已在别的 worktree 检出时拒绝。
- 脏工作区沿用现在的 Stash / Bring，不改成 git 的默认拒绝。
- `post-checkout` 仍走 `hooks::run_post_checkout`。

**实现：** `proc::git()` 跑 `git switch` / `git checkout`（detached 用后者）。git 自己跑 smudge，这条路径上不再调用 `checkout::neutralize_filtered` 和 `checkout::finish`。

**先不要删 `checkout.rs`。** `restore_filtered` 仍被 merge、rebase、stash、reset、cherry-pick、worktree add 使用。模块要等第 4、5 刀里写工作区的操作都离开 libgit2 再删。

**完成：** 普通仓库切换后 HEAD 与 `git switch` 相同。带 Git LFS 的仓库，工作区是 smudge 后的内容，`git status` 干净。discard 一个路径不移动 HEAD。

### 2. fetch、push、clone

**动：** `remote::fetch`、`push`、`push_delete`、`push_tag`、`clone`。

**不动 `remote::pull`。** 它跟第 4 刀一起走，避免冲突 UI 出现两条路径。

**开始写代码前先定账号 token。** 系统 `git fetch` 看不到 Bayon 账号里的 token。两条归宿，定一条再写：

- 本次调用前把 token 放进 git 能读到的 credential helper，调用结束按现有 `credential_approve` 的规则决定留不留。
- 或者这条远程继续走现在的 libgit2 回调，只把「用户本来就配了 helper」的仓库交给 CLI。

定不下来，这一刀停在 fetch / push 的非账号路径，clone 同样受这个决定约束。

**必须保住的 fetch 后处理：** `fetch` 成功后现在会 `fast_forward_tracking_branches`（对非 HEAD 的跟踪分支做快进）。CLI 版要保留这个结果，并继续用「对象数和快进数都为 0」返回 `up_to_date`。

**进度：** fetch 的 `transfer_progress`、clone 的 `"clone-progress"` 事件改读 `git --progress` 的 stderr。取消 clone 时杀掉子进程，并删掉写了一半的目标目录。

**push：** 继续支持现有的 force-with-lease、tag 列表、删除远程 ref。调用方仍传现在的 tag 名字列表；refspec 展开以 git 为准（libgit2 的 `Remote::push` 不展开 `refs/tags/*`）。

**完成：** 有 helper 的 HTTPS、用 agent 的 SSH，各走通一次 fetch 和 push。无远程更新时返回 `up_to_date`。clone 的进度事件仍到达现有 UI。

### 3. commit 与 amend

**动：** `commit::commit`、`amend`、`reword`。

**已经在 CLI 的部分不动：** `hooks::run_pre_commit`、`run_pre_merge_commit`、`run_prepare_commit_msg`、`run_commit_msg`、`run_post_commit`。`no_verify` 继续跳过能否决的 hook，保留 `prepare-commit-msg`。

**实现：** index 仍由现在的 stage 写入（第 5 刀之前）。然后 `git commit -F -` 或 `git commit --amend`。这样 `commit.gpgsign`、`gpg.format`、cleanup、trailers 都由 git 处理。`sign.rs` 里为 libgit2 补签名的路径，在新 commit 上不再执行。SSH 签名测试改成断言 git 写出的签名。

**身份：** 缺 `user.name` / `user.email` 时，错误文案保持现在的 “Git identity is not configured…”。

**完成：** 普通提交、merge 提交、amend、`--no-verify`、打开 `commit.gpgsign` 的仓库。hook 把消息改写后，落库的是改写后的消息。

### 4. merge、rebase、cherry-pick、pull

**动：** `branch::merge`、`squash_merge`、`abort_merge`、`rebase`、`rebase_continue`、`rebase_abort`、`rebase_interactive`；`operation::cherry_pick`、`revert`、`continue_operation`、`abort_operation`；此时再动 `remote::pull`。

**状态来源：** 跑完 git 后读仓库，而不是解析整段 stdout。

| 仓库状态 | `OpOutcome.status` |
| --- | --- |
| 干净，HEAD 前进 | `ok` |
| 存在 `MERGE_HEAD`、`rebase-merge`、`CHERRY_PICK_HEAD`、`REVERT_HEAD` | `conflicts` |
| 无新对象 | `up_to_date` |
| 仅快进 | `fast_forward` |

**pull：** 显式 rebase 继续覆盖配置，并打开 autostash，对应现在的 `PullPolicy`。不把用户已设置的 `pull.ff` 覆盖掉。pull 的后半段就是这一刀的 merge 或 rebase。

**interactive rebase：** `rebase_interactive` 仍先检查 todo（动作只有 pick / reword / squash / fixup / drop，oid 在范围内，不重复）。检查通过后把 todo 交给 `GIT_SEQUENCE_EDITOR`，再跑 `git rebase -i`。冲突后续走 `rebase --continue` / `--abort`。

**多提交 cherry-pick / revert：** `operation.rs` 的 `ANGKORGIT_OPERATION` 日记今天负责队列、`expected_head` 和 continue。优先改成 git 自己的 sequencer。日记只在 git 无法表达「多个 oid + record_origin」时保留。对照测试要覆盖：第一次冲突、continue、abort 后 HEAD 回到起点。

**完成：** 快进 merge、有冲突的 merge、abort、rebase continue、一条 interactive todo、pull（merge 与 rebase 各一次）。冲突文件列表仍来自现有 `conflict::list`（读 index，留在 libgit2）。

### 5. stage、unstage、discard、行与 hunk

**动：** `stage::stage_file`、`unstage_file`、`stage_all`、`unstage_all`、`discard_*`、`stage_line`、`unstage_line`、`discard_line`、`stage_hunk`、`unstage_hunk`。

**整文件：** `git add`、`git restore --staged`、`git restore`。路径用 `-z` 从 stdin 传入，避免 Windows 命令行长度限制。

**行和 hunk：** 继续生成现在的单 hunk patch，改用 `git apply --cached` 或 `git apply`。`isolate_hunk_for_apply` 是在补偿 libgit2 的行号。换 git 之后用 git 的拒绝结果决定留还是改，不假设那一段偏移逻辑还成立。

**discard** 改走 git 之后，不再为这些路径调用 `checkout::finish`。

**完成：** 整文件暂存、只暂存一个 hunk、只暂存一行、discard 后工作区回到 HEAD。一个三 hunk 文件只暂存中间 hunk，index 与 `git apply --cached` 的结果一致。

### 6. 收尾

写工作区的路径都已离开 libgit2 之后，删掉 `checkout.rs` 的 smudge 修补，以及只为那些写路径服务的 libgit2 代码。status、history、diff、blame 不动。

文档：

- README 的 Requirements：写操作和 hook 都要求 PATH 上的 git ≥ 2.36。
- `.cursor/skills/angkorgit-engine/SKILL.md`：写明读与写的分界，替换「实现用 libgit2」那一条。

## 工期

只针对上面这份不执行的草案。不排进近期。

一个人、熟悉这个引擎、中间不并行做别的产品功能：

| 刀 | 大约 |
| --- | --- |
| 1 checkout | 一周 |
| 2 fetch / push / clone | 一到两周。token 方案不算在内；方案不定就不动手 |
| 3 commit | 一周 |
| 4 sequencer + pull | 两到四周 |
| 5 hunk stage | 一到两周 |
| 6 删修补 | 几天 |

合计大约 **6–10 周**，串行。第 4 刀不确定最大，因为它要保住 `OpOutcome` 和 cherry-pick 日记。任何一刀的对照失败，就停在那一刀，不把后面的操作提前翻过去。

## 完成标准

只针对上面这份不执行的草案。

- 已迁操作：同一组参数下，Bayon 留下的 HEAD、index、工作区与用户的 git 一致。只对照这一刀迁走的函数，不对照 git 的其余命令。
- 未迁的读路径：status、graph、diff 的形状不变。
- 找不到 git 或低于 2.36：依赖这份 git 的操作拒绝，文案是解析函数的那两句。设置卡片和横幅同时在。status、graph、diff 仍可用。
