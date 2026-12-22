# Bayon

Git, without the rest.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./website/pages/public/workspace-dark.jpg" />
  <img alt="Bayon" src="./website/pages/public/workspace-light.jpg" />
</picture>

Built with respect for [AngKorGit](https://github.com/cheat2001/angkorgit).

This project was written end-to-end with Cursor AI. I did not review the code myself. What I owned by hand: engineering architecture, UI design, performance work, and the usage habits the app is shaped around. The name Bayon — and the line *Git, without the rest.* — were suggested by Cursor AI.

## Requirements

**git 2.36 or newer, on PATH.** Repository hooks run through `git hook run` (added in 2.36). Bayon does not spawn `.git/hooks/*` itself — that would miss `core.hooksPath` (husky / lefthook), the executable bit, and Windows shebang handling that only Git for Windows gets right. On anything older, Bayon refuses the operation rather than committing as if the hook had passed.

## Platform

A personal project: **only macOS is verified.** CI builds and tests macOS on every push. The Ubuntu and Windows runners are opt-in — start them from the Actions tab (**CI** → **Run workflow**) when you want them — so a platform quirk on either cannot block routine work. `docs/KNOWN-FAILURES.md` lists the tests parked for those runners.

## Diagnostic logs

Bayon writes a daily audit log (commands, errors, timings) under the app config `logs/` folder so a failure can be diagnosed from the file without reproducing it. Passwords, tokens, API keys, and file contents are redacted; a repository is recorded as its folder name, not the full home path.

Logging is on by default. Turn it off in **Settings → General → Audit log**. **Help → Open Today's Log** / **Show Logs Folder** still opens whatever is already on disk.

## License

Bayon uses [MITNC-1.0](LICENSE) for new work by noyobo from this license change onward. AngKorGit code and previously published MIT versions of Bayon remain available under their [original MIT notices](LICENSE-UPSTREAM). Third-party materials retain their respective licenses.
