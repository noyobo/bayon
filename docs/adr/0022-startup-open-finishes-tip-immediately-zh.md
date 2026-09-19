# Startup open finishes the tip without waiting on discovery

Tip Frame hydrate 之后，`resolveStartupOpen` 立刻对 provisional tip 路径开始 `open`。Recents 与 CLI 发现并行。CLI 打开另一路径则切换；同路径复用进行中的 open。无 stamp → `startupRepositoryPath`。

## 不在本 ADR

- Stamp 身份（ADR-0020）
- 磁盘上合并 `boot-tabs.json` 与 zustand 持久化
