# File type icons are Material Icon Theme

Paths on Diff, Blame, File history, and file lists show a File type icon. The set is Material Icon Theme (`material-icon-theme`, MIT). vscode-icons is out: its glyphs are CC BY-SA. Icons keep their baked colors — the only chrome allowed vendor fills. Lookup is the current path's filename against the default manifest with no icon pack (`fileNames`, then extension, then the generic file). The component lives in desktop, not the design-system. Folders stay lucide `Folder`.

## Considered options

- **vscode-icons** — familiar, but the icons are CC BY-SA.
- **lucide by extension** — matches tokens, too few faces.
- **Recolor Material to tokens** — pays for the theme and throws away its faces.
- **Icon packs on** — Angular is the upstream default; a Git client must not dress every repo as one framework.
