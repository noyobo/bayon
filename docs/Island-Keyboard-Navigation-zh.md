# 岛屿键盘导航理想模型

本文描述持续按住同一个方向键（↑/↓/←/→）时，焦点在 Island、Island item
和 Composite 之间连续移动的理想效果。

```mermaid
flowchart TD
  holdKey["持续按住方向键 D"] --> editMode{"处于原生编辑模式？"}

  editMode -->|"是"| nativeMove["Input、Editor、Terminal 使用原生方向键"]
  nativeMove --> escKey["Esc 返回 Island 导航"]
  escKey --> holdKey

  editMode -->|"否"| itemType{"Active item 是 Composite？"}
  itemType -->|"否：普通 Island item"| findInside
  itemType -->|"是"| ownsAxis{"Composite 拥有 D 方向轴？"}

  ownsAxis -->|"否"| findInside
  ownsAxis -->|"是"| canMove{"内部游标还能移动？"}
  canMove -->|"是"| moveCursor["移动列表行或 Tab"]
  moveCursor --> holdKey
  canMove -->|"否：到达首尾"| findInside

  findInside{"当前 Island 内的 D 方向还有 item？"}
  findInside -->|"有"| focusItem["聚焦 D 方向最近的 item"]
  focusItem --> holdKey

  findInside -->|"没有"| leaveIsland["退出当前 Island"]
  leaveIsland --> findDirect{"D 方向存在 Island？"}
  findDirect -->|"有"| enterIsland
  findDirect -->|"没有"| findSide["按 D 的次方向寻找 Island"]
  findSide -->|"找到"| enterIsland
  findSide -->|"仍没有"| wrapScreen["从屏幕对侧环回"]

  wrapScreen --> enterIsland["进入目标 Island"]
  enterIsland --> edgeItem["选择目标 Island 入边缘的首个 item"]
  edgeItem --> holdKey
```

## 方向回退

- `↓`：下方 → 右方 → 从顶部/左侧环回
- `→`：右方 → 下方 → 从左侧/顶部环回
- `↑`：上方 → 左方 → 从底部/右侧环回
- `←`：左方 → 上方 → 从右侧/底部环回

## 领域词汇

- **Island**：稳定的空间键盘作用域。正式名称为 Toolbar island、Graph island、
  Inspector island、File-view island、Terminal island。
- **Island item**：Button、SearchInput、Checkbox 等原子操作，四方向均参与空间导航。
- **Composite**：拥有内部游标和方向轴的 Island item。
- **Working copy** 和 **Commit details**：Inspector island 承载的 Surface，不是 Island 名称。

## Active 视觉

- Island 只定义键盘路由作用域，不再绘制外围 active 框。
- Button、Checkbox 等普通 active item 使用 15% 主色背景。
- Input、SearchInput、Textarea、Select 和可编辑文本保留正常表面色，改用向外扩展的
  80% 主色 border，并叠加向外扩展的 4px、15% 主色 halo。
- active 框跟随组件边界：独立字段画在字段自身；Graph Find、Commit message 等复合编辑器
  只画最外层壳，内部 input/textarea 不重复画框。
- 选中态和按下态仍使用主色文字，与键盘 active 状态分离。

## Composite 方向所有权

- Files、Graph 等纵向 Composite 只拥有 `↑/↓`。
- TabStrip 等横向 Composite 只拥有 `←/→`。
- Editor、Terminal 在交互模式中拥有双轴。
- Composite 只有在内部游标实际移动时才能消费方向键。
- 到达首尾或遇到不拥有的方向时，必须把该方向交还 Island 导航。

## 连续导航规则

1. 普通 Island item 使用四方向寻找屏幕上最近的 item。
2. Composite 先沿自己拥有的轴移动内部游标。
3. Composite 到达首尾后，继续寻找当前 Island 内同方向的 item，不能钳制并吞掉按键。
4. 当前 Island 内没有目标时，退出 Island 并寻找同方向的 Island。
   候选 Island 必须优先与移动轴垂直重叠：例如 `→` 优先选择垂直范围与当前
   Island 重叠的目标，不能仅因 Toolbar 中心点在右侧就选中 Toolbar。
5. 同方向没有 Island 时使用次方向；仍没有时从屏幕对侧环回。
6. 同一个方向键保持按下期间记录已访问的 Island；所有可见 Island 都访问一次后，才开始下一环。
7. 进入新 Island 时，从入边缘选择首个 item，不恢复上次位置，避免跳过控件或形成两点循环。
8. 焦点移动只改变键盘位置，不关闭 Diff、不改变布局，也不执行其他业务操作。
9. 从 Inspector Files 按 `→` 时，先刷新当前文件内容，再进入 File-view island。

导航使用 Island 的实际屏幕几何，不分别硬编码 Standard 和 Preview。布局切换或拖动调整
尺寸后，同一套“方向 + 垂直轴重叠”规则仍能得到当前画面中的邻居。

## 交互模式

- Enter 让 Input、SearchInput、Editor、Terminal 或 Composite 进入原生交互模式。
- 交互模式中的方向键由控件自身处理。
- Esc 退出交互模式并返回 Island 导航。
- Dialog、Menu、Listbox、Palette 和 StatusBar 保留各自的标准键盘行为。
