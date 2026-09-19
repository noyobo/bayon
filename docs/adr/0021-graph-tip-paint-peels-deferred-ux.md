# Graph tip paint peels Find, Hover, and ops off the boot path

`CommitGraph` stays the Tip Frame entry. Find and commit hover cards are not on the critical parse path: they warm via idle prefetch (or first use). Confirm dialogs, push/pull ops, and the reorder ghost load only on interaction.

## Not this ADR

- A second Graph surface for the tip row
- Merging workspace tabs (`boot-tabs.json` vs zustand) — still ADR-0020 deferred
- Subject follow / Graph `select` (ADR-0019)
