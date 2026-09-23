# The Inspector subject is explicit, not inferred from a null oid

**Superseded in part by [0026](./0026-changes-history-is-the-only-layout.md).** The Graph no longer paints a WIP row. `showsWorkingCopy` keys off the surface only: Changes is the working copy, History is not.

`useGraph.inspectorOid: string | null` is now `inspectorSubject: InspectorSubject`:

```ts
type InspectorSubject =
  | { kind: 'none' }
  | { kind: 'workingCopy' }
  | { kind: 'commit'; oid: string }
  | { kind: 'stash'; oid: string };
```

`null` used to mean two things at once — "nothing is selected" and "the subject is the working copy". Those were one fact while [0012](./0012-standard-and-preview-layouts.md) held: an empty Graph selection *was* the WIP row. [0024](./0024-preview-layout-mode.md) moved WIP onto Preview's Changes surface, so they stopped being one fact, and every reader of `inspectorOid` had to re-derive the layout rule locally. Two readers did not (#135): the boot path selected HEAD on a clean repository regardless of layout, so Commit details painted where Working copy belongs, and `selectHome` tested `status.files.length` instead of `showsWip`, missing provisional boot dirt.

One predicate in `features/ui/inspectorSubject.ts` owns every layout difference — one place to read, one place to test:

```ts
export function showsWorkingCopy(where: SubjectPlace): boolean {
  // Changes *is* the working copy surface, clean or not.
  if (where.layout === 'preview') return where.surface === 'changes';
  // Standard shows the working copy as a Graph row, which only exists when dirty.
  return where.dirty;
}
```

layout x surface x dirty is eight cases; `tests/unit/inspectorSubject.test.ts` enumerates them. `graphHasWipRow` stays a separate predicate on purpose: it answers whether the Graph list paints a WIP row (painting and the keyboard cursor), not what an empty selection means.

`seedGraphTip` loses its `selectOid` parameter and derives the subject through the same function, which retires the `Not this ADR` exemption in [0019](./0019-subject-follow-owns-graph-selection.md). The boot path is no longer a second rule.

The layout composes panes by name instead of routing all three slots through one polymorphic component. `Inspector` is a `switch (subject.kind)` router over `WorkingCopyPane` / `CommitPane`; `WorkspaceLayout` mounts `WorkingCopyPane` directly in Preview Changes, so no subject can put a commit in that column. `selectedOid` keeps its single meaning: which Graph row is highlighted.

## Considered options

- **Keep `inspectorOid` and add a layout guard at each reader** — what the code already did; the two misses were the third and fourth copies of the rule.
- **A store per pane** — each pane owning its own zustand store spreads the same overloaded fact across more stores instead of naming it once, and would break 0019's single selection write path.
- **Derive the subject in a selector instead of storing it** — the trail has to *delay* the write (0008's 80ms idle), so the subject is state, not a projection of `selectedOid`.
- **Drop `{ kind: 'none' }` and treat Preview History's empty selection as the working copy** — that is the bug, stated as a design.
