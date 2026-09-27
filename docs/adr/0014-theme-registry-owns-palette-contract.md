# ADR 0014: Theme registry owns the palette contract

## Status

Accepted.

## Decision

`packages/design-system/src/themeRegistry.ts` is the single source of truth for theme IDs,
metadata, pairs, swatches, palettes, accents, and semantic role overrides. `themes.css` is generated
by `bun run themes:generate` and must not be edited directly.

The registry derives `canvas` from `background`, `island` and `glass` from `surface`, and
`island-border` from `border-subtle`. A theme may break those relationships only through
`semanticOverrides`; Angkor Dusk and Angkor Dawn intentionally use a canvas distinct from their
background.

Settings stores preference state only. `App` resolves system preference and applies theme/accent
classes through the design-system DOM adapter. Transient theme preview uses the same adapter.

## Consequences

- Adding a theme changes one registry entry and regenerates CSS.
- Theme selectors, Settings metadata, swatches, and TypeScript IDs cannot drift independently.
- Feature code does not mutate theme classes or duplicate semantic surface aliases.
- The generated-file contract test fails when `themes.css` is stale.
- Syntax roles and diff washes are painted from these variables. Who tokenizes, and which surfaces share a wash, is [0028](./0028-code-color-follows-the-theme.md).
