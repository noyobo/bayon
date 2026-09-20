# Bayon

Git, without the rest.

![Bayon](./assets/snapshot.png)

Built with respect for [AngKorGit](https://github.com/cheat2001/angkorgit).

This project was written end-to-end with Cursor AI. I did not review the code myself. What I owned by hand: engineering architecture, UI design, performance work, and the usage habits the app is shaped around. The name Bayon — and the line *Git, without the rest.* — were suggested by Cursor AI.

## Requirements

**git 2.36 or newer, on PATH.** Repository hooks run through `git hook run` (added in 2.36). Bayon does not spawn `.git/hooks/*` itself — that would miss `core.hooksPath` (husky / lefthook), the executable bit, and Windows shebang handling that only Git for Windows gets right. On anything older, Bayon refuses the operation rather than committing as if the hook had passed.
