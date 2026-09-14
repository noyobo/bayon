# Large diffs wait for Show Diff

A text Diff whose hunk contents reach ~4.4MB, or that has a line longer than 5,000 characters, is a blank slate until the user clicks **Show Diff**. After that, each painted line is capped at 5,000 characters, and the virtual list only mounts the characters in the visible viewport. WKWebView (Tauri) cannot scroll a `max-content` layer of minified lines; Chromium can.

GitHub Desktop uses the same two gates (`MaxReasonableDiffSize`, `MaxCharactersPerLine`) and the same opt-in. Minified vendor files (the demo `yarn-4.12.0.js` deletion) trip the line-length gate, not the byte gate.

Blame uses the same two gates and the same session Set (**Show Blame**). File history renders through DiffViewer, so it already waits. The File view may still follow the list cursor onto that file ([ADR 0008](./0008-file-view-follows-the-list-cursor.md)); the gate is what keeps the first paint cheap. Show Diff / Show Blame is a session Set of paths (`revealLargeDiff`) so leaving the file and coming back does not re-prompt. DiffViewer unmounts on file switch; local `useState` does not survive.

## Considered options

- **Always render** — virtualizing rows is not enough when one line is 300k characters of `whitespace-pre`.
- **highlight.js Worker** — helps tokenize a settled file. Does not stop the wide text node.
- **Force wrap on large files** — variable row heights in the virtualizer. Windowing to the viewport is the smaller change and is what Tauri needs.
- **5000-character cap only** — enough for Chrome. WKWebView still janks on those nodes plus a non-passive `wheel` listener.
