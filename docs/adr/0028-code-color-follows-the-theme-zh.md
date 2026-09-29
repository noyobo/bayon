# 代码色跟着主题走

[English](./0028-code-color-follows-the-theme.md)

代码视图用 TextMate 语法分词，用主题变量上色。切换主题是 `applyTheme` 换文档 class（[0014](./0014-theme-registry-owns-palette-contract.md)）。Diff、Blame 和冲突解决器不重新分词。

分类器仍吐出 `hljs-*` 角色类。这些规则在 `tokens/syntax.css`，读 `--syntax-*`。注释读 `--faint-foreground`。Diff 的行底、词标记和 minimap 读 `--diff-add-bg` / `--diff-del-bg`。

冲突的代码行用同一套底色。当前侧是 old，incoming 是 new。`highlightedLineHtml` 是唯一的那个函数。未解决行仍是 danger。Accept 和 Remove 仍是 info 和 success：它们是操作，不是代码。Blame 保留自己的行列表，调用 `highlightLine`。它不是 diff。终端仍把十六进制烤进 xterm，主题变了再重绘。代码视图不这样做。

分类器何时运行仍见 [0008](./0008-file-view-follows-the-list-cursor.md)。这篇只决定 token 怎么上色。

## 考虑过的方案

- **TextMate 语法** — 采用，只负责分类。引擎是同步的，跟 diff 面板走。角色类仍是 `hljs-*`，主题文件只要填 `--syntax-*`。VS Code 扩展宿主仍不做。
- **再做一个编辑器主题偏好** — 否决。明暗一对已经各带自己的语法色。跟系统走时换的是整个 theme id。
- **一个 code-view 包，或让 Blame 走 DiffViewer** — 否决。共用的是上色函数和 token。面板保持分开。
