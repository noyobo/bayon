# Bayon Coding Standards

[中文](./Coding-Standards-zh.md)

This document outlines coding standards and best practices for the Bayon project.

## Setup

### Git Hooks (Auto-configured)

The project uses **husky + lint-staged** to automatically format staged files before commit:

- **Automatic setup**: `bun install` automatically configures git hooks
- **Only staged files**: lint-staged formats only the files you're committing (fast!)
- **No manual action needed**: works out of the box after `bun install`

This prevents format-related CI failures.

## React / TypeScript Standards

### Fragment Usage

**Rule: Use explicit `<Fragment>` instead of shorthand `<>`**

#### Rationale

1. **Readability**: Explicit `<Fragment>` clearly expresses intent, especially in complex nested structures
2. **Consistency**: Maintains uniform code style for easier maintenance and review
3. **Debug-friendly**: Easier to identify and locate in development tools

#### Examples

❌ **Incorrect** - Don't use shorthand:
```tsx
return (
  <>
    <div>Content 1</div>
    <div>Content 2</div>
  </>
);
```

✅ **Correct** - Use explicit Fragment:
```tsx
import { Fragment } from 'react';

return (
  <Fragment>
    <div>Content 1</div>
    <div>Content 2</div>
  </Fragment>
);
```

#### Use Cases

- Conditional rendering returning multiple elements
- Wrapping multiple elements in map loops
- Component returning multiple top-level elements

```tsx
// Conditional rendering
{isVisible && (
  <Fragment>
    <Header />
    <Content />
  </Fragment>
)}

// Map loops
{items.map(item => (
  <Fragment key={item.id}>
    <ItemHeader title={item.title} />
    <ItemContent body={item.body} />
  </Fragment>
))}
```

## Pre-commit Checklist

**Before committing code, run these checks locally and ensure all pass:**

```bash
# 1. Biome formatting check
bun x @biomejs/biome ci .

# 2. TypeScript type checking
bun run typecheck

# 3. Rust formatting
cd apps/desktop/src-tauri && cargo fmt

# 4. Rust formatting check
cd apps/desktop/src-tauri && cargo fmt --check

# 5. Rust Clippy (if environment supports)
cd apps/desktop/src-tauri && cargo clippy --all-targets -- -D warnings

# 6. Rust tests (if environment supports)
cd apps/desktop/src-tauri && cargo test
```

**Notes**:
- Steps 1-4 must pass before committing
- Steps 5-6 can rely on CI if local environment has issues (e.g., edition2024)
- This avoids multiple commits fixing CI issues and improves efficiency

## TypeScript Standards

- Use strict mode
- Avoid `any` type
- Provide explicit type definitions for public APIs
- Use `interface` for object structures, `type` for unions and complex types

## Naming Conventions

- Components: PascalCase (`BlamePanel`, `DiffViewer`)
- Functions and variables: camelCase (`openBlame`, `fileMenu`)
- Constants: UPPER_SNAKE_CASE (`MAX_FILE_SIZE`, `DEFAULT_TIMEOUT`)
- Types and interfaces: PascalCase (`BlameHunk`, `FileBlame`)

## Icons and destructive copy (also accessibility)

Prefer **semantic lucide marks** (noun + action) over bare `Plus` / `Trash2`. Menu / confirm / `aria-label` text must **name the object** (`Delete tag`, not `Delete`) — identical "Delete" on every row fails screen-reader users.

| Action | Icon |
| --- | --- |
| Create branch | `GitBranchPlus` |
| Create tag | `TagPlus` (`apps/desktop/src/components/TagPlus.tsx`) |
| New worktree | `FolderPlus` |
| Create PR | `GitPullRequestCreate` |
| Add remote | `Cloud` |
| Delete branch | `GitBranchMinus` |
| Delete tag | `TagMinus` (`TagMinus.tsx`) |
| Drop stash | `ArchiveX` |
| Remove worktree | `FolderMinus` |
| Remove remote | `CloudOff` |
| Discard changes / line | `Eraser` |
| Delete file | `FileX` |
| Remove account / profile | `UserMinus` |

See `.cursor/skills/angkorgit-frontend/SKILL.md` Accessibility § Named actions.

## Comment Guidelines

- Code should be self-explanatory; add comments only when necessary
- Comments should explain "why" not "what"
- Add explanatory comments for complex business logic
- Use JSDoc for public API documentation

## Testing Standards

- New features must include unit tests
- User-visible features must include E2E tests
- Test file naming: `*.test.ts` or `*.spec.ts`
- Test descriptions should clearly state what is being tested

## Git Commit Convention

- Commit messages in English
- Format: `<type>: <description> (#N)` when there is a ticket (`feat` / upstream `fix` always). Unpushed corrections omit `(#N)` and rewrite the local commit.
- This-repo issues, PRs, and comments are English only. Source stays English. Docs are bilingual (`docs/*.md` + `docs/*-zh.md`)
- Types:
  - `feat`: New feature
  - `fix`: Bug fix
  - `refactor`: Code refactoring
  - `style`: Code formatting
  - `test`: Add or modify tests
  - `docs`: Documentation update
  - `chore`: Build tools or dependency updates

## Performance Best Practices

- Use virtualization for large lists (`@tanstack/react-virtual`)
- React Compiler memoizes; do not add `useMemo` / `useCallback` / `React.memo` by default
- Lazy load non-critical resources
- Use appropriate image formats and sizes

## Accessibility

- Provide `aria-label` for interactive elements
- Ensure keyboard accessibility
- Use semantic HTML
- Provide appropriate ARIA attributes
- Truncated text: full string via `sr-only` / `aria-label`, clipped visual `aria-hidden`. Hover tip = `Hint`, not native `title` under the same `Hint`
- Repo-relative paths: `FilePathLabel` + caller `Hint` + row `aria-label={path}`
- Focus frames, list wash, titles, and text selection: [Focus and selection](./notes/focus-interaction.md).
- List plate (Changes, commit files, graph): scrollport `px-2` plus `ScrollView` vertical inset; row wash is `rounded-list`, not a full-bleed bar. [List style](./notes/list-style.md).
- Column arrows: up and down stay in the list. Left and right move to the named neighbor when the outline has nothing to do. [Column arrows](./notes/column-arrows.md).
- List panes share one keyboard cursor: wash on the selected row, no island-sized focus frame. A Tab stop must paint on focus-visible; a shell that only routes arrows is `tabIndex={-1}` when a child control is already a stop. Checkboxes use one outside gray ring in every state. Left and right between columns: [Column arrows](./notes/column-arrows.md). The File view follows after idle — [ADR 0008](./adr/0008-file-view-follows-the-list-cursor.md). Graph ↑/↓ moves the highlight immediately; Inspector follows after idle. Large text Diffs and Blame paint immediately, windowed to the viewport — [ADR 0009](./adr/0009-large-diffs-wait-for-show-diff.md). Paths / OIDs / refs use JetBrains Mono; commit prose stays Inter+ss02 — [ADR 0010](./adr/0010-identifiers-jetbrains-prose-inter-ss02.md).
- **Text selection:** `html` is `user-select: none`. Put `select-text` on source text (commit prose, author, time, graph summary, painted paths, Last commit, editor path). `pre`, `[data-select-scope]`, and `[data-diff-row]` are already text. A parent `select-none` does not block a child `select-text`. Buttons, chips, toolbar, status bar, and list rows stay none — a control that already copies or navigates does not also become a drag target. ⌘A follows the last click (message block or the diff side under the pointer); a text field still wins. Full rule: [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md) § Visual.
- **Menu flash:** when a shortcut runs and a visible toolbar button or menu item owns that command, briefly light that control (~150–200ms) with `bg-control-active` (same as ghost press). Hover uses the lighter `bg-control-hover`. Alphas: `--control-hover-a` / `--control-active-a` in `packages/design-system/src/tokens.css`. Do not flip toggle `pressed`, and do not reuse `animate-locate` / Diff `flashLines` (those mark content location). Skip while typing, when focus is in Editor / Terminal, or when the outcome already fills the screen. Under `.reduce-motion`, skip the animation. Full rule: [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md) § Visual.
