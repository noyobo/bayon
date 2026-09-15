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

### View Transitions (19.3) — available, not used for Preview sidebar

Preview sidebar uses a CSS `margin-left` transition on `[data-preview-sidebar]` inside the graph column so width matches that panel. Prefer that over `transform` / `element.animate()` / `<ViewTransition>` here (WebKit composites transform layers under graph sticky / backdrop-filter until the animation ends; Zustand + WebKit made VT unreliable). If you adopt `<ViewTransition>` elsewhere: first node in the `&&` boundary, updates via `startTransition`, style with `::view-transition-old/new(.class)`, honor `.reduce-motion`.

### React Compiler — in use

`apps/desktop/rspack.config.js` → `builtin:swc-loader` → `jsc.transform.reactCompiler: true` (Rspack 2.1+ Rust compiler). Skip hand-rolled `useCallback` / `useMemo` / `React.memo` unless you have a concrete reason.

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
