# Subject follow owns Graph selection writes

Graph highlight and Inspector trail share one store write path: `select` / `setSelection`. UI must not `setState({ selectedOid })` and then call `flushInspector` — that bypasses MultiDiff sync and the idle policy.

Each list cursor (Graph, Commit files, Working Copy) keeps its own follower instance. The 80ms idle / now edge-row policy stays in `fileViewFollow` (ADR-0008).

## Not this ADR

- First-file open in Commit details / Working Copy (still panel-owned)
- Tip-frame boot selection (`seedGraphTip`)
- ADR-0012 layout geometry handoff wording
