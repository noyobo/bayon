# Identifiers use JetBrains Mono; prose uses Inter + ss02

[中文](./0010-identifiers-jetbrains-prose-inter-ss02-zh.md)

Repo text is classified by **shape**, not by screen:

| Face | Use for |
| --- | --- |
| **JetBrains Mono** (`font-mono`) | Paths, OIDs / short hashes, ref names (branch / tag / remote), diff / blame / conflict **code lines**, URLs, emails, SSH keys, machine tokens |
| **Inter + ss02** (`font-sans`, global) | Commit summary / body, author **display name**, UI chrome, relative time (`5 mins`), ± line counts, file sizes |

Disambiguation of `I` / `l` / `1` / `O` / `0` is mandatory for both faces (Inter via OpenType **ss02**; JetBrains by design). Never render that text in a bare system UI font.

## Enforcement

1. **Shared primitives own the face** — bake `font-mono` into `FileListRow`, graph `RefChips` / `CommitTags`, and inspector ref badges so callers cannot forget.
2. **Unit tests read source** — assert those primitives contain `font-mono`; assert `RelativeTime` does **not** force JetBrains (use Inter + `tabular-nums` for alignment).
3. Global Inter still self-hosts full `InterVariable.woff2` with `font-feature-settings: "ss02" 1` ([#73](https://github.com/noyobo/angkorgit/issues/73)).

## Relative time

Relative time is derived chrome, not an identifier. It stays on Inter. Tabular alignment uses `tabular-nums`, not a mono face. This supersedes the earlier JetBrains lock on `RelativeTime` ([#58](https://github.com/noyobo/angkorgit/issues/58)).

## Follow-ups

Still to sweep under the same closed set (not blocking this ADR):

- Profile / settings **email** rows
- Status bar `__GIT_HASH__`
- Blame path bar basename / dirname

## Considered options

- **Source axis (“all user/repo text → mono”)** — forces commit messages into monospace; Graph gets noisy; Inter+ss02 already disambiguates prose.
- **Ad-hoc `font-mono` per screen** — Commit detail paths were still Inter; gaps return every feature.
- **Keep RelativeTime on JetBrains** — opens a “tabular meta → mono” exception that ± counts and sizes would inherit.
