---
description: Install dependencies, run Bayon in demo mode or Tauri, and develop the website.
---

# Run from source

## App development

From the repository root:

```bash
bun install
bun run dev          # browser demo mode
bun tauri:dev        # full desktop app
```

## Website

This site lives in `website/` and is powered by [Rspress](https://rspress.rs/).

```bash
make docs                # rspress dev (preferred)
bun run website          # same as make docs
bun run website:build    # production build → website/doc_build
bun run website:preview  # preview the build
```

Or from the package directory:

```bash
cd website
bun run dev
bun run build
bun run preview
```

## Next steps

- Browse the [English docs hub](https://github.com/noyobo/bayon/tree/main/docs) in the repo for ADRs and quality gates
- Open an issue on [noyobo/bayon](https://github.com/noyobo/bayon/issues) for product discussions
