# Subject follow owns Graph selection writes

Graph highlight and Inspector trail share one store write path: `select` / `setSelection`. UI must not `setState({ selectedOid })` and then call `flushInspector` — that bypasses MultiDiff sync and the idle policy.

Each list cursor (Graph, Commit files, Working Copy) keeps its own follower instance. The 80ms idle / now edge-row policy stays in `fileViewFollow` (ADR-0008).

Tip-frame boot selection (`seedGraphTip`) was exempt here at first. [0025](./0025-inspector-subject-is-explicit.md) folded it in: a second write path meant a second copy of the rule, and the copy was wrong.

## Not this ADR

- First-file open in Commit details / Working Copy (still panel-owned)
- ADR-0012 layout geometry handoff wording
