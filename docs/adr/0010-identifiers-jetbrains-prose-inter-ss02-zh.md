# 标识符用 JetBrains Mono；句子用 Inter + ss02

[English](./0010-identifiers-jetbrains-prose-inter-ss02.md)

Repo 文本按**形态**分字脸，不按页面：

| 字脸 | 用于 |
| --- | --- |
| **JetBrains Mono**（`font-mono`） | 路径、OID / short hash、ref 名（branch / tag / remote）、diff / blame / conflict **代码行**、URL、email、SSH key、机器 token |
| **Inter + ss02**（`font-sans`，全局） | Commit 摘要 / 正文、作者**显示名**、UI chrome、相对时间（`5 mins`）、± 行数、文件体积 |

两档都必须能消歧 `I` / `l` / `1` / `O` / `0`（Inter 靠 OpenType **ss02**；JetBrains 字形本身）。禁止把这类文字落到裸系统 UI 字体。

## 强制手段

1. **共享原语自带字脸** — `FileListRow`、Graph `RefChips` / `CommitTags`、inspector ref 徽章内置 `font-mono`，调用方无法漏。
2. **单测读源码** — 断言上述原语含 `font-mono`；断言 `RelativeTime` **不再**强制 JetBrains（对齐用 Inter + `tabular-nums`）。
3. 全局仍自托管完整 `InterVariable.woff2`，并设 `font-feature-settings: "ss02" 1`（[#73](https://github.com/noyobo/angkorgit/issues/73)）。

## 相对时间

相对时间是派生 chrome，不是标识符，留在 Inter。列对齐用 `tabular-nums`，不占 mono 脸。这取代先前对 `RelativeTime` 的 JetBrains 锁定（[#58](https://github.com/noyobo/angkorgit/issues/58)）。

## Follow-ups

闭集内仍待扫（不挡本 ADR）：

- 设置 / 工具栏 **email**
- 状态栏 `__GIT_HASH__`
- Blame 顶栏 basename / dirname

## 曾考虑的选项

- **来源轴（凡用户/repo 文本 → mono）** — commit 消息也变等宽，Graph 变吵；句子消歧 Inter+ss02 已够。
- **按屏手写 `font-mono`** — Commit detail 路径仍漏在 Inter；每做一处功能再漏一次。
- **RelativeTime 继续 JetBrains** — 开「tabular meta → mono」例外，± 计数和体积也会跟进。
