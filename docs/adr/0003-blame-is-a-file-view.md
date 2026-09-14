# Blame is a file view, not a takeover

Blame used to occupy the center like File history: it covered the Graph, collapsed the Inspector, and owned its own `{file, rev}`. That made walking files with ↑↓ impossible. Blame is now the same family as Diff — a line-authorship view of the selected file at the Inspector's current subject. In Preview it docks on the right; in Standard it covers the Graph; the Inspector stays. File and rev follow the Inspector (the path persists when the subject changes; a missing or unblamable file keeps the mode and shows why). Hunk actions change the Graph selection instead of peeking a private rev. Opening Blame does not steal focus from the file list. File history uses the same layout: dock in Preview, cover the Graph in Standard, Inspector stays.

## Escape peels file views

The global Esc handler does **not** switch on Standard vs Preview. It peels one overlay, then returns. Layout only decides **where** the remaining file view sits.

`closeBlame` / `closeFileHistory` set `fileView.kind` to `diff` and keep the same path (and the list highlight). `closeCenterDiff` clears both `fileView` and `selectedFile`, so a highlighted row never sits next to “Select a file to preview”. The Blame / History **X** is the same first peel as Esc.

```mermaid
flowchart TD
  esc[Esc]
  esc --> overlay{Palette / dialog already handled Escape?}
  overlay -->|yes| stop[Stop]
  overlay -->|no| field{Focus in filter / find / other field?}
  field -->|yes| clearField[That field clears or closes]
  field -->|no| conflict{Conflict resolver open?}
  conflict -->|yes| stop
  conflict -->|no| previewSb{Preview sidebar overlay open?}
  previewSb -->|yes| closeSb[Close the overlay Sidebar]
  previewSb -->|no| editor{Center editor?}
  editor -->|yes| closeEd[Close editor]
  editor -->|no| range{Range diff?}
  range -->|yes| closeRange[Close range diff]
  range -->|no| kind{fileView.kind}
  kind -->|history or blame| toDiff["kind = diff, same path, highlight stays"]
  kind -->|diff| dismiss["fileView = null, selectedFile = null"]
  kind -->|none| nop[No-op]
```

Where you land after the peel:

```mermaid
flowchart LR
  subgraph standard [Standard]
    S1[Blame / History covers the Graph] -->|Esc or X| S2[Diff covers the Graph]
    S2 -->|Esc or Close| S3[Graph visible, no file highlight]
  end
  subgraph preview [Preview]
    P1[Blame / History in the right dock] -->|Esc or X| P2[Diff in the right dock]
    P2 -->|Esc or Close| P3[Empty dock, no file highlight]
  end
```

In Preview, ⌘L only slides the Sidebar over the Graph; Esc closes that overlay first. A second Esc then peels Blame / History / Diff as above.

## Considered options

- **Takeover Surface** — same slot as File history. Cheap, but the Inspector disappears so Blame cannot stay on while walking files.
- **Preview-only dock** — Standard would keep the old takeover. Same word, two spatial meanings.
- **Sticky Blame target** — dock content drifts from the Inspector; "Blame before this commit" would reintroduce a private rev.
