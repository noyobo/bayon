# Diff 代码组织

[English](./diff-organization.md)

用途：说明 patch 数据、展开、坐标、绘制和交互的归属。连接带绘制不属于此次重构。

路径相对于 `apps/desktop/src/features/diff/`。

| 位置 | 职责 |
| --- | --- |
| 根目录 | 面板／文件编排、共享 viewer 与工具栏 |
| `model/` | 纯行投影、展开与变更区域语义 |
| `document/` | 加载、文件正文与 patch 匹配、展开状态与绘制数据组装 |
| `layout/` | 行高、坐标、文本测量、视口适配与 change bar 几何 |
| `render/` | React 代码行、行号、chrome 与虚拟视图绘制 |
| `interaction/` | 选择／复制、搜索、阅读位置与文件导航状态 |
| `layout/legacy/` | 保留旧连接带几何实现，供参考和已有测试使用 |

纯 model 直接从 core 导入配对逻辑，不加载 React 或 render。展开变换保留在 `model/textDiffExpansion`，React 状态由 `document/useExpandedDiff` 管理。纯 `layout/rowMetrics` 不再依赖 gutter 控件或主题绘制。

`buildRowLayout(rows, heightOf)` 提供一份有序坐标表和总高度。Inline／左右对比绘制按换行宽度构建它，虚拟列表行高估算、小型 split 完整行列表、change bar 和变更导航偏移共用结果。视口适配继续负责可见行、文件栈内偏移和滚动。原始修改行对象经过投影和展开后，仍是提交选择的身份。

`diffViewChrome` 按阅读用途和空白比较模式控制 change bar 与选择能力。工作区开启空白过滤时隐藏两类控件，恢复精确比较后重新显示。整文件提交选择保留在 selection store，与布局独立。

调用方和测试直接导入负责该行为的模块，没有根目录兼容转发文件，也没有新增启动绘制依赖。旧连接带模块不参与当前代码行或 change bar 布局。

拆行／合行的词级高亮独立于布局配对。Core 的 `wordDiffLines` 跨换行比较 token 流，再将片段映射回原始各行，沿用 `wordDiff` 的标识符边界规则和计算上限。比较先锚定完整标识符（包括美元符号前缀），再对子词细化未匹配区间；两个阶段共用同一计算预算。浏览器和桌面语法准备阶段由 `render/diffShared` 登记一对多、多对一的变更块，可见行再惰性计算并共享块内片段。Inline 和左右对比共用这些标记，没有布局配对行的新增行也能高亮。其他替换形状仍沿用逐行高亮，移动块保留移动配色。在 demo 的 `CommitGraph.tsx` 中，对照 12000 行的 import、13000 行的回调和 14000 行的美元符号前缀 import 前后插入，交叉检查两种布局、换行及 Word diff 开关。

手工回归：运行 `bun run dev`，在 Changes 打开 `CommitGraph.tsx`，交叉检查 inline／左右对比、换行、上下文展开和 hunk 勾选。在 `whitespace-fixture.ts` 开启 Ignore whitespace，应隐藏 bar 和勾选；关闭过滤后恢复。在 History → `feature/lanes` 检查 `reviewRows.ts` 的折叠及滚动到下一个文件。位置和选择应保持稳定。

虚拟 Diff 渲染器在文件数据或 hunk 形状变化时保留挂载实例，由行 key 负责节点复用，行布局与虚拟列表测量原地更新。阅读位置、水平平移和文本选区继续使用已有的数据更新钩子。手动回归：在 Changes 中反复切换 `src/demo/switch-long.ts` / `src/demo/switch-short.ts`，分别使用 inline/split、换行及 Whole file；代码区域应保留挂载节点，显示当前文件并恢复对应阅读位置。
