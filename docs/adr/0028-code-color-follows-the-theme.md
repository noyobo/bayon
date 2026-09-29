# Code color follows the theme

[中文](./0028-code-color-follows-the-theme-zh.md)

Code views classify with TextMate grammars and paint with theme variables. Switching theme is `applyTheme` changing the document class ([0014](./0014-theme-registry-owns-palette-contract.md)). Diff, Blame, and the conflict resolver do not re-tokenize.

The classifier emits the existing `hljs-*` role classes. Those rules live in `tokens/syntax.css` and read `--syntax-*`. Comments read `--faint-foreground`. Diff line washes, word marks, and the minimap read `--diff-add-bg` / `--diff-del-bg`.

Conflict code rows use that same wash. Current is the old side, incoming is the new side. `highlightedLineHtml` is the one function. Unresolved rows stay danger. Accept and Remove stay info and success: they are controls, not code. Blame keeps its own row list and calls `highlightLine`. It is not a diff. The terminal still bakes hex into xterm and repaints when the theme changes. Code views do not.

When the classifier runs stays [0008](./0008-file-view-follows-the-list-cursor.md). This decision is only what paints the tokens.

## Considered options

- **TextMate grammars** — adopted for classification. The engine is synchronous and lives with the diff pane. Role classes stay `hljs-*`, so a theme file still only has to fill `--syntax-*`. A VS Code extension host remains out of scope.
- **A second editor-theme preference** — rejected. Light and dark of a pair already carry their own syntax roles. System follow swaps the whole theme id.
- **One code-view package, or painting Blame through DiffViewer** — rejected. The shared piece is the paint function and the tokens. The panels stay separate.
