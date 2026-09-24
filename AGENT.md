# Bayon agent entry

Playbooks live in [`.cursor/skills/`](./.cursor/skills/). This file is the theme-class rule those playbooks assume. Visual detail: `angkorgit-frontend`. Ship path: `angkorgit-workflow`.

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
