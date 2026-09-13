# Editor icons are a baked Simple Icons subset

The title-bar Open in editor control, Settings → Integrations, and the command palette show an IDE mark for the current external editor.

The glyphs are a **pinned subset** of [Simple Icons](https://github.com/simple-icons/simple-icons) (project CC0 1.0). Paths and official hex live in `apps/desktop/src/shared/editorIcon.ts`. The npm package is not a runtime dependency. Each entry records `slug` and `source`.

Simple Icons does **not** waive trademarks. Microsoft required Simple Icons to drop Microsoft product icons ([#11236](https://github.com/simple-icons/simple-icons/issues/11236)), so `vscode` / `vscode-insiders` share an **in-repo three-tone ribbon** (`#0065A9` / `#007ACC` / `#1F9CF0`) — not a Simple Icons slug. Fleet and Nova have no mark and render the lucide `Pencil`. `none` is `CircleSlash` — a pencil reads as “an editor is set”.

Brand hex is a chrome exception, same class as `FileTypeIcon`. In dark theme, near-black fills (Cursor, JetBrains, Windsurf) sit on a `bg-foreground` plate. Colorful marks (VS Code, Zed, Xcode) do not — a plate turns the VS Code ribbon into a play button. The plate uses tokens; only the path fill is hex.

## Considered options

- **Official brand SVGs from each vendor** — no redistributable license that covers a Git client.
- **Runtime `simple-icons` package** — 3000+ unused icons.
- **currentColor for every mark** — Cursor and JetBrains become an unreadable grey blob.
- **Official Microsoft VS Code SVG** — brand page forbids backgrounds and redistribution as our chrome; Simple Icons already dropped it.
- **Hand-drawn stand-ins for every editor** — the rest still use Simple Icons. VS Code / Insiders are the one exception because SI has no mark.
