// Top-level entry so `@angkorgit/design-system/select` resolves the same way
// `/focus` does — through the shared `/*` → `src/*` mapping, rather than needing a
// bundler-only alias that other resolvers (bun test, tsc) never see.
export * from './components/Select';
