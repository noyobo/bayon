# Preview is the only workspace layout

**Supersedes** [0001](./0001-preview-layout-is-a-preference.md).

The workspace is Graph | Inspector | File dock. Diff, Blame, and File history stay in the right dock. The Graph is the current branch as a single lane. Refs live in PaletteShell panels (Switch branch, Manage tags / stashes / worktrees). The toolbar branch chip also opens a dropdown of Switch branch. Not a fourth column or overlay.

There is no Standard layout and no layout preference.

## Considered options

- **Keep Standard as a preference** — two spatial meanings for Diff (cover the Graph vs dock). Esc, commit auto-open, and Sidebar already had to branch on it.
- **Sidebar as a fourth column** — Preview has no room for a persistent refs column next to a single-lane graph. Palette panels are enough.
