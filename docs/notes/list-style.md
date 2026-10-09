# List style

[中文](./list-style-zh.md)

Status: design settled 2026-09-27. Who owns arrows stays [ADR 0015](../adr/0015-semantic-workspace-focus.md). How the keyboard frame is painted stays [Focus and selection](./focus-interaction.md). This note is the plate those lists share.

## One plate

Changes, commit files, and the commit graph use the same list plate.

The scrollport owns the inset:

- Horizontal `px-2`.
- Vertical `pt-2 pb-2`, and the matching scroll padding, from `ScrollView`.
- `topFlush` drops `ScrollView`'s own top pad when a header already fills that edge. Group by change does this for a sticky header inside the list. The graph column header sits outside the scrollport: the scroller stays `topFlush` so `scroll-pt-9` is not replaced, and the list adds `pt-2` itself so the first row is not flush with the header.

The keyboard frame is an inset stroke in that padding, on the same `--list-radius` as the row wash. Rows paint in the content box and cannot cover it. The line theme sets that radius to 0, so the frame stays square there.

## Rows are not full-bleed

A row wash stops inside the scrollport padding. The wash uses `rounded-list` (`--list-radius`). The line theme sets that radius to 0, so those rows stay square there. Do not hardcode a radius.

File rows (`fileRowClass`): height `--list-height` (28px), horizontal pad `--list-pad-x`, gap `--list-gap`.

Graph rows: height 32px (`h-8`) so the lane gutter fits. Content pad stays `px-1.5` (`GRAPH_ROW_INSET_CLASS`). The column header uses that same pad inside the same `px-2`, so labels line up with the row text.

Selection and hover are `bg-list-selected` and `bg-list-hover` on the row. They are not a second frame.

## Not this

- A wash that runs to the island edge.
- A square row where `--list-radius` is not 0.
- A frame on each row.

## Welcome repository list

Welcome keeps a compact brand and action area above a recent-repository panel that fills the remaining window width and height. Only the rows scroll; search stays visible and moves below the title on narrow windows. The list connects `useListFocus.listRef` so arrow navigation scrolls the active row into view and Tab enters the rows. Recent history retains up to 1,000 unique repository paths, ordered by the latest open.
