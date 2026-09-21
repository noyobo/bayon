# Bayon website

Documentation site for [Bayon](https://github.com/noyobo/bayon), built with [Rspress](https://rspress.rs/).

## Commands

From the repository root:

```bash
make docs
bun run website:build
bun run website:preview
```

From this directory:

```bash
bun install
bun run dev
bun run build
bun run preview
```

## Layout

- `docs/en`, `docs/zh` — bilingual content (`lang: en` default)
- `docs/public` — static assets
- `rspress.config.ts` — site config (`llms: true` for SSG-MD, `rspress-plugin-mermaid` for diagrams)

Agent skills for maintaining this site live under `.agents/skills/`.
