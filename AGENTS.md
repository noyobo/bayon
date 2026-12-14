# Bayon agent instructions

This is the shared repository entry point for Codex and Cursor. Maintain the playbooks in `.cursor/skills/`. Codex discovers them through relative symlinks in `.agents/skills/`. The steps below also apply when a skill is absent from the selector.

## Before working

1. Read [angkorgit-workflow](./.cursor/skills/angkorgit-workflow/SKILL.md) for language, toolchain, issue classification, demo fixtures, changelog, and commit conventions.
2. Read these always-applicable repository rules before taking actions:
   - [Ship gate](./.cursor/rules/bayon-ship-gate.mdc)
   - [Git authorization](./.cursor/rules/you-git-not-the-agent.mdc)
   - [User-run verification](./.cursor/rules/you-test-not-the-agent.mdc)
   - [Upstream posts and record links](./.cursor/rules/no-upstream-links.mdc)
3. Use [docs/README.md](./docs/README.md) to find relevant documentation. Read only the playbooks needed for the task:
   - React, UI, IPC, or demo changes: [frontend](./.cursor/skills/angkorgit-frontend/SKILL.md) and [boot path](./.cursor/rules/boot-path-components.mdc).
   - Rust or Git engine changes: [engine](./.cursor/skills/angkorgit-engine/SKILL.md).
   - New capability, upstream defect, or unpushed follow-up: the matching `bayon-feat`, `bayon-fix`, or `bayon-hotfix` playbook.

## Essential rules

- Issues, PRs, comments, commits, and source are English. Repository docs stay bilingual.
- Use bun and `bun:test`; `package.json` is the toolchain source of truth.
- Biome formats code and config but not markdown: its formatter rewrites YAML front matter as prose, so `**/*.md` is excluded in `biome.json`.
- User-visible changes need a CHANGELOG entry and a demo fixture that distinguishes the old behavior from the new one.
- Search for existing issues before creating one. Respect the user's existing authorization; an explicit request to create an issue is authorization.
- An issue closes from the PR that resolves it: `Closes #N` in a PR targeting `main` (GitHub's linking). A commit `(#N)` is a trace, not a closure; work that lands on `main` without a PR closes with a comment naming the commit.
- Pushes and new branches require an explicit user request. An issue stays open until the PR that resolves it targets `main` with `Closes #N`.
- The user-run verification rule takes precedence over generic checklists in the shared playbooks: do not automatically run wrap-up suites or start verification servers. Provide focused manual verification steps unless the user requests execution.
- Codex must not claim Cursor authorship. Omit the legacy `Co-authored-by: Cursor` issue footer when Codex creates or edits a record. Commit trailers remain forbidden.

Keep this entry point short. Update the linked shared playbook when a workflow changes.

## Forbidden: atomic tokens

Components and call sites must not use atomic tokens. An atomic token is a Tailwind scale step or a raw number: color alpha, the default radius scale, a numeric opacity, or an arbitrary length that is not a variable.

Forbidden in `className` and in `style`:
- Color: `bg-primary/10`, `text-foreground/70`, `ring-primary/60`, `bg-black/40`, any `bg-red-500`, any hex
- Radius: `rounded`, `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-full`, `rounded-[3px]`, `rounded-[8px]`
- Opacity: `opacity-50`, `opacity-60`, `opacity-70`, and the rest of the numeric scale

`rounded-sm` and `rounded-md` are still atomic. They alias `--shape-*`, and line chrome zeros that scale.

Allowed paint is a role utility backed by a family token: `bg-list-selected`, `bg-button-primary`, `rounded-button`, `rounded-island`, `rounded-kbd`, `text-muted`, `border-border-subtle`. `opacity-0` and `opacity-100` are show/hide, not a theme step. An arbitrary bracket is allowed only when it is a token variable: `h-[var(--button-height)]`, `rounded-[var(--button-radius-lg)]`.

There is no exception for a one-off screen, a hover, or a "just this corner."

## If the role utility does not exist

Add the token in the family file under `tokens/`, map it in `theme.css`, then use that utility. Do not drop an atomic token in the component to finish the screen. A control that must stay rounded when line chrome is on gets its own token that `tokens/themes/line.css` does not set (`--kbd-radius`).

## What locks it

`tests/unit/themeAtoms.test.ts` counts atomic tokens in `apps/desktop/src` and `packages/design-system/src/components`. The ceiling only goes down. Raising it is not a fix.
