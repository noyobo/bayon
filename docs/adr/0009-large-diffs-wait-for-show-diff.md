# Large diffs paint windowed, with no prompt

A text Diff or Blame paints as soon as the file is selected. There is no Show Diff / Show Blame blank slate.

Each painted line is still capped at 5,000 characters and windowed to the visible viewport. The virtual list only mounts rows on screen. That is the path the WebKit timings (2026-09-19) measured as cheap: flatten of a ~4.4MB diff under 1ms, 40 windowed rows about 7ms to lay out, horizontal scroll at or under 1ms. Mounting every row without the virtualizer was the slow case (~70ms) and stays forbidden.

The earlier prompt existed because a raw minified line (hundreds of thousands of characters on a multi-million-pixel layer) janked WKWebView. Windowing removed that cost, so the prompt only added a click.

## Kept

- `windowedLineContent` on Diff and Blame
- `@tanstack/react-virtual` for the row list
- Wrap stays disabled past 3,000 lines (`wrapUnavailable`) — variable row heights are a different problem

## Not brought back

- A session Set of "revealed" paths
- A blank slate that waits for a button before the virtual list mounts
