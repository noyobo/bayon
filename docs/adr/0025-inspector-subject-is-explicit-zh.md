# Inspector 主体是显式状态，不再从 null oid 推断

**部分被 [0026](./0026-changes-history-is-the-only-layout-zh.md) 取代。** Graph 不再画 WIP 行。`showsWorkingCopy` 只看表面：Changes 是 working copy，History 不是。

`useGraph.inspectorOid: string | null` 改为 `inspectorSubject: InspectorSubject`：

```ts
type InspectorSubject =
  | { kind: 'none' }
  | { kind: 'workingCopy' }
  | { kind: 'commit'; oid: string }
  | { kind: 'stash'; oid: string };
```

`null` 过去同时表示两件事——「没有选中任何 commit」和「主体是 working copy」。在 [0012](./0012-standard-and-preview-layouts.md) 的年代这是同一个事实：Graph 上的空选择*就是* WIP 行。[0024](./0024-preview-layout-mode.md) 把 WIP 搬到 Preview 的 Changes 表面后，两者不再等价，于是每个读 `inspectorOid` 的地方都要自己重推一遍布局规则。有两处没推对（#135）：冷启动路径在干净仓库上无视布局直接选 HEAD，于是 Commit details 画到了 Working copy 的位置；`selectHome` 判断 `status.files.length` 而不是 `showsWip`，漏掉了启动期的 provisional 脏标记。

`features/ui/inspectorSubject.ts` 里一个谓词吃下全部布局差异——只有一处可读、一处可测：

```ts
export function showsWorkingCopy(where: SubjectPlace): boolean {
  // Changes *is* the working copy surface, clean or not.
  if (where.layout === 'preview') return where.surface === 'changes';
  // Standard shows the working copy as a Graph row, which only exists when dirty.
  return where.dirty;
}
```

layout × surface × dirty 共八种组合，`tests/unit/inspectorSubject.test.ts` 全部穷举。`graphHasWipRow` 有意保留为另一个谓词：它回答 Graph 列表是否画出 WIP 行（绘制与键盘光标），不回答空选择意味着什么。

`seedGraphTip` 去掉 `selectOid` 参数，改走同一个函数，于是 [0019](./0019-subject-follow-owns-graph-selection.md) 里 `Not this ADR` 那条豁免作废。冷启动路径不再是第二套规则。

布局按名字组合面板，不再把三个位置都交给同一个多态组件去路由。`Inspector` 退成 `switch (subject.kind)` 的 router，分发到 `WorkingCopyPane` / `CommitPane`；`WorkspaceLayout` 在 Preview Changes 里直接挂 `WorkingCopyPane`，因此任何 subject 都不可能把 commit 放进那一列。`selectedOid` 保持单一含义：Graph 里哪一行高亮。

## 曾考虑

- **保留 `inspectorOid`，在每个读取点加布局守卫** — 现状就是这么做的；那两处遗漏正是这条规则的第三、第四份拷贝。
- **每个面板一个 store** — 让各面板各自持有 zustand store，只是把同一个语义过载的事实摊到更多 store 里，而不是把它命名一次，并且会破坏 0019 的单一选择写路径。
- **用 selector 推导 subject，不落成状态** — trail 必须*延迟*写入（0008 的 80ms idle），所以 subject 是状态，不是 `selectedOid` 的投影。
- **去掉 `{ kind: 'none' }`，把 Preview History 的空选择当作 working copy** — 那就是把 bug 写成设计。
