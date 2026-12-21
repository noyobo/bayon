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

| 命令                                      | 做什么                                                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `bun install`                             | 装依赖                                                                                                                               |
| `make logo`                               | 生成 App / Dock 图标（PNG + icns + ico）                                                                                             |
| `make start`                              | 完整桌面应用，端口 `:1421`（前端 + Rust 热更新）。`make dev` 仍占 `:1420`。启动前清 coverage / 旧 crate，incremental 超过 1GB 才丢掉 |
| `make dev`                                | 只跑前端，浏览器里用 **demo 假数据**                                                                                                 |
| `make docs`                               | Rspress 文档站（`website/`）                                                                                                         |
| `bun typecheck`                           | 全仓库 TypeScript                                                                                                                    |
| `bun test` / `bun test --watch`           | 单元测试（`bun:test`，不是 Vitest）                                                                                                  |
| `bun test:e2e`                            | E2E（rstest + Playwright，要对着生产包）                                                                                             |
| `cd apps/desktop/src-tauri && cargo test` | git 引擎集成测试（真临时仓库）                                                                                                       |
| `make build-app`                          | 本地 `.app`，`--debug`，复用 `make start` 的 `target/debug`                                                                          |
| `make release-mac`                        | 发版：fat LTO + `.app`（另一份 `target/release`，依赖没变也会慢）                                                              |
| `make install-mac`                        | 把 `make release-mac` 编出的 release `.app` 拷到 `/Applications` 并启动                                                              |
| `make prune-target`                       | 清 coverage 残留、旧 crate 名；incremental 超过 1GB 才删                                                                             |
| `make clean-target`                       | 删掉 `src-tauri/target`（下次 Rust 全量重编）                                                                                        |

## Demo 模式

SQL 上下文折叠验证：运行 `bun run dev`，在 Changes 打开 `src/data/palette-seed.sql`，开启 Hide unchanged regions。Hunk 应从 478 行开始，修改前后各保留 3 行上下文。展开上方 477 行或关闭 Hide unchanged regions，可恢复新侧全部 521 行 SQL；下方 35 行也能展开。切换 inline／左右对比和换行时，原有 3 行新增、2 行删除仍可勾选。

`apps/desktop/src/core/ipc.ts` 用 `isTauri()` 判断是否在桌面里。浏览器里每一条 IPC 都由 `demo.ts` 回答：一份确定的合成仓库（约 400 commit、分支、合并、脏工作区默认 **merge** 冲突两文件 + Continue/Abort、可变更的 stage/discard、image/binary Diff、多 stash、两条 remote：`origin` 为 HTTPS、`upstream` 为 SSH，用来看 Edit remotes 和 Push to / Pull from）。**做 UI 用这个**；CI 的 Playwright 也走这条路。完整对照表见 `.cursor/skills/angkorgit-workflow/SKILL.md` Demo fixtures。

连续 Multi-diff 验证：在浏览器 demo 中打开 Bayon，切到 History，点击 `feature/lanes` 分支尖端。关闭 Hide unchanged regions，让第一个文件高于视口；在代码上滚动到下一个文件，再检查左右对比、换行、整文件模式、折叠吸顶标题，以及首尾文件的 `[` / `]` 跳转。整个文件栈负责纵向滚动；`DiffViewer.viewportRef` 提供共享视口，`scrollRef` 限定各文件的文本选择范围。文件布局变化时，会刷新所有文件的可见行范围。

## 提交选择与 Git 暂存区

单文件和整提交阅读共用 `core/commitReviewResources`：合并进行中的读取，按估算大小为不可变 Diff 分配 32 MiB 缓存预算，完整 SHA 的文件正文分配 16 MiB；工作目录正文不缓存。`useCommitReview` 先发布文件目录，再发布各文件内容，并拒绝过期选择的结果。`useMultiDiffWindow` 用一个 IntersectionObserver 观察轻量文件外壳，在绘制机会后读取附近文件，每轮最多两个读取器。只有附近且展开的文件挂载 `MultiDiffFileBody`；屏幕外保留实测高度，视口上方高度变化时补偿滚动锚点。展开会话跟随缓存的原始文档。尚未读取完的变更总数以 `+` 标记下界；N/P 跨到未见文件前先读取该文件的变更位置。全文、换行和展开仍由可见文件的 document hook 管理。`multi.window` 记录活动范围，`multi.documents` 区分已读文档和实际挂载的绘制器。在 `commit-lab` 选择 `perf: review many files`，切到 All files，检查滚动／返回、折叠、文件搜索、方括号跳转、N/P、忽略空白、inline／左右对比、换行和整文件模式。

提交浏览按三个优先级执行：Graph 光标先更新，提交文件列表随后显示，最后打开 Diff。`subjectFollow` 通过 `scheduleAfterPaint` 推迟 Inspector 和整提交视图的同步；`useFileViewFollow` 同样给文件光标／列表一次绘制机会，再打开右侧文件视图。点击、Enter 和首尾行不等待键盘的 80 ms 空闲延迟，但仍让出一帧及其后的任务。新选择取消排队工作，提交文件的延迟打开还会校验 Graph 选择版本。原生 `commitFiles` 合并进行中的请求，并按仓库与 OID 缓存最近 32 个不可变提交的列表；失败可重试。提交 Diff 数据通过 React transition 更新。代码行、Hunk 标题和展开控件均遵守虚拟视口及 overscan。在 `commit-lab` 相邻的锁文件提交上检查 inline／左右对比、换行、上下文展开、键盘首尾行和整提交阅读；旧点击不能重新打开过期的 Diff。新增日志 `commit.inspector-follow` 和 `commit.files-frame`，可结合原有 load／paint 埋点检查“选择 → 列表 → Diff”的顺序。

打包后的 Diff 性能日志位于 macOS 的 `~/Library/Application Support/dev.bayon/logs/`，按日期保存。启用审计日志后，`commit.select`、`diff.load-start`／`diff.load-end`、IPC 命令和 `diff.paint` 通过提交 OID 与文件关联。Rust 的 `diff.commit-files`、`diff.commit-file`、`diff.file-text` 和 `diff.highlight` 区分线程排队 `queue_ms` 与实际执行 `engine_ms`；IPC 耗时还包括传输和等待 WebView 线程。`diff.rows` 记录行布局准备；`diff.paint` 记录移动块检测、高亮准备，以及从 render 开始到下一次动画帧的时间，后者不代表屏幕已完成绘制。`diff.frame-gap` 在文件目标切换后的前三秒记录窗口可见时至少 100 ms 的帧间隔。原生与前端高亮通过 `jobId` 和 `generation` 关联。选中 `bun.lock` 并交替点击大小改动的提交后，按这些阶段比较耗时；Demo 的 `commit-lab` 也有相邻的 `perf: large lockfile update` 和 `perf: small lockfile update` 两个提交。

Diff 按职责组织，见 [Diff 代码组织](./notes/diff-organization-zh.md)。Show whitespace 只绘制符号；Ignore whitespace 忽略所有空白，在工作区与历史视图分别保存布尔偏好。旧首尾过滤偏好迁移为开启 Ignore whitespace。桌面比较由 libgit2 提供，demo 同时忽略行内和首尾空白。过滤时隐藏 change bar 及行／hunk 勾选，清除部分选择，保留整文件选择。在 `bun run dev` 打开 `whitespace-fixture.ts`，确认控件隐藏但实际 token 修改仍在；在 History → `feature/lanes` → `reviewRows.ts` 检查折叠和完整文件恢复。没有可恢复正文的文件保留已有上下文。


Diff 和 Conflict 的 word diff 绘制共用 `pairSides`／`wordDiff` 领域函数。相同行作锚点，有限预算的加权对齐在修改块中选择整体更合适的有序配对。Token 支持 Unicode 码点、camelCase 和缩写子词；先移除共同 token 前后缀再计算有限预算 LCS，合并修改间很短的标点片段，相似度按字母／数字计算而非缩进。低可信度或超预算时仅取消行内强调，不改变行级 diff。模板表达式也使用裁剪前的完整行范围。在 `bun run dev` 打开 `CommitGraph.tsx` 约 11000 行，切换 Word diff、inline／左右对比与换行：新增日志行应保持单侧，标识符的两处修改独立强调，中文修改细化，长行可见开头的标识符仍有强调。Conflict 使用同一配对逻辑，可检查修改行旁插入无关行的场景。

行号栏根据 diff 两侧、原始 hunk 坐标和已加载的完整文件行数预留统一位数。CSS 用实际等宽字体的 `ch` 计算宽度，另留勾选区、边距和边框空间；inline 总宽度由两个行号栏推导。同一阅读会话在过滤、展开、切换视图时保留最大宽度。Demo 中打开 `CommitGraph.tsx`，查看最后一个跨 9999／10000 的 hunk；inline、左右对比、换行模式下勾选和行号都应保持分离。

Diff 勾选颜色随主题与 accent 更新。`diffSelectionInk` 将 accent 与 raised surface 合成，保留 accent 色相与饱和度，通过调整亮度保证勾可读；所有勾共用结果。Change bar 整列在行号栏底色中混入 4% 前景色形成轻微的中性区分，勾选对比计算使用相同底色；未选中、部分选中、全选分别使用 8%、12%、16% 色阶；悬停使用 14%，全选悬停使用 20%。对比计算覆盖这些背景及行号栏的 10%／15% 色阶。可在现有 demo 的 `CommitGraph.tsx` 中切换 light/dark，以及亮黄色和蓝色自定义 accent，对比三种选择状态。

工作区的勾选表示本次提交选择，按仓库保存在 `features/commit/selectionStore.ts`，新文件默认选中。文件、hunk 和行的勾选不会改 Git 暂存区。工作区 diff 比较 HEAD 与完整工作目录。切换工作区 Ignore whitespace 会清除当前仓库的部分选择，保留全选／不选，并提示重置；过滤后的选择入口可引导显示空白。历史／审阅视图使用独立的空白过滤设置，不会重置提交选择。整文件展开继续使用原始 hunk 坐标。文件内容变化时，部分选择失效，不会把旧坐标套到新补丁上。

两个提交入口和 AI 预览共用 `CommitSelectionFile`。`core/commit_selection.rs` 从 HEAD 构造选中的暂存内容；预览不写暂存区，提交／amend 才写入并执行已有 hooks 和签名流程，失败时恢复原暂存区。成功后，未选中的修改留在工作目录并处于未暂存状态，包括此前从终端暂存的内容。这与 Desktop 重建暂存区的策略一致。二进制、图片、改名和子模块只支持整文件选择；完成 merge 必须选中所有已暂存的冲突解决结果。

手工验证：运行 `bun run dev`，先 Abort 预置的 merge，再进入 Changes → `src/features/graph/CommitGraph.tsx`，取消全部文件选择，再选一个 hunk 或行。切换空白过滤，应清除部分选择；重新选择并提交后，只剩未选中的修改。在 `bun tauri:dev` 中准备两个修改文件，并从终端提前暂存其中一个。提交前，界面的选择不应改变 `git diff --cached`；提交后，HEAD 只包含所选修改。让 pre-commit hook 返回失败时，HEAD、原暂存区和工作目录应保持原状。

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

在 GitHub Actions 选择 **macOS Release → Run workflow**，指定要构建的分支。工作流会检查 Apple Silicon 和 Intel 两种架构，发布选定的提交。可从 **Releases → Assets** 下载 PKG 和 SHA-256 校验文件。发布说明会标明签名和公证状态。

PKG 将应用安装到 `/Applications/Bayon.app`，默认勾选命令行工具，可在「自定」中取消。安装器保留已有同名命令。路径空闲时，将 `/usr/local/bin/bayon` 链接到应用内的启动脚本，后续应用内升级也会更新 CLI。已支持自动更新的用户可继续直接升级。需要新增 CLI 时，运行一次 PKG，或在设置的集成页安装。通过 `bayon --help` 检查命令，用 `SHA256SUMS` 核对安装包。

macOS 首次启动时，首屏显示后检查登录 Shell 的 Git 版本、全局提交身份与 CLI 路径。缺少 Git 不会阻止启动，仓库钩子需要 Git 2.36 或更高版本。进入「设置 → Git → Check again」可重新检测，并查看可选的 SSH 和 Git LFS 路径。可用 `?demoGit=missing`、`?demoGit=old`、`?demoGit=ready` 预览不同结果。

在同一仅限 main 的环境中，将安装包证书的 Base64 编码加密 P12、密码和 SHA-1 指纹分别存入 `APPLE_INSTALLER_CERTIFICATE`、`APPLE_INSTALLER_CERTIFICATE_PASSWORD`、`APPLE_INSTALLER_IDENTITY`。本地 `make pack-mac` 在有安装包证书时使用 `MAC_INSTALLER_IDENTITY`，`make dist-mac` 需要两种 Developer ID 证书进行签名和公证。

- `developer-id`（仅限 `main`）为应用和 PKG 签名，跳过 Apple 公证。
- `notarized`（默认，仅限 `main`）签名后再将 PKG 提交给 Apple 公证，附加并验证公证票据后才发布。
- `ad-hoc` 可在任意分支构建预览版，应用使用临时签名，安装包不签名，无需访问签名环境。

将 GitHub 环境 `macos-signing` 限制为仅允许 `main` 分支访问。在该环境的 Secrets 中，将经 Base64 编码的加密 P12 存入 `APPLE_CERTIFICATE`，将其密码存入 `APPLE_CERTIFICATE_PASSWORD`，将证书 SHA-1 指纹存入 `APPLE_SIGNING_IDENTITY`，将团队 ID 存入 `APPLE_TEAM_ID`。公证还需在同一环境配置 `APPLE_ID` 和用于存放 App 专用密码的 `APPLE_PASSWORD`。签名或公证失败时会停止发布。

发布标题、附件显示名和状态栏共用构建版本，例如 `26.1221.1010(1234ddff)`。下载文件使用 `Bayon-26.1221.1010-1234ddff.pkg`，与校验清单中的文件名一致。时间按北京时间计算，括号内是提交 SHA 的前八位。Tauri 比较去掉前导零后的数字版本，例如 `27.0105.0908(1234ddff)` 对应 `27.105.908`。北京时间每分钟最多发布一个稳定版。工作流会拒绝相同或更早的版本。

只有 `notarized` 会更新 **Latest**。将 Tauri 加密更新私钥和密码分别存入同一受限环境的 `TAURI_SIGNING_PRIVATE_KEY` 和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。私钥须与 `tauri.conf.json` 中的公钥匹配。工作流会为已附加公证票据的通用版 `Bayon.app.tar.gz` 签名并绑定版本号，发布压缩包、`.sig` 签名和 `latest.json`。两种 Mac 架构共用同一个公开下载地址，无需 GitHub Token。其他签名模式只发布预览版。

首次请从 PKG 将带有新公钥的版本安装到「应用程序」。Bayon 在启动时及之后每四小时检查更新，也可点击版本号手动检查。更新包在后台下载并验签，保留在内存中。点击状态栏或欢迎页的 **Restart to update** 即可安装并重启。退出应用会丢弃待安装的更新包。打开带 `?demoUpdate=1` 的演示页，五秒后可预览重启入口，点击不会实际安装或重启。运行 `BAYON_BUILD_VERSION='26.1221.1010(1234ddff)' bun run dev` 可在本地预览状态栏。

Diff 布局使用单按钮循环切换：自动 → 单列 → 双列；图标与提示展示当前模式和下一步操作。自动模式在面板宽度至少为 900 CSS 像素时使用双列，否则使用单列；新增与删除文件因为只有一侧有内容，自动模式下始终使用单列；手动选择保持固定并持久化。可用 demo 的配对示例拖动 diff 面板宽度，交叉检查换行和搜索；另外在同一宽度下把未跟踪行和未暂存删除行与一个修改行对比；图片比较模式仍独立。
