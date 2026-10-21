# 语法高亮 — 选型笔记

[English](./syntax-highlight.md)

> **目的**：记下 Diff、Blame、冲突解决器用哪个库做代码分类，其它库实际吐出什么，以及什么时候重开这个选择。选型笔记，不是 ADR。
>
> **记录日期**：2026-09-29
>
> **来源**：桌面端分类器在 `apps/desktop/src-tauri/src/core/highlight.rs`（syntect 5.3，`parsing` + Oniguruma，语法来自 two-face 0.4 的 `extra_newlines`）。浏览器 demo 和单测仍走 `apps/desktop/src/shared/highlight.ts` 里的 highlight.js。上色仍归 [ADR 0028](../adr/0028-code-color-follows-the-theme-zh.md)。下面的耗时是当天对 `apps/desktop/public/demo/yarn-4.12.0.js` 的一次 release 测量：2.99 MB，942 行，最长一行 337,344 字符。

---

## 文件类型关联与 WXML（2026-10-19）

没有已知文件名或扩展名规则的文件，也会读取第一行 shebang。优先级为自定义关联（包括 Plain Text）、内置文件名／后缀、已知解释器、Plain Text。`shared/shebang.ts` 识别带版本号的 Python／PyPy、使用 Bash 语法的 POSIX Shell 变体、Node／nodejs、Ruby 和 PHP；支持直接解释器路径、`env`、`env -S`／`--split-string`，跳过常用 env 选项和环境变量赋值。未知解释器和不支持的选项保留纯文本。头部必须位于文件首字符且不超过 1024 字符，只解析、不执行；不扫描后续行或做任意内容猜测。

Diff 按各自版本已加载的文件首行或含文件第一行的 hunk 推断，所以中部修改的无后缀脚本也能高亮。缺少一侧全文时，只有首行未发生修改才能借用另一侧头部；修改过的头部不跨侧传播。混合工作区各 hunk 使用各自的两侧全文。Blame 使用当前版本首行，冲突的当前侧、传入侧和结果分别使用各自首行。自动未知语言和显式 Plain Text 即使都返回 null，规则变化仍会重新准备高亮。不增加额外文件读取或启动导入。

Shebang 手动验证：运行 `bun run dev`，打开 `syntax-lab` → `scripts/report`（Python）和 `scripts/greet`（Node）。默认 hunk 从第 3 行开始，shebang 必须来自已加载全文。交叉检查单列／双列、换行、整文件展开，并打开 Blame。在 File Types 添加 `report → Plain Text` 后删除，颜色应消失再恢复。桌面端使用首行解释器发生变更的无后缀脚本及首行冲突，检查新旧侧和当前侧／传入侧／结果各自的语法。以上均由用户运行，不自动启动验证服务或测试套件。

设置 → File Types 管理应用级文件关联，保存于现有设置中。`.wxss` 自动规范为 `*.wxss`。只匹配文件名、不区分大小写，支持 `*` 和 `?`，不支持目录与正则。自定义规则优先于自动识别；同层先匹配完整文件名，再按字面字符数量排序，仍相同则按模式字典序决定。Plain Text 关闭语法高亮。Reset 删除覆盖，Delete 删除自定义规则。即使选择与内置相同的语言，也保留显式规则，以便覆盖更宽泛的自定义通配规则。

下拉框支持按语言名称、标识和扩展名搜索。桌面端通过 `syntax_languages` 枚举已加载的 syntect 语法；浏览器 demo 根据已注册的 highlight.js 语法和可用替代规则生成目录。目录不进入启动导入链。桌面端保存、demo 不支持的语言仍保留配置。其他内置关联默认折叠，搜索或展开后可见。

WXML 使用仓库自有的 `core/syntaxes/WXML.sublime-syntax` 资源，在后台初始化时加入 two-face 集合。覆盖标签、指令与事件属性、注释、文本和属性内的插值，以及 WXS 脚本块。表达式和 WXS 借助 JavaScript 做词法高亮，不提供 WXML 校验或 WXS 语义分析。浏览器使用 `shared/wxmlGrammar.ts` 和共享的嵌入语言策略。WXML、TYML 共用 WXML 语法，WXSS、TYSS 默认关联 CSS，独立的 WXS、SJS 脚本默认关联 JavaScript。两个环境的语法下拉均可通过这些扩展名搜索。demo 包含 `miniapp/pages/format.wxs` 和 `format.sjs`。`syntax-lab` 也包含 `miniapp/pages/home.tyml` 示例。本次不支持导入任意语法文件。

Diff、Blame、冲突解决器通过 `useFileLanguage` 订阅关联变化；语言改变后重新生成分类请求，原有缓存复用逻辑清除不兼容的颜色和覆盖范围。布局、换行、整文件、主题不改变规则优先级或暂存能力。

手动验证（未自动执行）：

1. 运行 `bun run dev`，打开 `syntax-lab` → `miniapp/pages/home.wxml`，观察属性、文本插值和 WXS。交叉检查单列／双列、换行、整文件；行和块选择仍可用。
2. 设置 → File Types，在语法下拉中搜索 `js`，用方向键和 Enter 选择、Escape 关闭。添加 `*.custom → WXML`，观察 `home.custom`，改为 Plain Text 再改回；刷新确认持久化，删除后恢复自动识别。重复添加 `.WXSS` 应提示编辑已有 `*.wxss`。
3. 将 `*.wxml` 改为 Plain Text，返回已打开的 Diff 和 Blame，再 Reset；颜色应消失并恢复，不残留旧颜色。主题切换只改变配色。同仓库检查 WXSS、TYSS。
4. 用 `bun tauri:dev` 打开包含 WXML（包括冲突 WXML）的真实仓库，检查原生语法与冲突两侧／结果。浏览器 demo 不能验证 syntect。

## 交互式解析会话（2026-10-09）

保留 **syntect + Oniguruma + two-face**。[delta 的依赖清单](https://github.com/dandavison/delta/blob/main/Cargo.toml)通过 bat 提供语法、syntect 执行解析；[two-face 0.4.5](https://docs.rs/crate/two-face/0.4.5)也打包 bat 维护的语法。它们属于同一套语法生态，但不代表语法修订版本完全一致。更换为 bat 不能解决请求顺序和重复解析。

借鉴 delta 的持续逐行解析、语法与布局分离：[Painter](https://github.com/dandavison/delta/blob/main/src/paint.rs)保留 `HighlightLines`，[hunk 处理](https://github.com/dandavison/delta/blob/main/src/handlers/hunk_header.rs)在边界重置。Bayon 直接保存 `ParseState` 和 `ScopeStack`，输出与主题无关的 class，并独立维护 old/new 两侧状态。交互式展开还需要取消、检查点和缓存；delta 的顺序分页管线没有提供这些策略。

`highlight/engine.rs` 在专用后台线程持有会话，因为 Oniguruma 解析状态不能在线程间传递。跨线程只传文本、区间和取消标识。`fresh` 或语言变化划分独立段；内容、语言、diff 行类型和长行尾部决定复用，文件名、行号、布局和主题不参与。

- 相同内容跨视图和请求标识复用全部区间。
- 每 32 行及段末保存检查点；向下展开只解析追加上下文。
- 修改从前一个检查点解析；向上展开从新起点解析。只有 old/new 两侧解析器、scope 栈和长行尾部状态都与旧检查点相等，才复用相同后缀，不能只比较文本。
- LRU 按 32 MiB **估算容量**、最多 64 条目、每条目最多 8192 行限制。解析器私有分配按每检查点 4 KiB 估算，因此不是进程内存的精确上限。超限段仍解析，只是不缓存。
- 入队前登记取消标识，过期任务在行间停止，不发布半成品段缓存。已结束任务的代次历史限制为 4096 个标识，活跃任务不被淘汰。

`highlightClient.ts` 共享一个原生监听，过滤 token/generation；监听失败时仍使用最终批次结果。`rustHighlight.ts` 在行对象替换后保留有效前缀覆盖，展开期间保留旧颜色，只写未覆盖区间，并按动画帧合并绘制。Diff、Blame、Conflict 共用策略。横向切片仍独立解析，长行裁剪与尾部扫描限制继续生效。

结果提供 `parsedLines` 和 `reusedLines`，通过 `syntax-highlight` 性能日志记录数量，不记录源码。回归测试将增量结果与冷解析比较，覆盖注释、old/new 分歧、嵌入语言、长行尾部、取消和淘汰。基准显式运行（`cargo test --lib benchmark_ -- --ignored --nocapture`），只测引擎，不含 IPC 和渲染，不以耗时做测试断言。

本机 debug 构建的一次诊断：2000 行样本冷解析约 1345 ms，再次打开约 2.2 ms（解析 0 行），追加 20 行约 22.7 ms（解析 20 行、复用 2000 行）。实际 yarn 样本按现有裁剪策略发送 942 行：冷解析约 1282 ms，再次打开约 1.1 ms，全部复用。冷解析包含语法首次加载，数值不是 release 或端到端指标。

## 选型

**桌面端分类器继续用 syntect。** 它一次解析一行，用 `ParseState` 把状态交给下一行，吐出字符区间。Bayon 把这些 TextMate scope 映射成现有的 `hljs-*` class。删除行和新增行各持一份状态。横向切片带 `fresh`，不承接上一行。

**浏览器 demo 和单测继续用 highlight.js。** 它吐出同一套 class 名。`bun run dev` 没有 Rust 侧。

**不再加第二个分类器。** 其它 TextMate 引擎更年轻，吐出的是带主题的 HTML。tree-sitter 以及包在它外面的 crate 解析的是整段 buffer。两边接进来都要新写一张 scope 表，并丢掉按行状态、diff 的两条流，以及切片标志。

## 桌面端路径要什么

| 要求 | syntect |
| --- | --- |
| 一行进，区间出 | `ParseState::parse_line` |
| 块注释或字符串续到下一行 | 同一份 `ParseState` 和 `ScopeStack` |
| diff 不是一份连续文件 | 删除一条流，新增一条流；context 行两边都喂 |
| 换主题不重新解析 | 区间带 `hljs-*`；[0028](../adr/0028-code-color-follows-the-theme-zh.md) 负责上色 |
| 压缩行不能把后面整文件涂成一个字符串 | 解析器只看前 240 个字符（`HIGHLIGHT_PARSE_CHARS`）。Rust 在 480 处拒绝（`MAX_HIGHLIGHT_CHARS`）。显示上限以内（5,000）的剩余字节只用来判断块注释或跨行字符串还开着没有。超过显示上限的行不送尾巴。整批达到合理 diff 上限（约 437 万字符，`MAX_REASONABLE_DIFF_CHARS`）则整次不调用。普通引号在换行处结束 |
| 第一屏在文件结束前先画出来 | 每 24 行一块 |
| 长行横滚只给可见窗口上色 | 那一截自己解析（`fresh`） |

## 同一套文法，别的引擎

syntect 实现的是 TextMate / Sublime 模型：一行、Oniguruma 规则、一个活过换行的栈。它不是那份 TypeScript 分词器的移植。VS Code、Monaco、Cursor 和 Shiki 跑的分词器是 `vscode-textmate`，Oniguruma 编成 WebAssembly（`vscode-oniguruma`）。Cursor 的编辑器是 Monaco，不是 CodeMirror。CodeMirror 6 用 Lezer 解析，那是整篇文档的增量解析，更靠近 tree-sitter，不是这个行栈。

主题里的 `tokenColors` 把 `keyword.control.javascript` 这种 scope 配成颜色。Bayon 把这些 scope 收成 `hljs-*`，所以换主题不用重新解析（[0028](../adr/0028-code-color-follows-the-theme-zh.md)）。

| 库 | 它是什么 | 为什么不进 |
| --- | --- | --- |
| giallo 0.2（getzola/giallo；也曾以 zalo 发布） | 对着 `vscode-textmate` 的 token 做的 TextMate 引擎。Zola 0.22 用它换掉了 syntect。语法和主题来自 Shiki 那套。公开的渲染器是 HTML。内置 dump 大约 1.14 MiB，220 多种语言 | 0.2，提交大约 65 个，真正的消费者是 Zola。在 `rust-onig` 追上之前，它 fork 了那份正则库。许可证是 EUPL-1.2。它一开始是 tree-sitter 高亮，大约 50 种语言就要加到 100 MB 量级，所以改了路线。它补的是语法新鲜度，不是 diff 的行接口 |
| syntaxmate 0.1 | Rust 的 TextMate 分词器，自带语法，不用 Oniguruma。输出用 `vscode-textmate` 对过 | 0.1。打包好的路径是 HTML、ANSI 和主题 |
| syntect-tmlanguage | 把 `.tmLanguage.json` 改写成 syntect 已经能解析的 YAML | 引擎仍是 syntect。`begin` / `while`、`\G`、按 scope 注入，改写保不住 |
| neco-syntax-textmate | syntect 的包装，把 scope 收成一个小的 `TokenKind` 枚举 | 同一个引擎，区分比 `hljs-*` 还少 |

syntect 没有实现这些 crate 要补的新语法特性：`begin` / `while`、`\G`、按 scope 注入（trishume/syntect 的 issue 271）。它自带的 Rust 语法已经旧了好几年，不认识 `async` / `await`。Bayon 不用那份自带包。语法来自 two-face，仍是 Sublime 那种格式，所以上面三个特性还是没有。scope 只收成十几档 `hljs-*` 时，新关键字顶多涂得粗一点。diff 不会因此断掉。

## tree-sitter

包装不会比底下的引擎更快。不裁剪的 yarn 文件上，快的是引擎本身（见下）。这些都没有一条能跨过删除行和新增行的行栈。

| 库 | 它返回什么 | 为什么不进 |
| --- | --- | --- |
| tree-sitter-highlight | 整段 buffer 上的 capture 名 | 唯一另一个真正的引擎。它没有可以沿着 diff 往下带的行状态 |
| syntastica，以及 verdant 再发布 | 同上，外加一套语法包 | 成本在语法包。crates.io 上的语法会过期；git 依赖编译很久 |
| lumis（原 autumnus） | 带 Neovim 主题的 HTML 或 ANSI。`highlight_iter` 也能给出字节区间和 scope 名 | 区间仍然要一张新的 class 表。默认 crate 带上全部语言和主题集 |
| arborium 0.1 | HTML（`<a-k>`、`<a-f>`）或原始 span | span 比 lumis 的 HTML 更靠近 `HighlightRun`。标签是主题槽，解析仍是整段 buffer。语言按 feature 打开，两个包装里它更轻 |
| inkjet | — | 已归档。作者指向 lumis |

## 不是高亮器

| 库 | 它是什么 |
| --- | --- |
| highlight.js | demo 和单测的分类器。同一套 `hljs-*` 名字。它不会用真正的文法状态跨过换行。桌面端这条路径存在，是因为块注释必须活过换行 |
| logos | 词法器生成器。你自己写的一份语法变成 token 枚举。不是多语言高亮 |

## yarn-4.12.0.js

Release 构建。耗时是同一天在 syntect 5.2 上测的，依赖随后定为 5.3。5.3.0 没有改 `parse_line`。syntect 的时间含 scope 到 class 的映射。tree-sitter 的时间是 tree-sitter-highlight 0.25 走完 JavaScript 的 highlight 事件。`first` 含语法预热。`median` 是后面几次的中位数。

| 输入 | syntect | tree-sitter-highlight |
| --- | ---: | ---: |
| 每行前 240 个字符（约 97 KB），桌面端那一批 | 95 ms | 38 ms |
| 每行前 5,000 个字符（约 708 KB） | 1.1 s | 238 ms |
| 整文件，2.99 MB | 59 s | 1.8 s |
| 语法加载，一次 | 1–6 ms | 12–182 ms |

那条 337,344 字符的行单独看不贵（syntect 19 ms，tree-sitter 2 ms）：它是一个模板字符串。那一分钟来自按顺序解析成百上千个长行。所以被裁开的行不保留解析器的栈，解析窗口停在一屏的宽度。超过 5,000 字符的行不把尾巴送过 IPC，扫描只覆盖显示上限以内的剩余部分。整批文本达到约 437 万字符时，这次分类调用不发出，画面照常画。不要把 `MAX_HIGHLIGHT_CHARS` 往 5,000 抬。5,000 字符的显示上限（`MAX_HIGHLIGHT_LENGTH`）是绘制，不是解析。

## 维护

syntect 5.x 稳定，也慢。`parse_line` 的形状保持了很多年：5.2 在 2024-02，5.3.0 在 2026-08，中间那次发布是死循环和加载修复。作者把项目写成大体完成。他仍会看补丁。他没有在做下一套文法。2026-09 跟踪器上大约有 124 个未关闭 issue。2026-04 起有一叠未合并的 pull request，目标是 6.0，用来解析更新的 Sublime 语法包，并再修一批挂起。这些不在 5.3 里。Bayon 钉的是 5.3。

真正跟着 VS Code 语法走的是 giallo。它也是 0.2。syntect 的积压意味着不要等 6.0 来修好 `async` / `await`。不意味着用这个 0.2 换掉已经接上的行分类器。

## 何时重开

下面两条有一条成立，就重开这份笔记：

1. 产品要求是一批里给一份不裁剪的数 MB 文件上色。在那份文件上重测 tree-sitter-highlight。不要从 lumis 或 arborium 起步：它们是在同一个解析器上面再加一层主题渲染。
2. 用户能看出颜色错在「只有当前 VS Code 语法才涂得对」的写法上，而 syntect 6.0 还没带上那些特性。在 Bayon 已经在分类的那些行上重测 giallo。不要从 syntaxmate、syntect-tmlanguage 或 neco-syntax-textmate 起步。
