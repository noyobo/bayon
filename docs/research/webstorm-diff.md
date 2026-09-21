# WebStorm Diff — interaction map (research notes)

[中文](./webstorm-diff-zh.md)

> **Purpose**: Compare [WebStorm Diff Viewer](https://www.jetbrains.com/help/webstorm/differences-viewer.html) interaction patterns to Bayon’s Diff panel, and record what we will borrow in phases. **Not an ADR** — reference only; promote to `docs/adr/` when Phase 1 ships.
>
> **Sources**: JetBrains Help (Diff Viewer for files; editor scrollbar / code lens appearance). Bayon code under `apps/desktop/src/features/diff/` (2026-09-18). No local WebStorm install required for this capture.
>
> **Issue**: [#107](https://github.com/noyobo/bayon/issues/107)

---

## 1. Mental model

| Role | WebStorm | Bayon today |
| --- | --- | --- |
| **Map** | Scrollbar overview stripes (where changes / problems are) | `DiffMinimap` change ticks + viewport thumb |
| **Navigate** | Previous / Next Difference (`Shift+F7` / `F7`) | `P` / `N` + toolbar chevrons (`changeBlocks` + `scrollToFraction`) |
| **Operate** | Line gutter chevrons (Accept / Append / Revert); editable panes | Stage / Unstage hunk or line; read-only text Diff |
| **Peek** | “Show code lens on scrollbar hover” — preview code outside the viewport | None |

WebStorm keeps **precise actions on the line gutter** and **coarse location on the scrollbar**. Overview ticks are not a primary copy/edit surface. That matches why clickable 1–2px minimap markers with hover-copy are a weak fit for long files.

---

## 2. Feature matrix

| Concern | WebStorm | Bayon today | Decision |
| --- | --- | --- | --- |
| Next / previous change | First-class toolbar + `F7` / `Shift+F7`; can advance to next dirty file | `N` / `P`, toolbar buttons; `changeIndex` + hunk highlight in the Diff body | **Phase 1** — keep as primary nav; wire minimap active tick |
| Overview / minimap stripes | Color marks on scrollbar; click navigates; not the main edit/copy UI | Colored ticks on floating minimap; **not** tied to `changeIndex`; not clickable | **Phase 1** — stripes stay **read-only**; active change = pulse + persistent highlight |
| Scrollbar code lens | Optional hover preview of distant code (`Show code lens on scrollbar hover`) | Missing | **Phase 2** |
| Side-by-side vs unified | Built-in toggle; side-by-side can **align** changes with padding | `DiffViewToggle` inline / split; pairing via `pairHunkLines`; no JetBrains-style blank padding align | **Later** (layout pass) — out of Phase 1–2 |
| Synchronize scrolling | Setting for dual panes | Split shares one vertical virtualizer / scroll parent | **Keep** (already aligned enough) |
| Collapse unchanged | “Collapse Unchanged Fragments” | Hunk expand / whole-file expand (`textDiffExpansion`) | **Keep** our expand model; do not auto-fold expanded context |
| Ignore whitespace / highlight granularity | Diff & Merge settings (words / lines / characters / none) | Word diff + Ignore whitespace (`ignore_whitespace` / demo trim) | Review pass — one all-space toggle |
| Apply change across panes | Chevron Accept / Append / Revert (edits files) | Working Copy **stage/unstage** hunk/line (index), not “apply to other buffer” | **Won’t do** as WebStorm chevrons — conflicts with stage model |
| Editable Diff | Right pane (local) editable | Diff is view-only; edit via external editor / other surfaces | **Won’t do** in Phase 1–2 |
| Click overview tick → copy unified hunk | Not the product pattern | Previously considered; long-file ticks are tiny | **Won’t do** |
| Floating overlay scrollbar | Native / platform | Custom macOS-style overlay thumb; hides native scrollbar while mounted (`DiffMinimap`) | **Keep** |
| Blame from Diff | Annotate from gutter context menu | Separate Blame file view ([ADR 0003](../adr/0003-blame-is-a-file-view.md)) | **Keep** separate Blame |

---

## 3. Phased borrow plan

### Phase 1 — Navigation clarity

1. Treat **N/P** (and toolbar prev/next) as the primary way to move between changes.
2. Pass **`activeIndex`** (from `changeIndex`) into `DiffMinimap`.
3. On index change: **short pulse + persistent highlight** on that overview tick (`reduceMotion` → highlight only).
4. Overview ticks remain **read-only** (no click-to-jump, no hover copy popover).
5. File History reuses the same minimap; omit `activeIndex` until it gains N/P.

**Status (2026-09-18):** Items 1–4 implemented in `DiffMinimap` / `DiffPanel` (`activeIndex={changeIndex}`, `animate-minimap-tick`). Item 5 still deferred.

### Phase 2 — Scrollbar code lens

1. Hovering the overlay scrollbar (when not scrubbing) shows a **preview** of code near that fraction of the file.
2. Must respect virtualization, large-diff gates ([ADR 0009](../adr/0009-large-diffs-wait-for-show-diff.md)), and scrubbing locks (no tip while dragging).
3. Separate issue when scheduling implementation.

### Explicit non-goals (this research)

- Clickable minimap markers with unified-block copy.
- WebStorm-style Accept/Append chevrons that rewrite the opposite pane.
- Full “Align Changes in Side-by-Side Diff” padding rewrite.
- Promoting this note to an ADR before Phase 1 lands.

---

## 4. Bayon code anchors

| Piece | Path |
| --- | --- |
| Diff shell / N/P | `apps/desktop/src/features/diff/DiffPanel.tsx` (`changeBlocks`, `jumpChange`, `changeIndex`) |
| Minimap / overlay scrollbar | `apps/desktop/src/features/diff/DiffMinimap.tsx` |
| Virtual rows / expand | `VirtualDiff.tsx`, `textDiffExpansion.ts` |
| View mode | `DiffViewToggle.tsx`, `features/ui/store.ts` (`diffView`) |
| File History host | `apps/desktop/src/features/history/FileHistoryPanel.tsx` |

---

## 5. References

- [Diff Viewer for files](https://www.jetbrains.com/help/webstorm/differences-viewer.html) — prev/next difference, side-by-side settings, code lens checkbox on scrollbar context menu.
- [Editor basics](https://www.jetbrains.com/help/webstorm/using-code-editor.html) — scrollbar stripes + lens mode for large files.
- [Appearance](https://www.jetbrains.com/help/webstorm/settings-editor-appearance.html) — “Show code lens on scrollbar hover”.
