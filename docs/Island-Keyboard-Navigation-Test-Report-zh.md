# 岛屿键盘导航测试报告

> 历史报告：这里验证的空间导航模型已被
> [ADR 0015](./adr/0015-semantic-workspace-focus.md) 取代，相关实现和矩形测试已删除。

日期：2026-09-16

## 结论

岛屿键盘导航相关的 3 个聚焦测试文件已通过：

- 60 个测试通过
- 0 个测试失败
- 370 个断言通过

执行命令：

```bash
bun test tests/unit/islandNavigation.test.ts tests/unit/accessibility.test.ts tests/unit/TabStrip.test.ts
```

## Standard Layout

使用与 Standard 三列布局一致的矩形位置测试以下路径：

- Graph 岛按 `→`：进入 Inspector 岛。
- Inspector 岛按 `→`：进入 File view 岛。
- Inspector 岛按 `↓`：进入下方 Terminal 岛。
- 同方向存在多个候选岛时：优先选择与移动轴垂直方向重叠、距离最近的岛。
- 进入 File view 岛时：优先聚焦显式声明的 `data-island-entry` 控件。

## Preview Layout

使用与 Preview 左侧上下分栏、右侧 File view 一列一致的矩形位置测试以下路径：

- Toolbar 岛按 `↓`：进入 Inspector 岛。
- Inspector 岛按 `↓`：进入 Graph 岛。
- Inspector Files 中选中文件后按 `→`：进入 File view 岛，而不是跳到 Toolbar。
- Graph 岛按 `→`：进入 File view 岛。
- Terminal 不存在时，File view 岛按 `↓`：从相反边缘环回 Toolbar，而不是错误进入与其纵向重叠的 Graph。

最后一项测试发现并修复了一个几何判断问题：原实现仅比较岛屿中心点，会把与 File view 纵向重叠的 Graph 误判为“位于下方”。现在跨岛方向判断要求候选岛确实位于当前岛对应边界之外。

## 通用导航规则

已测试：

- 四方向选择最近控件。
- 主方向没有候选时，按定义的侧向顺序继续查找。
- 当前方向及侧向均无候选时，从相反边缘环回。
- 对齐候选优先于斜向候选，避免 Toolbar 抢占 Preview 的 File view。
- 岛屿入口优先使用 `data-island-entry`，没有声明时再按靠近进入边缘选择控件。
- 切换简单控件后恢复 navigation mode，不保留过期 interaction mode。
- 不恢复旧的岛内记忆控件，避免在岛之间来回弹跳。

## Composite 与交互模式

已测试：

- Graph、Working Copy、Commit Details Files 声明为纵向 Composite。
- 纵向 Composite 在 interaction mode 中拥有 `↑/↓`。
- Working Copy 顶部控件按 `↓` 进入 Changed files Composite 时，自动进入 interaction mode；当前没有可见文件游标时选中第一条可见文件。
- 列表游标仍可移动时，由列表消费方向键。
- 到达首项或末项后继续按同方向键，会请求跨岛导航。
- 纵向 Composite 的 `←/→` 直接交还岛屿导航。
- Inspector Files 按 `→` 时先同步当前文件，再进入 File view 的声明入口。
- TabStrip 声明为横向 Composite，在内部消费 `←/→`，到边界后交还岛屿导航；`↑/↓` 直接跨岛。
- Graph 不再使用全局 Arrow shortcut，避免与岛屿路由重复处理。

## 无障碍与结构契约

已测试：

- Standard 与 Preview 布局结构及稳定岛屿 ID。
- StatusBar 保持贴边 rail，不加入岛屿方向导航。
- Island 不绘制 active 外框；普通 active item 保留 15% 主色背景。
- 可编辑组件使用 80% 主色 border 和向外扩展的 4px、15% 主色 halo，不使用 active 背景；独立字段画自身，
  Graph Find、Commit message 等复合组件只画最外层壳。
- 岛屿内 Composite 不显示独立 focus ring。
- Toolbar、Inspector、Graph、File view、Terminal 的岛屿结构可被导航协调器识别。
- Reorder toggle、文件列表、TabStrip 等控件保留可访问名称和键盘入口。

## 尚未由自动化覆盖

本次结果是单元测试和源码结构测试，不等同于真实 WebKit 窗口中的视觉验收。以下项目仍需人工复测：

- 长按方向键时，操作系统 key repeat 下的完整连续环路。
- 普通控件的 15% active 背景与可编辑控件的 inset 框在各套主题下是否清晰。
- Enter 进入 Input、Editor、Terminal 的 interaction mode，Escape 返回 navigation mode。
- Dialog、Menu、Command Palette 打开时是否完全暂停岛屿路由。

## 人工复测步骤

1. 运行 `bun run dev`，使用 Demo 数据测试稳定的文件和提交列表。
2. 在 Standard layout 从 Graph 开始，连续按 `→`，确认依次进入 Inspector、File view；打开 Terminal 后从 Inspector 按 `↓` 进入 Terminal。
3. 在 Preview layout 的 Inspector Files 选中文件并按 `→`，确认 File view 的首个入口控件获得 active 状态。
4. 在 Inspector Files 和 Graph 列表持续按 `↓` 到末项，确认继续按键会离开当前岛，并最终环回已访问过的岛。
5. 打开 SearchInput、Editor、Terminal 和任一 Dialog，分别确认 Enter/Escape 模式切换及 Overlay 阻断。

通过标准：焦点路径与上述顺序一致；Island 无外围 active 框；普通 active item 显示主色背景，可编辑 active item 显示 inset 主色框；不存在方向键无响应或在两个岛之间反复弹跳。
