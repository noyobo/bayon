# React 19.x notes (local mirrors)

Pinned app version: **`react@19.3.0`** / **`react-dom@19.3.0`** (`apps/desktop`).

Official release posts mirrored from [reactjs/react.dev](https://github.com/reactjs/react.dev) so agents can read offline without inventing APIs. Prefer this folder over web search when adopting a 19.x feature.

| File | Source | What landed |
| --- | --- | --- |
| [19.0.0.md](./19.0.0.md) | [React 19](https://react.dev/blog/2024/12/05/react-19) | Actions, `use`, `useOptimistic`, form helpers, RSC overview |
| [19.0-upgrade-guide.md](./19.0-upgrade-guide.md) | [Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) | Breaking changes / migration |
| [19.2.0.md](./19.2.0.md) | [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) | `<Activity>`, `useEffectEvent`, Performance Tracks, partial prerender |
| [19.3.0.md](./19.3.0.md) | [React 19.3](https://react.dev/blog/2026/09/09/react-19-3) | `<ViewTransition>`, Fragment refs, `browser()`, Trusted Types |

No dedicated 19.1 blog post — see the [React CHANGELOG](https://github.com/facebook/react/blob/main/CHANGELOG.md) if needed.

## AngKorGit usage (read this first)

Agent playbook: [`.cursor/skills/angkorgit-frontend/SKILL.md`](../../.cursor/skills/angkorgit-frontend/SKILL.md).

### View Transitions (19.3) — in use

Preview-layout sidebar overlay (`WorkspaceLayout` → `PreviewSidebar`):

- Wrap the mount/unmount child in `<ViewTransition enter="…" exit="…" default="none">` as the **first** node in that boundary (no wrapping DOM above it).
- Zustand updates that should animate must run inside `startTransition(() => set(…))` — see `toggleSidebar` / `setPreviewSidebarOpen` in `apps/desktop/src/features/ui/store.ts`. Urgent `set` skips the animation.
- Style with `::view-transition-old/new(.class)` in `apps/desktop/src/app/globals.css` (classes `preview-sidebar-in` / `preview-sidebar-out`). Honor `.reduce-motion`.
- Do **not** pull `framer-motion` into `WorkspaceLayout` for this (unit lock in `tests/unit/accessibility.test.ts`).
- Verify in `bun run dev` first, then `bun tauri:dev` (WKWebView). Unsupported browsers just skip the animation.

### Activity / useEffectEvent (19.2) — available, not default

- `<Activity mode="hidden" | "visible">` when you need to keep state / pre-render a pane without mounting effects — do not replace every `&&` render with it.
- Prefer `useEffectEvent` for “event from an Effect” that should see latest props without re-subscribing. Do not use it only to silence the lint rule.

### Mostly N/A here

SSR / RSC / `cacheSignal` / partial prerender — Tauri + client SPA; ignore unless we add a real SSR surface.

## Refresh mirrors

```bash
# from repo root
curl -fsSL -o docs/react/19.0.0.md \
  https://raw.githubusercontent.com/reactjs/react.dev/main/src/content/blog/2024/12/05/react-19.md
curl -fsSL -o docs/react/19.0-upgrade-guide.md \
  https://raw.githubusercontent.com/reactjs/react.dev/main/src/content/blog/2024/04/25/react-19-upgrade-guide.md
curl -fsSL -o docs/react/19.2.0.md \
  https://raw.githubusercontent.com/reactjs/react.dev/main/src/content/blog/2025/10/01/react-19-2.md
curl -fsSL -o docs/react/19.3.0.md \
  https://raw.githubusercontent.com/reactjs/react.dev/main/src/content/blog/2026/09/09/react-19-3.md
```
