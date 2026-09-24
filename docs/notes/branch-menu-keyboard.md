# Branch chip keyboard

[中文](./branch-menu-keyboard-zh.md)

Status: landed 2026-09-24. Filterable lists are a cmdk `Command` inside a Radix Popover. No custom arrow index. Not committed in this note.

The branch chip, the repository chip, and Find author use that combobox. Search commits stays a match stepper. The mode switch stays a menu.

The notes below are the investigation that led here.

Click the toolbar branch chip (`title-bar-branch-chip`, “Switch branch”). Focus sits in “Filter branches…”. ↓ does not move the highlight. Tab does not move focus either. After the pointer rests on a row, Enter checks that branch out.

The same trap is on the repository chip.

## What each key actually does

The chip is a Radix dropdown menu. The filter calls `autoFocus`, so DOM focus is the text field, not the menu node and not a row.

`@radix-ui/react-menu` 2.1.24, `MenuContentImpl` key handler:

- Any Tab whose target is inside the menu calls `preventDefault`. Tab never follows DOM order. That is why Tab in the field does nothing.
- ArrowDown / ArrowUp / Home / End / PageUp / PageDown run only when `event.target` is the menu content node itself. The field is the target, so ↓ returns immediately. The highlight never moves.

`MenuItem` activates on Enter only when `event.target` is that row. Pointer move calls `item.focus()`, which sets `data-highlighted`. The next Enter hits the row, so checkout runs. The pointer is what creates a focused row. The keys never do.

The field’s parent lets ArrowDown, ArrowUp, Enter, and Tab bubble on purpose (`SwitchBranchDropdown` in `apps/desktop/src/components/SwitchBranchPanel.tsx`). Other keys `stopPropagation` so menu typeahead does not eat the filter. Bubbling is not enough: Radix ignores arrows unless the menu node itself is the target, and it cancels Tab for every target inside the menu.

Escape still works. `SearchInput` clears the field, then calls `onClose`, and stops the event before the menu sees it.

## Contract this breaks

[ADR 0015](../adr/0015-semantic-workspace-focus.md):

- Tab and Shift+Tab follow DOM order.
- Arrow keys belong to the composite that owns that axis.
- Each surface has one focus owner. DOM focus is the source of truth.
- Radix owns menus. cmdk owns palettes.

This popup has no owner while the field is focused. The menu owns arrows and cancels Tab, but it only acts when focus is already on the menu node or a row. The field owns the keys and does not move the list. A pointer hover creates a second, real DOM focus on a row, which is why Enter suddenly works.

A menu is the wrong widget once a filter is the first stop. WAI-ARIA menu: arrows move items, Tab leaves the menu. Editable combobox: focus stays in the field, arrows move the active option, Enter selects, Tab leaves the control. This popup follows neither. It is a menu shell with an autofocused field, so both ↓ and Tab die.

## What already works

| Surface | Owner | ↓ from the field |
| --- | --- | --- |
| ⌘B Switch branch (`SwitchBranchPanel` → `PaletteShell` + `Command.Item`) | cmdk | Moves the palette selection. Focus stays in the field. |
| Welcome recents (`useListFocus`) | The list hook | Moves `activeIndex`. Tab focuses the first row. Shift+Tab returns to the field. |
| Toolbar branch chip, repository chip | Radix menu + autofocused `SearchInput` | No move. Tab cancelled. Enter works only after a row is focused. |

`useListFocus` is the right shape for a field plus a list that is not a menu. Copying it onto `DropdownMenuItem` would add a highlight that is not DOM focus, while Radix still highlights the hovered row. Two cursors. That fights ADR 0015.

## Shipped

Popover positions and dismisses. cmdk owns the field and the rows (`shouldFilter={false}`).

- [`BranchChip`](../../apps/desktop/src/components/BranchChip.tsx) + [`SwitchBranchDropdown`](../../apps/desktop/src/components/SwitchBranchPanel.tsx)
- [`RepositoryChip`](../../apps/desktop/src/components/RepositoryChip.tsx) + [`SwitchRepositoryMenu`](../../apps/desktop/src/components/SwitchRepositoryMenu.tsx) (lazy, so cmdk stays off the toolbar’s first paint)
- Find author in [`GraphFindBar`](../../apps/desktop/src/features/graph/GraphFindBar.tsx). The field stays in the header. Enter after a pick still steps matches. Search commits is unchanged.

## Later check

`bun run dev`. Open the branch chip. Do not touch the pointer.

1. ↓ moves the highlight off the current branch onto the next row.
2. Enter checks that row out.
3. Open again. Tab moves focus out of the field. The caret does not sit there forever.
4. Type a filter, then ↓. The highlight moves inside the filtered rows.
5. Repository chip: same three keys.
6. Find author: ↓ moves through authors, Enter picks one. Enter again steps to that author’s next commit.
7. Search commits: ↑↓ and Enter still step matches. No author list.

The centered ⌘B list is the regression beside it: ↓ and Enter there already select a branch.
