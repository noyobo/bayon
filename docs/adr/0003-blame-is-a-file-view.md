# Blame is a file view, not a takeover

Blame used to occupy the center like File history: it covered the Graph, collapsed the Inspector, and owned its own `{file, rev}`. That made walking files with ↑↓ impossible. Blame is now the same family as Diff — a line-authorship view of the selected file at the Inspector's current subject. In Preview it docks on the right; in Standard it covers the Graph; the Inspector stays. File and rev follow the Inspector (the path persists when the subject changes; a missing or unblamable file keeps the mode and shows why). Hunk actions change the Graph selection instead of peeking a private rev. Esc reveals Diff of the same path. Opening Blame does not steal focus from the file list. File history uses the same layout: dock in Preview, cover the Graph in Standard, Inspector stays.

## Considered options

- **Takeover Surface** — same slot as File history. Cheap, but the Inspector disappears so Blame cannot stay on while walking files.
- **Preview-only dock** — Standard would keep the old takeover. Same word, two spatial meanings.
- **Sticky Blame target** — dock content drifts from the Inspector; "Blame before this commit" would reintroduce a private rev.
