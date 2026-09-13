# Terminal session lives in sessions.ts

The Terminal's PTY lifecycle is one deep module: `sessions.ts`. Panel open is a store boolean; Preview and Standard each mount the same dock because they are two layouts, not two adapters. Do not extract `useTerminal` or a shared dock module — one adapter is a hypothetical seam. Add that seam when a third layout needs the dock, or when a new repo-close path forgets to kill and the leak is real.

## Considered options

- **`useTerminal(repo)` + one TerminalDock** — collapses two mounts and five kill call sites. Interface would be almost as wide as today's helpers.
- **Move tab list and active id into the UI store** — sessions already survive panel collapse; a second store splits the same lifecycle.
