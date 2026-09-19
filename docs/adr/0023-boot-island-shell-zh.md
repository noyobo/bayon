# 启动岛屿壳来自布局戳

冷启动时原生窗口保持隐藏，直到 `#boot-shell` 进 DOM，再经 `bring_main_to_front` reveal（与 CLI 置前同一激活路径；tip 壳 invoke 在 Tauri internals 未就绪时会重试）。壳用布局戳（或 standard 默认）以及 follow system 的画布/岛屿 hex——无 chrome 文件时用设计 swatch 默认色；island 与 canvas 相同时强制对比色，保证岛板可见。若 `__ANGKOR_BOOT__` 带 tip，壳还会在透明 `#root` **之上**画出 HEAD 行和工具栏文案。Inspector / Diff / Terminal 岛仍为空。React 首帧 `logFirstPaint` 拆掉壳。**直出**岛屿骨架（有 tip 则加 tip 文案），不用品牌启动动画。原生 `background_color` 仍是单色画布——岛屿只在 HTML 里画。

## 不是本 ADR

- Tip 身份 / `__ANGKOR_BOOT__` 路径策略（ADR-0020）
- 原生 AppKit 叠层或 CDP 设主题（不要在 NSWindow 上画岛板）
- 编造 WIP / `FileStatus` / 历史行，或画不在 stamp 上的假芯片
