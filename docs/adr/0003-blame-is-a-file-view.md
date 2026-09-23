# Blame is a file view, not a takeover

Blame used to occupy the center like File history: it covered the Graph, collapsed the Inspector, and owned its own `{file, rev}`. That made walking files with ↑↓ impossible. Blame is now the same family as Diff — a line-authorship view of the selected file at the Inspector's current subject. It docks on the right; the Inspector stays. File and rev follow the Inspector (the path persists when the subject changes; a missing or unblamable file keeps the mode and shows why). Hunk actions change the Graph selection instead of peeking a private rev. Opening Blame does not steal focus from the file list. File history uses the same dock.

## Escape peels file views

The global Esc handler peels one overlay, then returns. File views always sit in the right dock.

`closeBlame` / `closeFileHistory` set `fileView.kind` to `diff` and keep the same path (and the list highlight). That is Back, not Close: Blame and File history are a layer on the current file's diff. Diff has no close button. Esc peels Blame / File history back to that diff and does nothing once Diff is showing. A side-lane commit's dock is MultiDiff, the same kind of floor: no close button, and Esc does not dismiss it. It stays until the selection leaves that commit. The dock is empty only when the working copy has no files, or the current commit changed none.

```mermaid
flowchart TD
  esc[Esc]
  esc --> overlay{Palette / dialog already handled Escape?}
  overlay -->|yes| stop[Stop]
  overlay -->|no| field{Focus in filter / find / other field?}
  field -->|yes| clearField[That field clears or closes]
  field -->|no| conflict{Conflict resolver open?}
  conflict -->|yes| stop
  conflict -->|no| editor{Center editor?}
  editor -->|yes| closeEd[Close editor]
  editor -->|no| range{Range diff?}
  range -->|yes| closeRange[Close range diff]
  range -->|no| multi{Side-lane MultiDiff?}
  multi -->|yes| nop[No-op]
  multi -->|no| kind{fileView.kind}
  kind -->|history or blame| toDiff["kind = diff, same path, highlight stays"]
  kind -->|diff or none| nop[No-op]
```

Where you land after the peel:

```mermaid
flowchart LR
  P1[Blame / History in the right dock] -->|Esc or Back| P2[Diff in the right dock]
```

⌘B / ⌘K palettes browse refs. Esc peels Blame / History back to Diff, then stops.

## Considered options

- **Takeover Surface** — same slot as File history. Cheap, but the Inspector disappears so Blame cannot stay on while walking files.
- **Cover the Graph** — the old Standard takeover. Same word, two spatial meanings.
- **Sticky Blame target** — dock content drifts from the Inspector; "Blame before this commit" would reintroduce a private rev.
