---
description: What Bayon is — a focused cross-platform Git client built with React, Tauri, and libgit2.
---

# Introduction

Bayon is a modern Git client for macOS, Windows, and Linux.

**Git, without the rest.**

If other clients chase a hundred features, Bayon ships the best twenty-five — graph, working copy, diff, blame, commit, and the flows you use every day — executed with care.

## Stack

- **Frontend**: React 19.3 + TypeScript 7 + Rspack 2 + Tailwind CSS 4
- **Backend**: Tauri v2 + Rust + libgit2
- **Docs site**: Rspress 2 (this package)

```mermaid
flowchart LR
  UI[React UI] --> IPC[IPC]
  IPC --> Engine[Rust + libgit2]
  Engine --> Git[(Git repo)]
```

## Requirements

Git **2.36 or newer** must be on `PATH`. Repository hooks run through `git hook run`. On older Git, Bayon refuses the operation rather than pretending the hook passed.

## Next

See [Getting started](/guide/start/getting-started) for local development and website commands.
