# Syntax highlight — selection notes

[中文](./syntax-highlight-zh.md)

> **Purpose**: Record which library classifies code in Diff, Blame, and the conflict resolver, what the others actually return, and when to reopen the choice. Selection notes, not an ADR.
>
> **Captured**: 2026-09-29
>
> **Sources**: Desktop classifier in `apps/desktop/src-tauri/src/core/highlight.rs` (syntect 5.3, `parsing` + Oniguruma, grammars from two-face 0.4 `extra_newlines`). Browser demo and tests stay on highlight.js in `apps/desktop/src/shared/highlight.ts`. Paint stays [ADR 0028](../adr/0028-code-color-follows-the-theme.md). Timings below are one release-mode run of `apps/desktop/public/demo/yarn-4.12.0.js` the same day: 2.99 MB, 942 lines, longest line 337,344 characters.

---

## File type associations and WXML (2026-10-19)

Files with no recognized filename or extension also use the first-line shebang. Selection order is custom association (including Plain Text), built-in filename/extension, recognized interpreter, then Plain Text. `shared/shebang.ts` recognizes versioned Python/PyPy, POSIX shell variants using Bash syntax, Node/nodejs, Ruby and PHP, including direct interpreter paths, `env`, and `env -S` / `--split-string`. Common env options and assignments are skipped; unsupported interpreters/options remain plain. Headers are bounded to 1024 characters, must start at the first character of the file, and are never executed. This does not inspect later lines or detect language from arbitrary content.

Diff resolves each revision using its loaded first line or a hunk containing file line one, so a mid-file change can still highlight an extensionless script. When a loaded side is unavailable, an unchanged header can be shared with the opposite side; a changed header cannot. Mixed working-copy hunks use their own side texts. Blame uses its revision's first line; conflict current/incoming/output use their respective first lines. Association changes also invalidate preparation when an unknown automatic language and an explicit Plain Text rule both resolve to null. No extra file read or boot-path import is added.

Shebang manual check: run `bun run dev`, open `syntax-lab` → `scripts/report` (Python) and `scripts/greet` (Node). Their default hunks start at line three, so the header must come from loaded full text. Compare inline/split, wrapping and whole-file expansion; open Blame. In File Types, assign `report → Plain Text` and delete the rule: syntax must disappear and return. On desktop, use an extensionless script with a changed interpreter and a conflicted header to inspect separate old/new and current/incoming/output grammars. These paths are user-run; no verification server or suite is started automatically.

Settings → File Types edits application-wide associations in the existing settings store. Extension shorthand `.wxss` becomes `*.wxss`. Matching is case-insensitive against the basename only; `*` and `?` are supported, paths and regexes are not. Custom rules run before automatic detection, with exact names before wildcard patterns, then more literal characters, then lexical pattern order to break ties. `plaintext` explicitly disables syntax. Reset removes an override and Delete removes a custom rule. An explicit rule equal to its built-in default is retained because it can override a broader custom wildcard.

The searchable picker gets desktop languages from `syntax_languages`, enumerating the loaded syntect set; browser demo choices come from registered highlight.js grammars and supported stand-ins. Neither catalog is imported by the boot path. Native-only languages saved on desktop remain stored if opened in a demo that cannot paint them. Other built-in associations are collapsed until searched or expanded.

WXML is a first-party `core/syntaxes/WXML.sublime-syntax` resource, added to the two-face set once on a background call. It handles tags, directive/event attributes, comments, interpolation within text and quoted attributes, and WXS script bodies. JavaScript provides expression and WXS lexical highlighting; this is not a WXML validator or WXS semantic analyzer. Browser demo uses `shared/wxmlGrammar.ts` and the shared embedded-line policy. `.wxml` and `.tyml` share WXML; `.wxss` and `.tyss` use CSS; standalone `.wxs` and `.sjs` scripts use JavaScript. Both language pickers include these aliases in extension searches. The demo includes `miniapp/pages/format.wxs` and `format.sjs`. The `syntax-lab` fixture also includes `miniapp/pages/home.tyml`. Arbitrary grammar imports remain out of scope.

Diff, Blame, and Conflict subscribe to association changes through `useFileLanguage`. A changed language rebuilds classification input; existing reuse logic discards incompatible runs and coverage. Layout, wrap, whole-file context, and theme selection do not change association precedence or staging capability.

Manual verification (not automatically executed):

1. Run `bun run dev`, open `syntax-lab`, then `miniapp/pages/home.wxml`. Check template attributes, text expressions, and WXS. Compare inline/split and wrap; whole-file expansion must retain the chosen language and line/hunk selection.
2. Settings → File Types: search `js` in a syntax picker, navigate with arrows and Enter, and dismiss with Escape. Add `*.custom → WXML`, inspect `miniapp/pages/home.custom`, switch to Plain Text, then WXML again. Reload to check persistence; delete the rule to restore automatic detection. Duplicate `.WXSS` must point to the existing `*.wxss` row.
3. Change `*.wxml` to Plain Text, return to the open diff and Blame, then Reset. Colors must disappear and return without stale runs. Switch theme and confirm only the palette changes. Check both CSS aliases in the same repository.
4. Run `bun tauri:dev` against a repository containing WXML (including a conflicted WXML file) for native grammar and conflict-side/result verification. The browser fixture validates the demo classifier; it cannot validate syntect.

## Interactive sessions (2026-10-09)

Keep **syntect + Oniguruma + two-face**. [Delta's dependency manifest](https://github.com/dandavison/delta/blob/main/Cargo.toml) uses bat for grammar assets and syntect for parsing; [two-face 0.4.5](https://docs.rs/crate/two-face/0.4.5) also packages grammars curated by bat. This is the same grammar ecosystem, not a second parser. It does not establish identical grammar revisions. Pulling bat's application/pager dependencies into the desktop client would not fix request ordering or repeated classification.

Adopt delta's persistent line parsing and separation of syntax from diff layout. Its [Painter](https://github.com/dandavison/delta/blob/main/src/paint.rs) retains a `HighlightLines` instance, and [hunk handling](https://github.com/dandavison/delta/blob/main/src/handlers/hunk_header.rs) resets it at hunk boundaries. Bayon keeps `ParseState` and `ScopeStack` directly to emit theme-neutral classes and to retain separate old/new streams. Interactive expansion additionally needs cancellation, checkpoints and a bounded cache; delta's sequential pager pipeline does not supply those policies.

The native `highlight/engine.rs` owns sessions on one dedicated background thread: Oniguruma parser state cannot be sent between threads. Only owned input, runs and cancellation identities cross threads. Segments reset at `fresh` or a language change. Content, language, diff kind and long-line tail determine reuse; file names, line numbers, layout and theme do not.

- Exact content hits reuse all runs across view/request tokens.
- Checkpoints every 32 lines and at segment end allow downward expansion to parse only appended context.
- Edits restart at the preceding checkpoint. Prepending starts at the new beginning. A matching suffix is reused only when both old/new parser, scope and tail states equal a cached checkpoint; matching text alone is insufficient.
- LRU eviction uses a 32 MiB **accounting budget**, at most 64 entries, and at most 8192 lines per entry. Private parser allocations are estimated at 4 KiB per checkpoint, so the budget is not an exact process-memory ceiling. Oversized segments still classify without caching.
- Cancellation is registered before queueing; superseded jobs stop between lines and never publish partial segment entries. Finished generation history is bounded to 4096 identities, while active jobs remain protected.

`highlightClient.ts` shares one native chunk subscription among active views, filters token/generation, and falls back to final batch results if event registration fails. `rustHighlight.ts` carries valid prefix coverage across line-object replacement, retains old colors during expansion, writes only uncovered ranges and coalesces progressive painting by animation frame. Diff, Blame and Conflict use the same policy. Horizontal slices remain independent fresh parses, and existing long-line clipping/tail safeguards remain in force.

Native results report `parsedLines` and `reusedLines`; the frontend records those counts in `syntax-highlight` performance logs without source text. Regression tests compare incremental results with cold parsing, including comments, old/new divergence, embedded languages, long-line tails, cancellation and eviction. Diagnostic benchmarks are opt-in (`cargo test --lib benchmark_ -- --ignored --nocapture`); they measure engine work, excluding IPC and rendering, and are not timing assertions.

A local debug diagnostic measured 2000 lines at ~1345 ms cold, ~2.2 ms warm (0 parsed), and ~22.7 ms for appending 20 lines (20 parsed, 2000 reused). The real yarn fixture, sent with the existing clipping policy, measured 942 lines at ~1282 ms cold and ~1.1 ms warm (all reused). Cold includes initial grammar loading; these are neither release nor end-to-end measurements.

## Selection

**Keep syntect for the desktop classifier.** It parses one line, keeps a `ParseState` for the next line, and emits character ranges. Bayon maps those TextMate scopes onto the existing `hljs-*` classes. Deletions and additions each keep their own state. A horizontal slice starts with `fresh` and does not continue the previous line.

**Keep highlight.js for the browser demo and unit tests.** It emits the same class names. `bun run dev` has no Rust side.

**Do not add a second classifier.** The other TextMate engines are younger and return themed HTML. tree-sitter and the crates wrapped around it parse a whole buffer. Fitting either means a new scope table and dropping the line state, the two diff streams, and the slice flag.

## What the desktop path needs

| Requirement | syntect |
| --- | --- |
| One line in, ranges out | `ParseState::parse_line` |
| A block comment or string continues on the next line | The same `ParseState` and `ScopeStack` |
| A diff is not one file | One stream for deletions, one for additions; context lines feed both |
| Theme switch does not re-parse | Ranges carry `hljs-*`; [0028](../adr/0028-code-color-follows-the-theme.md) paints them |
| A minified line must not paint the rest of the file as one string | The parser sees the first 240 characters (`HIGHLIGHT_PARSE_CHARS`). Rust refuses past 480 (`MAX_HIGHLIGHT_CHARS`). The remainder is scanned only while the line stays within the 5,000-character display cap. A longer line sends no tail. A batch that reaches the reasonable diff cap (~4.37 million characters, `MAX_REASONABLE_DIFF_CHARS`) is not invoked. Ordinary quotes end at the newline |
| The first screen paints before the file ends | A chunk every 24 lines |
| Panning a long line colors only the visible window | That slice is its own parse (`fresh`) |

## Same grammar, other engines

syntect implements the TextMate / Sublime model: one line, Oniguruma rules, a stack that survives the newline. It is not a port of the TypeScript tokenizer. VS Code, Monaco, Cursor, and Shiki run that tokenizer as `vscode-textmate`, with Oniguruma compiled to WebAssembly (`vscode-oniguruma`). Cursor's editor is Monaco, not CodeMirror. CodeMirror 6 parses with Lezer, which is a whole-document incremental parser, closer to tree-sitter than to this line stack.

A theme's `tokenColors` map scope strings such as `keyword.control.javascript` to colors. Bayon folds those scopes into `hljs-*` instead, so a theme switch does not re-parse ([0028](../adr/0028-code-color-follows-the-theme.md)).

| Library | What it is | Why it stays out |
| --- | --- | --- |
| giallo 0.2 (getzola/giallo; also published as zalo) | TextMate engine aimed at the same tokens as `vscode-textmate`. Zola 0.22 replaced syntect with it. Grammars and themes come from the Shiki collection. The public renderer is HTML. Built-in dump is about 1.14 MiB for 220+ languages | 0.2, on the order of 65 commits, and Zola is the consumer that matters. It forks `rust-onig` until that crate catches up. License is EUPL-1.2. It was a tree-sitter highlighter first; the grammars added on the order of 100 MB for ~50 languages, so it switched. The thing it fixes is grammar freshness, not the diff line API |
| syntaxmate 0.1 | Rust TextMate tokenizer with bundled grammars, no Oniguruma. Output is checked against `vscode-textmate` | 0.1. HTML, ANSI, and themes are the packaged path |
| syntect-tmlanguage | Loads a `.tmLanguage.json` by rewriting it into the YAML syntect already parses | The engine is still syntect. `begin` / `while`, `\G`, and scope injections do not survive the rewrite |
| neco-syntax-textmate | A syntect wrapper that maps a scope to a small `TokenKind` enum | Same engine, fewer distinctions than `hljs-*` |

syntect does not implement the newer grammar features those crates exist to cover: `begin` / `while`, `\G`, and injection by scope (trishume/syntect issue 271). Its bundled Rust grammar is years old and does not know `async` / `await`. Bayon does not use that bundle. Grammars come from two-face, which is still the Sublime form, so the three missing features remain. With a dozen `hljs-*` buckets, a new keyword paints coarsely. That is not a broken diff.

## tree-sitter

A wrapper does not parse faster than the engine under it. On the unclipped yarn file the engine is the fast one (below). None of these carry a line stack across a deletion and an addition.

| Library | What it returns | Why it stays out |
| --- | --- | --- |
| tree-sitter-highlight | Capture names over a whole buffer | The only other engine that is a real alternative. It has no line state to carry across a diff |
| syntastica, and the verdant republish | The same, plus a parser bundle | The bundle is the cost. crates.io grammars go stale; git deps compile for a long time |
| lumis (formerly autumnus) | HTML or ANSI with a Neovim theme. `highlight_iter` can also yield a byte range and a scope name | The range still needs a new class table. The default crate pulls every language and the theme set |
| arborium 0.1 | HTML (`<a-k>`, `<a-f>`) or raw spans | Spans are closer to `HighlightRun` than lumis HTML. The tags are theme slots, and the parse is still one buffer. Languages are feature-gated, which is the lighter of the two wrappers |
| inkjet | — | Archived. The author points at lumis |

## Not a highlighter

| Library | What it is |
| --- | --- |
| highlight.js | The demo and unit-test classifier. Same `hljs-*` names. It does not carry a real grammar state across lines. The desktop path exists because a block comment has to survive the newline |
| logos | A lexer generator. One grammar you write becomes a token enum. Not a multi-language highlighter |

## yarn-4.12.0.js

Release build, measured on syntect 5.2 the same day the dependency moved to 5.3. 5.3.0 does not change `parse_line`. syntect time includes the scope-to-class map. tree-sitter time is tree-sitter-highlight 0.25 walking JavaScript highlight events. `first` includes grammar warmup. `median` is the later samples.

| Input | syntect | tree-sitter-highlight |
| --- | ---: | ---: |
| First 240 characters of each line (~97 KB), the desktop batch | 95 ms | 38 ms |
| First 5,000 characters of each line (~708 KB) | 1.1 s | 238 ms |
| The whole file, 2.99 MB | 59 s | 1.8 s |
| Load grammars once | 1–6 ms | 12–182 ms |

The 337,344-character line alone is cheap in isolation (syntect 19 ms, tree-sitter 2 ms): it is one template string. The minute is hundreds of long lines parsed in order. That is why the parser does not keep its stack on a clipped line, and why the parse window stays at a screen width. A line past 5,000 characters does not send its tail across IPC. The scan covers only the remainder under that display cap. A batch that reaches about 4.37 million characters is not classified; the view still paints. Do not raise `MAX_HIGHLIGHT_CHARS` toward 5,000. The 5,000-character display cap (`MAX_HIGHLIGHT_LENGTH`) is paint, not parse.

## Maintenance

syntect 5.x is stable and slow. `parse_line` has kept its shape for years: 5.2 in 2024-02, 5.3.0 in 2026-08, and the release between them is loop and load fixes. The author describes the project as mostly complete. He still reviews patches. He is not building the next grammar model. In 2026-09 the tracker had on the order of 124 open issues. A stack of unmerged pull requests from 2026-04 targets a 6.0 that would parse newer Sublime packages and close more hang bugs. That work is not in 5.3. Bayon pins 5.3.

giallo is the crate actually keeping up with VS Code grammars. It is also 0.2. The open syntect queue means do not wait for 6.0 to fix `async` / `await`. It does not mean replace a shipped line classifier with that 0.2.

## When to reopen

Reopen this note when either of these becomes true:

1. A product requirement is to color an unclipped multi-megabyte file in one batch. Remeasure tree-sitter-highlight on that file. Do not start from lumis or arborium: they add a theme renderer on top of the same parser.
2. Users can see wrong colors on syntax that only a current VS Code grammar gets right, and syntect 6.0 has not shipped those features. Remeasure giallo on the same lines Bayon already classifies. Do not start from syntaxmate, syntect-tmlanguage, or neco-syntax-textmate.
