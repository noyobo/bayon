# 质量清单

[English](./Quality-Checklist.md)

终端按键归属：同时检查捕获阶段的编辑命令和原生菜单快捷键。即使选中了输出，Ctrl+C 也必须交给 PTY；Esc 必须到达前台 CLI，不能收起面板或结束会话。全局快捷键须显式声明允许在终端内使用；应用浮层自行处理 Esc。

---
- **用途**：从线上问题总结出来的质量门禁
- **读者**：所有开发者（开 PR 必看）
- **相关**：[测试指南](./Testing-Guide-zh.md)、[开发](./Development-zh.md)、[Skills](./README-zh.md#skills)
- **教训来源**：Blame 功能 E2E 失败、CI import 顺序、FileListRow 在 WKWebView 里选中抖动、源数据划选（⌘A 跟着对象身份重置、flex 裁切提示条）
---

## 速查

| 阶段 | 关注 | 工具 |
| --- | --- | --- |
| 设计 | 无障碍 | 心里过一遍 |
| 实现 | 先写单元测试 | `bun:test` |
| 提交前 | 格式 + import | Biome |
| 开 PR 前 | 本地跑一遍 CI | 脚本 |
| Review | 清单勾完 | GitHub |

---

## 1. 设计：无障碍不是事后补丁

每个可交互元素都要：

```tsx
<div
  role="button"
  tabIndex={0}
  aria-label="Clear all"
  onClick={handleClick}
  onKeyDown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  }}
>
```

**为什么**：E2E 用 `getByRole('button')`。没有 `role`，测试会莫名超时「找不到元素」。

清单：

- [ ] 本仓已有对应 issue（先搜；标题正文用英文）
- [ ] 有 `role`
- [ ] 键盘能到（`tabIndex`、`onKeyDown`）
- [ ] 读屏友好（`aria-label` / `aria-describedby`）
- [ ] **动作要带名词** — 菜单 / 确认框 / 图标按钮的 `aria-label` 说清对象（`Delete tag`、`Delete file`），禁止通篇光秃 `Delete` / `Add`。图标用语义标记（`TagMinus`、`GitBranchPlus`…），少用裸 `Trash2` / `Plus`（无障碍：每行都叫 Delete 等于没法用）。见 `angkorgit-frontend` Accessibility
- [ ] 截断文本向 AT 暴露完整字符串（`sr-only` / `aria-label`）；可见截断部分 `aria-hidden`
- [ ] 鼠标 tip 用 `Hint`，同一节点不要再挂原生 `title`（避免双 tip）
- [ ] 焦点可见（`:focus-visible`）。Tab 停点必须画出变化；`outline-none` 又没有 `focus-visible` 的环、底或边，就是空拍。子控件已经是停点时，只负责方向键的外壳用 `tabIndex={-1}`。没有子停点的组合（Graph、commit 文件列表）保留一个停点，并画内圈环。Checkbox 任何状态都是外侧同一圈中性灰。不要再画整岛焦点框。贴齐岛圆角的标签：填色铺满角，环跟着岛的半径。File view 停住再跟上（[ADR 0008](./adr/0008-file-view-follows-the-list-cursor.md)）；Graph ↑/↓ 同一套。大文本 Diff / Blame 直接画，长行按视口切开（[ADR 0009](./adr/0009-large-diffs-wait-for-show-diff.md)）。画法见 [焦点与划选](./notes/focus-interaction-zh.md)。列表盘面见 [列表样式](./notes/list-style-zh.md)。左右键见 [列之间的方向键](./notes/column-arrows-zh.md)。
- [ ] **文字划选** — 源数据用 `select-text`（或本来就是 text 的 `pre` / `[data-select-scope]` / `[data-diff-row]`）。信息弹窗的标题、说明、正文通过 `[data-select-scope]` 开启划选；toast 标题与说明也允许划选。除浏览器 demo 外，还要在 WebKit 中检查拖选和复制。界面保持 `user-select: none`。子级 `select-text` 盖过父级 `select-none`。一点就复制或跳转的按钮不要再加 `select-text`。见 `angkorgit-frontend` § Visual。
- [ ] **推送引用身份** — 调用推送或 pre-push hook 前先跳过相同引用。标签比较直接对象 ID，不能只比较剥离后的提交；同名不同对象的标签不得覆盖。启用 tags 时同样检查 force-with-lease。
- [ ] 每条视觉接缝只有一个间距所有者：画布边缘用 padding，普通同级元素优先用 CSS `gap`，可调整面板由 `ResizeSeparator` 提供间距。禁止把 gap / separator 宽度与相邻 padding 或 margin 叠加，也不要在组件 class 和全局 CSS 中重复设置同一个间距属性。
- [ ] Chrome 使用对称 padding 和内容撑开的容器。固定高度必须有渲染或行为契约（例如虚拟列表行、SVG graph lane），并由一个共享常量约束；需要对齐的同级行必须共享同一 inset。
- [ ] **模式轴（组合门禁）** — 表面有开关时（Diff whole/wrap/split、WC 筛选/树、Graph side-lane…）先列出轴，写出交叉后仍必须成立的句子。paint/视图模式不得悄悄关掉能力。见 `angkorgit-workflow` → Mode axes。不要用 N×M 单测矩阵冒充组合覆盖；锁 seam + demo 打到交叉形。
- [ ] **主题 class** — 禁止原子 token（`bg-primary/10`、`opacity-50`、`rounded`、`rounded-sm`、`rounded-md`、`rounded-[8px]`、十六进制）。只用角色 utility。缺的样子是新的家族 token，再在 `theme.css` 映射。见 [AGENTS.md](../AGENTS.md)。`tests/unit/themeAtoms.test.ts` 的计数只能降。

---

## 2. 测试金字塔

黄金法则：**能下沉的下沉**。

| 类型 | 用来测 | 例子 |
| --- | --- | --- |
| 单元 | 属性、结构、纯逻辑 | `expect(content).toContain('role="button"')` |
| E2E | 关键用户路径 | 打开仓库 → 看 graph → 解决冲突 |

数字以 `tests/` 里实际文件为准，文档里的 13 / 158 会过时。

新功能：在 `tests/unit/{feature}.test.ts` 检查 a11y 属性存在、菜单不要重复、空/单条/最大/缺数据。E2E 用 `getByRole`，不要用 CSS class。测行为，不测实现。

---

## 3. 提交前

当前 husky 只跑 `biome format --write`，**不会整理 import**。CI 跑 `biome ci .`，会查 type import 是否在前。本地过、CI 挂，就是这个坑。

提交前：

- [ ] `bun run format:check`（= `biome ci .`）
- [ ] import 顺序过了
- [ ] 改动重新 `git add`

---

## 4. 开 PR 前（本地模拟 CI）

```bash
bun run format:check
bun run typecheck
bun test
bun run build
bun run test:e2e

# 动过 Rust 再加：
cd apps/desktop/src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

本地 5 分钟，好过 CI 失败干等 30 分钟。

- [ ] 上面都过
- [ ] 新逻辑有单元测试
- [ ] 用户路径变了才改 E2E
- [ ] 文档：README / CHANGELOG / 工作流变了就改 skill
- [ ] 没有 `console.log` / `debugger`
- [ ] UI 改动准备了截图（深浅色）

---

## 5. PR 本身

先 grep 确认宣传的功能真的在代码里。文档勾：`CHANGELOG.md`、skill、README。自己看一眼 `git diff`：没有冲突标记、没有无用 import、没有无故 `any`。

冲突编辑器遇到外部修改时保留草稿，区分“清除标记”和“索引已解决”，写入前再次核对磁盘内容与 Git 冲突状态。

无障碍 / 测试 / 合并前清单见 `.github/PULL_REQUEST_TEMPLATE.md`。

---

## 6. E2E 超时怎么查

**错**：加 timeout、瞎 `wait`、重试。

**对**：

1. `await page.screenshot({ path: 'debug.png' })` 看实际画面
2. `await page.pause()` 打开 inspector
3. `getByRole('button')` 失败 → 看 HTML 有没有 `role="button"`
4. 超时 99% 是缺属性，不是时序。修 `role`，不要修 `waitFor`

| 现象 | 根因 | 修法 |
| --- | --- | --- |
| Element not found | 缺 `role` | 补上 |
| Resolved to 2 elements | 组件重复 | 收到共享组件 |
| CI 挂、本地过 | hook 比 CI 松 | hook ⊇ CI |
| Import 顺序 | format ≠ check | `biome check --organize-imports` |

---

## 7. CI

PR 要打 `ci` 标签才会跑。阶段：Format → Typecheck → Test → Build → E2E → Rust。`fail-fast`。测试挂了就修，不要靠重试。

---

## 8. 合入后

E2E 有没有抓到单元漏的？合入后有没有 bug（哪道门没拦住）？CI 耗时？教训写回本文件；工作流变了改对应 skill。

---

## 血泪

1. **无障碍不是可选项** — 缺 `role` 导致 E2E 超时。预防：单元测试断言属性存在。
2. **金字塔要守** — a11y 放单元（<1s、报错准），E2E 只留用户路径。
3. **本地检查 ⊇ CI** — format 不管 import，check 管。
4. **先截图再猜** — 超时信息几乎没用。
5. **代码现状 ≠ git 史** — 标「没做」之前先 grep。
6. **`bun run dev` ≠ Tauri** — 文件行选中在 Chromium 不抖、WKWebView 抖：focus 滚动亚像素 + 半透明 hover 叠在选中底上。行不要 `tabIndex`（焦点在 Files 整列）。`pointerdown` 拦住 focus 滚动（`mousedown` 在 WK 里已经晚了），淡出层跟选中/hover 同色，virtualizer 的 `offsetTop` / `translateY` 要 `Math.round`。列表 chrome 必须 `bun tauri:dev` 过一眼。
7. **相邻 Hint：关 hoverable + skip delay** — 悬停 Create tag 仍显示 Stash tip：Radix grace area 扣住上一个 tip。关 `disableHoverableContent` 后若 `skipDelayDuration={0}`，相邻又会再等满 400ms。应 `disableHoverableContent` + `skipDelayDuration={300}`（首次仍 400ms，邻接立刻切换）。见 [#81](https://github.com/noyobo/bayon/issues/81)。
8. **Tip Frame 启动路径：新组件默认 lazy** — 冷启动不应再解析 Diff / 终端 / router / Tabster / Select，也不要用手写骨架或 Logo 描边盖住 tip。首帧是 host 注入的 HEAD 行。写组件前问：tip 要不要这个模块？不要就 `lazy` / 子路径入口，别从 `App` / Toolbar 静态引进来。见 `.cursor/rules/boot-path-components.mdc`、`angkorgit-frontend` § Boot path、[#116](https://github.com/noyobo/bayon/issues/116)。
9. **触发异步操作的弹窗不是 Confirm** — push-rejected 弹窗最初没有 loading（按钮不转圈），Cancel 还 `throw` 出 unhandled rejection 弹了 dev 报错层。根因：照抄 `confirm.tsx`（点一下 resolve 即关），异步操作在弹窗关掉之后才跑，spinner 没有落脚点；`catch { toast.error; throw }` 在 `void pushOperation()` 这种 fire-and-forget 下变成 unhandled rejection。修法：弹窗自己托管异步（`onForce` / `onRebase` handler）——被点按钮显示 `Spinner`、其余按钮 `disabled`、运行期间挡住 ESC/点外面，成功才关、失败 `toast.error` 但保持打开;Cancel 静默 `settle()` 不 rethrow。完成音效走已打补丁的 `toast`（`toastOutcome` → `withSound`），无需额外接线。预防：弹窗/确认框只要会触发耗时操作，spec 必须写清 (1) 是否保持打开 + 按钮 loading，(2) 成功/失败/取消的反馈（toast + 音效 + 关或不关），(3) fire-and-forget 调用取消/失败时**不能** rethrow。别套 close-on-click 的 Confirm 模式。见 [#151](https://github.com/noyobo/bayon/issues/151)。
10. **paint 模式不是能力锁（模式轴）** — Whole-file Diff 曾藏掉 EOF、关掉 hunk 勾选，勾选后又收成短 hunk。根因：把 `fullFileDiff` 当成功能孤岛；单例单测只证了 expand/EOF，从没交叉 whole × mixed × stage。N×M 矩阵单测仍会漏产品规则。修法：whole 只填上下文并保住 stage 下标；DiffPanel 不再因 whole 关掉 hunk/行 stage。ignore-whitespace 若要关 stage，必须有引擎理由。预防：改任何开关/paint 前走 `angkorgit-workflow` 的 **Mode axes** 门禁——写出交叉句、demo 打到交叉形、单元锁 seam；表面多一个开关就补产品轴表。
11. **源数据默认不可划；⌘A 不要跟着对象身份走** — 点说明或 diff 一侧再按 ⌘A，会选中整个窗口，或者开了 Whole file 之后什么都选不中。选区提示条的字被从中间裁掉。根因：`html` 是 `user-select: none`，源数据得自己打开，整页全选会扫到每一个打开的节点。Whole file 每次渲染都新建一个 `FileDiff`，重置 effect 盯着这个对象，下一次绘制就把侧选清掉。提示条是 flex 行里的 `absolute`，行默认 `align-items: stretch`，把行盒裁了。修法：`selectAllAction` 跟最近一次点击（文本框仍然优先）。diff 一侧是逻辑选区，用 `diffSelectKey` 重置。提示条用 `self-start` 和 `w-max`。作者、时间、摘要、画出来的路径是 `select-text`。hash 按钮、芯片、工具栏、状态栏、列表行仍是控件。预防：选区重置不要盯 `FileDiff` 身份。一点就复制或跳转的控件不要再加 `select-text`。见 `angkorgit-frontend` § Visual。

完美 PR：设计就有 a11y、有开关就过模式轴、逻辑有单元（seam 不变量，不是笛卡尔矩阵）、关键路径有 E2E、本地 CI 过、文档数字对、UI 有截图。前面多 30 分钟，后面少排两小时。
