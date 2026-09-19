# Graph tip paint peels Find, Hover, and ops off the boot path

`CommitGraph` 仍是 Tip Frame 入口。Find 与 commit hover 不在关键解析路径上：idle 预拉（或首次使用）再加载。Confirm、push/pull、reorder ghost 仅在交互时加载。

## 不在本 ADR

- 为 tip 行另做一套 Graph 表面
- 合并 workspace tabs（`boot-tabs.json` vs zustand）— 仍见 ADR-0020 延后项
- Subject follow / Graph `select`（ADR-0019）
