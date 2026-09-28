# Bayon 编码规范

[English](./Coding-Standards.md)

## Git Hooks

**husky + lint-staged**：`bun install` 之后会自动装 hook，只格式化暂存文件。

注意：lint-staged 现在跑的是 `biome format --write`，**不会整理 import 顺序**。CI 跑的是 `biome ci .`（会查 import）。提交前请再跑 `bun run format:check`。详见 [质量清单](./Quality-Checklist-zh.md) § 3。

## React / TypeScript

### 必须用显式 `<Fragment>`，禁止 `<>`

可读、风格统一、DevTools 更好找。

```tsx
import { Fragment } from 'react';

return (
  <Fragment>
    <div>Content 1</div>
    <div>Content 2</div>
  </Fragment>
);
```

条件渲染、`map` 里包多个节点、组件返回多个根节点，都用 `<Fragment>`。`map` 时把 `key` 放 Fragment 上。

## 提交前本地检查

```bash
bun x @biomejs/biome ci .
bun run typecheck
cd apps/desktop/src-tauri && cargo fmt
cd apps/desktop/src-tauri && cargo fmt --check
cd apps/desktop/src-tauri && cargo clippy --all-targets -- -D warnings
cd apps/desktop/src-tauri && cargo test
```

1–4 提交前必须过。5–6 本机环境不行（例如 edition2024）可以交给 CI。

## TypeScript

- 开 strict
- 不要无故 `any`
- 对外 API 写清楚类型
- 对象结构用 `interface`，联合/复杂类型用 `type`

## 命名

| 种类 | 风格 | 例子 |
| --- | --- | --- |
| 组件 | PascalCase | `BlamePanel` |
| 函数 / 变量 | camelCase | `openBlame` |
| 常量 | UPPER_SNAKE_CASE | `MAX_FILE_SIZE` |
| 类型 | PascalCase | `FileBlame` |

## 图标与破坏性文案（也是无障碍）

读屏和菜单里通篇 `Delete` / `Add` 分不清删的是谁。可见文案、`aria-label`、确认框标题与按钮都要**带上对象**：`Delete tag`、`Delete branch`、`Drop stash`、`Delete file`。

图标同样：优先 lucide「名词+动作」（`GitBranchPlus`、`TagPlus`/`TagMinus`、`FolderPlus`/`FolderMinus`、`ArchiveX`、`CloudOff`、`Eraser`、`FileX`、`UserMinus`），少用裸 `Plus` / `Trash2`。细节见英文 [Coding-Standards.md](./Coding-Standards.md) 与 `angkorgit-frontend` Accessibility。

## 注释

能靠代码说清就别写。写就写 **为什么**，不写「是什么」。公开 API 用 JSDoc。

## 测试

- 新功能要有单元测试（`tests/unit/*.test.ts`，`bun:test`）
- 用户关键路径才加 E2E
- 测试名说清楚在测什么行为

## Commit

英文。`<type>: <description> (#N)` — 有票才带 `#N`（`feat` / 上游 `fix` 必带）。没 push 的本地修正不带 `(#N)`，改原 commit。

`feat` / `fix` / `refactor` / `style` / `test` / `docs` / `chore`

本仓 issue / PR / 评论只用英文。源码（含注释、界面文案）不写中文。仓库文档中英双语（`docs/*.md` + `docs/*-zh.md`）。上游 issue 仍是英文，见 `angkorgit-issue`。

## 性能

大列表用 `@tanstack/react-virtual`（`VirtualDiff`、commit graph 已有先例）。React Compiler 会自动 memo，不要默认再写 `useMemo` / `useCallback` / `React.memo`。非关键资源懒加载。

## 无障碍

可交互元素要有 `aria-label`、键盘可达、语义化 HTML、合适的 ARIA。完整四件套见 [质量清单](./Quality-Checklist-zh.md) § 1。

截断文本：完整字符串用 `sr-only` / `aria-label` 给 AT，可见截断部分 `aria-hidden`。鼠标 tip 用 `Hint`，同一节点不要再挂原生 `title`。仓库相对路径用 `FilePathLabel` + 调用方 `Hint` + 行上 `aria-label={path}`。

焦点框、列表浅底、标题和文字划选见 [焦点与划选](./notes/focus-interaction-zh.md)。

列表盘面（Changes、commit 文件列表、提交图）：滚动视口 `px-2`，再加上 `ScrollView` 的上下内边距；行浅底用 `rounded-list`，不要通栏。见 [列表样式](./notes/list-style-zh.md)。

列之间的方向键：上下留在列表里。左右在大纲无动作时走到点名的邻居。见 [列之间的方向键](./notes/column-arrows-zh.md)。

列表共用一个键盘光标：选中行留浅底，不要画整岛焦点框。Tab 停点必须在 `:focus-visible` 上画出变化；子控件已经是停点时，只负责方向键的外壳用 `tabIndex={-1}`，避免空拍。Checkbox 任何状态都是外侧同一圈中性灰。左右在列之间的走法见 [列之间的方向键](./notes/column-arrows-zh.md)。File view 停住再跟上，不要每按一下就开 Diff。见 [ADR 0008](./adr/0008-file-view-follows-the-list-cursor.md)。Graph ↑/↓ 立刻走高亮，Inspector 停住再跟上。大文本 Diff / Blame 直接画，长行按视口切开。见 [ADR 0009](./adr/0009-large-diffs-wait-for-show-diff.md)。路径 / OID / ref 用 JetBrains Mono；commit 句子留 Inter+ss02。见 [ADR 0010](./adr/0010-identifiers-jetbrains-prose-inter-ss02-zh.md)。

**文字划选：** `html` 默认 `user-select: none`。源数据自己打开 `select-text`（commit 说明、作者、时间、Graph 摘要、画出来的路径、Last commit、Editor 顶栏路径）。`pre`、`[data-select-scope]`、`[data-diff-row]` 已经是 text。父级 `select-none` 挡不住子级 `select-text`。按钮、芯片、工具栏、状态栏、列表行保持不可划——一点就复制或跳转的控件不再变成拖选目标。⌘A 跟最近一次点击走（说明块，或指针下的 diff 一侧）；文本框仍然优先。完整约定见 [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md) § Visual。

**Menu flash（快捷键确认闪烁）：** 快捷键已执行、且有可见的 toolbar 按钮或菜单项对应该命令时，用 **`bg-control-active`**（与 ghost 按下相同）短暂亮约 150–200ms。悬停用更淡的 `bg-control-hover`。透明度在 `packages/design-system/src/tokens.css` 的 `--control-hover-a` / `--control-active-a`。不要改 toggle 的 `pressed`，也不要复用 `animate-locate` / Diff `flashLines`。正在输入、焦点在 Editor / Terminal、或结果已占满画面时不闪。`.reduce-motion` 下不播动画。完整约定见 [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md) § Visual。
