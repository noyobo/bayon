# Code color follows the theme

[中文](./0028-code-color-follows-the-theme-zh.md)

Code views paint with theme variables. Switching theme is `applyTheme` changing the document class ([0014](./0014-theme-registry-owns-palette-contract.md)). Diff, Blame, and the conflict resolver do not re-tokenize. Which library classifies is [syntax highlight](../research/syntax-highlight.md): the desktop uses syntect and emits the same `hljs-*` classes; the browser demo still uses highlight.js.

highlight.js emits `hljs-*`. Those rules live in `tokens/syntax.css` and read `--syntax-*`. Comments read `--syntax-comment`. A diff classifies the whole line, and each hunk starts a new highlighter so an unclosed comment above the fold does not paint the next hunk. A word mark or a horizontal window only covers part of that paint. Diff line washes, word marks, and the minimap read `--diff-add-bg` / `--diff-del-bg`.

Conflict code rows use that same wash. Current is the old side, incoming is the new side. `highlightedLineHtml` is the one function. Unresolved rows stay danger. Accept and Remove stay info and success: they are controls, not code. Blame keeps its own row list and calls `highlightLine`. It is not a diff. The terminal still bakes hex into xterm and repaints when the theme changes. Code views do not.

When highlight.js runs stays [0008](./0008-file-view-follows-the-list-cursor.md). This decision is only what paints the tokens.

## Considered options

- **TextMate, Shiki, or a VS Code extension host** — rejected. Fine scopes and a theme store need grammars and a host. This is a git client. A theme file can later fold a few `colors` and coarse `tokenColors` into the existing slots. That import does not require a new highlighter, and it is not a plugin runtime.
- **A second editor-theme preference** — rejected. Light and dark of a pair already carry their own syntax roles. System follow swaps the whole theme id.
- **One code-view package, or painting Blame through DiffViewer** — rejected. The shared piece is the paint function and the tokens. The panels stay separate.
