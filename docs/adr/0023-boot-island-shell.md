# Boot island shell from a layout stamp

Cold start keeps the native window hidden until `#boot-shell` is in the DOM, then reveals via `bring_main_to_front` (same activation path as CLI raise; tip-shell invoke retries if Tauri internals are late). The shell uses a layout stamp (or standard defaults) plus follow-system canvas/island hexes — non-CSS swatch defaults in Rust/`index.html` when chrome is missing, and island is forced to contrast with canvas so plates are visible. When `__ANGKOR_BOOT__` carries a tip, the shell also paints that HEAD row and toolbar labels **above** a transparent `#root`. Inspector / Diff / Terminal plates stay empty. React removes the shell on first paint (`logFirstPaint`). **直出** island skeleton (and tip when stamped), not a brand splash. Native window `background_color` stays a single canvas hex — islands are HTML only.

## Not this ADR

- Tip identity / `__ANGKOR_BOOT__` path policy (ADR-0020)
- Native AppKit overlay or CDP theming (do not draw island plates on the NSWindow)
- Invented WIP / `FileStatus` / history rows, or hand-drawn fake chips that are not on the stamp
