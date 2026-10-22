# Quality Checklist

[中文](./Quality-Checklist-zh.md)

Terminal keyboard ownership: review both capture-phase Edit commands and native menu accelerators. Ctrl+C must reach the PTY even with selected output; Esc must reach the foreground CLI without hiding or disposing its session. Workspace shortcuts require explicit terminal permission; application overlays own their own Esc.

---
**Document Metadata**
- **Purpose**: Systematic quality gates learned from production issues
- **Audience**: All developers (required reading for PRs)
- **Type**: Process checklist
- **Priority**: ⭐⭐ High (AI: read for all code changes)
- **Related Docs**: [Testing Guide](./Testing-Guide.md), [Development](./Development.md), [Skills](./README.md#skills)
- **Last Updated**: 2026-09-26
- **Lessons From**: Blame feature E2E test failures, CI import order issues, FileListRow WKWebView jitter, adjacent Hint grace area, async recovery dialog loading/cancel (#151), whole-file Diff paint≠stage (mode axes), source-text selection (⌘A identity, flex-clipped banner)
---

> **Purpose**: Systematic quality gates learned from production issues. Follow these to ship reliable features faster.

## 📋 Quick Reference

| Stage | Focus | Tool |
|-------|-------|------|
| **Design** | Accessibility | Mental checklist |
| **Implementation** | Unit tests first | Vitest |
| **Pre-commit** | Format + imports | Biome |
| **Pre-PR** | Local CI checks | Scripts |
| **PR Review** | Checklist completion | GitHub |

---

## 1. 🎨 Design Phase

### Accessibility First (not an afterthought)

Every interactive element needs:

```tsx
// ✅ Complete accessibility
<div
  role="button"           // Semantic role for screen readers
  tabIndex={0}            // Keyboard reachable (Tab key)
  aria-label="Clear all"  // Screen reader description
  onClick={handleClick}
  onKeyDown={(e) => {     // Keyboard support
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  }}
>
```

**Why**: E2E tests use `getByRole('button')` — without proper roles, tests fail mysteriously with "element not found" timeouts.

**Checklist**:
- [ ] This-repo issue exists for the `feat` / `fix` (search first — no duplicates; English title/body; `upstream` vs `fork`)
- [ ] Interactive elements have `role` attribute
- [ ] Keyboard navigation works (`tabIndex`, `onKeyDown`)
- [ ] Screen reader friendly (`aria-label`, `aria-describedby`)
- [ ] **Named actions** — menus / confirms / icon-button `aria-label` say *what* (`Delete tag`, `Delete file`), not bare `Delete` / `Add`. Semantic icons (`TagMinus`, `GitBranchPlus`, …) over bare `Trash2` / `Plus` (a11y: identical "Delete" on every row is unusable). See `angkorgit-frontend` Accessibility.
- [ ] Truncated text exposes the full string to AT (`sr-only` / `aria-label`); clipped visual is `aria-hidden`
- [ ] Mouse tip uses `Hint`, not native `title` on the same node (no double tip)
- [ ] Focus visible (`:focus-visible` styles). A Tab stop paints something; `outline-none` without a `focus-visible` ring, background, or border is an empty beat. A shell that only routes arrows is `tabIndex={-1}` when a child control is already a stop. A composite with no child stops (graph, commit files) keeps one stop and an inset ring. Checkboxes use one outside neutral ring in every state. Do not add an island-sized overlay. A tab flush with an island corner keeps a square fill and draws its ring on the island radius. Follow [ADR 0015](./adr/0015-semantic-workspace-focus.md): native Tab between controls, vertical arrows inside the list, horizontal neighbors in [Column arrows](./notes/column-arrows.md), Tabster for plain composites, and feature-owned logical cursors for virtual lists. File view follows the cursor after idle ([ADR 0008](./adr/0008-file-view-follows-the-list-cursor.md)); Graph ↑/↓ is the same split. Large text Diffs and Blame paint immediately, windowed to the viewport ([ADR 0009](./adr/0009-large-diffs-wait-for-show-diff.md)). Paint follows [Focus and selection](./notes/focus-interaction.md). List plate follows [List style](./notes/list-style.md).
- [ ] **Text selection** — source data is `select-text` (or already-text `pre` / `[data-select-scope]` / `[data-diff-row]`). Informational dialog titles, descriptions and bodies opt in through `[data-select-scope]`; toast titles and descriptions also allow selection. Check drag-and-copy in WebKit as well as the browser demo. Chrome stays `user-select: none`. A child `select-text` overrides a parent `select-none`. Do not put `select-text` on a button that already copies or navigates. See `angkorgit-frontend` § Visual.
- [ ] **Push ref identity** — skip identical refs before invoking push or pre-push hooks. Compare direct tag object IDs, never peeled commits; same-name different tag objects must not be overwritten. Check force-with-lease with tags enabled too.
- [ ] Every visual seam has one spacing owner: canvas edges use padding, ordinary siblings prefer CSS `gap`, and resizable panel seams use `ResizeSeparator` as the gap. Never stack gap/separator width with adjacent padding or margin, or set the same spacing property in both a component class and global CSS.
- [ ] Chrome uses symmetric padding and content-sized containers. Fixed heights require a rendering or behavior contract (for example virtual rows or SVG graph lanes) backed by one shared constant; aligned sibling rows must share the same inset.
- [ ] **Mode axes** — if this surface has toggles (Diff whole/wrap/split, WC filter/tree, Graph side-lane, …), list them and name the crossed outcomes that must still hold. Paint/view modes do not silently disable capabilities. See `angkorgit-workflow` → Mode axes. Do not invent an N×M unit matrix; lock the seam + demo the cross.
- [ ] **Theme classes** — atomic tokens are forbidden (`bg-primary/10`, `opacity-50`, `rounded`, `rounded-sm`, `rounded-md`, `rounded-[8px]`, hex). Use a role utility. A missing look is a new family token, mapped in `theme.css`. See [AGENTS.md](../AGENTS.md). `tests/unit/themeAtoms.test.ts` must not grow.

---

## 2. 🧪 Testing Strategy (Test Pyramid)

### Golden Rule: **能下沉的下沉** (Push tests down the pyramid)

```
         /\     ← E2E Tests (slow, brittle)
        /  \      13 tests, ~43s
       /____\     Focus: User flows only
      /      \    
     / Unit   \   ← Unit Tests (fast, precise)
    /  Tests   \    5 tests, <1s
   /____________\   Focus: Logic, structure, accessibility
```

### When to write what

| Test Type | Use For | Example |
|-----------|---------|---------|
| **Unit** | Attributes, structure, pure logic | `expect(content).toContain('role="button"')` |
| **Integration** | Component interaction | Multiple components working together |
| **E2E** | Critical user flows | Login → Browse → Purchase |

### Unit Test Checklist (new features)

Create `tests/unit/{feature}.test.ts`:

- [ ] **Accessibility attributes exist**
  ```typescript
  expect(component).toContain('role="button"');
  expect(component).toContain('tabIndex={0}');
  expect(component).toContain('aria-label');
  ```

- [ ] **No duplicate functionality**
  ```typescript
  // Check if a menu item appears only once
  const matches = component.match(/MenuItem.*Blame/g);
  expect(matches?.length).toBe(1);
  ```

- [ ] **Edge cases covered**
  - Empty states
  - Single item
  - Maximum items
  - Missing data

### E2E Test Checklist

- [ ] Tests actual user flows, not implementation details
- [ ] Uses semantic selectors (`getByRole`, `getByLabel`)
- [ ] Has meaningful test names describing user action
- [ ] Screenshots on failure enabled
- [ ] Each test is independent (no shared state)

**Anti-pattern**:
```typescript
// ❌ Testing implementation
await page.locator('.css-class-xyz').click();

// ✅ Testing behavior
await page.getByRole('button', { name: 'Submit' }).click();
```

---

## 3. 🔧 Pre-Commit Phase

### Current Issue ⚠️

The pre-commit hook runs `biome format --write` which does **not** organize imports. This caused CI failures where type imports were out of order.

### Required Fix

Update `.git/hooks/pre-commit`:

```bash
#!/bin/bash
echo "🔍 Running pre-commit checks..."

# Get staged files
STAGED_FILES=$(git diff --cached --name-only --diff-filter=ACM | grep -E '\.(ts|tsx)$' || true)

if [ -n "$STAGED_FILES" ]; then
  echo "📝 Checking TypeScript files..."
  
  # Run full biome check (includes format + organize imports + lint)
  echo "$STAGED_FILES" | xargs bunx @biomejs/biome check --write --organize-imports-enabled=true --unsafe
  
  # Re-add modified files
  echo "$STAGED_FILES" | xargs git add
fi

echo "✅ Pre-commit checks passed"
exit 0
```

**Why `--organize-imports-enabled=true`**:
- Type imports must come before regular imports
- Biome's `format` command doesn't sort imports
- CI runs `biome ci .` which **does** check import order
- Local commit bypassed this → surprise CI failure

### Pre-Commit Checklist

- [ ] Format applied (`biome format`)
- [ ] Imports organized (`organizeImports: true`)
- [ ] Lint rules pass (`biome check`)
- [ ] Changes re-staged (`git add`)

---

## 4. 🚀 Pre-PR Phase

### Local CI Simulation

Run the **exact checks CI will run**:

```bash
# Frontend checks
bun run format:check          # biome ci .
bun run typecheck             # All packages
bun run test                  # Unit tests
bun run build                 # Production build
bun run test:e2e              # E2E tests

# Rust checks (if applicable)
cd apps/desktop/src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

**Time investment**: 5 minutes locally > 30 minutes waiting for CI to fail

### Pre-PR Checklist

- [ ] All local CI checks pass
- [ ] New features have unit tests
- [ ] E2E tests updated (if user flows changed)
- [ ] Documentation updated (README, CHANGELOG, skills if workflow changed)
- [ ] No debug code left (`console.log`, `debugger`)
- [ ] Screenshots prepared (for UI changes)

---

## 5. 📝 PR Checklist

### Before Creating PR

1. **Verify implementation completeness**
   ```bash
   # Check if advertised features actually exist
   grep -r "CommandPalette" apps/desktop/src/
   grep -r "openBlame" apps/desktop/src/features/ui/
   ```

2. **Update documentation**
   - [ ] CHANGELOG.md (user-facing changes)
   - [ ] `.cursor/skills/` (architecture/conventions)
   - [ ] README.md (if setup changed)
   - [ ] Test counts in PR description match reality

3. **Self-review**
   - [ ] No unintended file changes (check `git diff`)
   - [ ] No merge conflict markers left
   - [ ] Conflict editors preserve drafts on external changes, distinguish marker removal from index resolution, and recheck disk content and conflict state before writing.
   - [ ] Imports are clean (no unused)
   - [ ] Types are proper (no `any` without justification)

### PR Template Additions

The PR template checklist should include:

```markdown
## Accessibility (for UI changes)
- [ ] Interactive elements have proper ARIA roles
- [ ] Keyboard navigation works (Tab, Enter, Escape)
- [ ] Focus management is correct
- [ ] Works with screen readers (tested or reviewed)
- [ ] Destructive / create actions name the object (`Delete tag`, not bare `Delete`); icons match (no blanket Trash2 / Plus)

## Testing
- [ ] Unit tests cover new logic and edge cases
- [ ] E2E tests cover critical user paths (not implementation)
- [ ] Tests use semantic selectors (getByRole, not getByTestId)
- [ ] All tests pass locally: `bun test && bun run test:e2e`

## Pre-merge
- [ ] Ran full local CI checks (see Quality-Checklist.md)
- [ ] Documentation updated (CHANGELOG, README, skills if workflow changed)
- [ ] Test counts in PR description match actual test files
- [ ] Screenshots attached (for UI changes, both themes)
```

---

## 6. 🐛 Debugging Strategies

### When E2E Tests Timeout

**Wrong approach** ❌:
- Increase timeout
- Add random waits
- Retry logic

**Right approach** ✅:
1. **Screenshot/video** — See what's actually rendered
   ```typescript
   await page.screenshot({ path: 'debug.png' });
   ```

2. **Check element actually exists**
   ```typescript
   await page.pause(); // Opens inspector
   ```

3. **Verify selector matches intention**
   ```typescript
   // If getByRole('button') fails → check if element has role="button"
   const html = await page.content();
   console.log(html); // Does it have the attribute?
   ```

4. **Root cause analysis**
   - 99% of timeouts are missing attributes, not timing
   - Fix the root cause (add `role`), not the symptom (add `waitFor`)

### Common Issues → Solutions

| Symptom | Root Cause | Solution |
|---------|------------|----------|
| "Element not found" | Missing `role` attribute | Add `role="button"` etc. |
| "Resolved to 2 elements" | Duplicate components | Consolidate into shared component |
| "CI fails, local passes" | Pre-commit incomplete | Update hook to match CI checks |
| "Import order error" | Format ≠ Check | Use `biome check --organize-imports` |

---

## 7. 🔄 CI Optimization

### Current Setup

```yaml
# .github/workflows/ci.yml
- Only runs when PR has 'ci' label
- Stages: Format → Typecheck → Test → Build → E2E → Rust
- fail-fast: true (cancel on first failure)
- Path filters (only test what changed)
```

### CI Checklist

- [ ] PR has `ci` label to trigger checks
- [ ] All stages pass before requesting review
- [ ] No flaky tests (if test fails, fix it, don't retry)
- [ ] If adding expensive checks, consider path filters

---

## 8. 📊 Post-Merge Review

After a feature ships, review:

### Metrics
- [ ] Did E2E tests catch issues unit tests missed? (Consider rebalancing pyramid)
- [ ] Were there post-merge bugs? (What gate failed?)
- [ ] How long did CI take? (Optimization opportunities?)

### Documentation
- [ ] Test counts updated in docs
- [ ] Lessons learned added to this file
- [ ] Matching skill updated (if applicable)

---

## 📚 Related Documents

- [Testing Guide](./Testing-Guide.md) — Detailed testing strategies
- [Development](./Development.md) — Setup and workflow
- [Coding Standards](./Coding-Standards.md) — Code style and patterns
- [Skills](./README.md#skills) — Agent playbooks
- [Boot path rule](../.cursor/rules/boot-path-components.mdc) — Tip Frame / cold-start import graph (#116)

---

## 🎓 Key Lessons (from Production Issues)

### Lesson 1: Accessibility is not optional
- **Issue**: E2E tests timed out because `getByRole('button')` couldn't find elements
- **Root cause**: Missing `role="button"` attribute on interactive `<div>` elements
- **Fix**: Added proper ARIA roles, keyboard support, labels
- **Prevention**: Unit tests now verify accessibility attributes exist

### Lesson 2: Test pyramid must be strictly followed
- **Issue**: All accessibility checks were in E2E layer (43 seconds, vague errors)
- **Solution**: Moved to unit tests (<1 second, precise errors)
- **Rule**: Unit tests for structure/attributes, E2E for user flows only

### Lesson 3: Pre-commit must match CI
- **Issue**: CI failed on import order, but local commit succeeded
- **Root cause**: Pre-commit ran `format`, CI ran `check` (includes import sorting)
- **Fix**: Update pre-commit to run `biome check --organize-imports-enabled=true`
- **Rule**: Local checks ⊇ CI checks (never <)

### Lesson 4: Visual debugging > blind guessing
- **Issue**: Timeout errors gave no clue what was wrong
- **Solution**: Screenshots revealed elements existed but lacked accessibility attributes
- **Rule**: When E2E fails, screenshot first, theorize second

### Lesson 5: Upstream ≠ current state
- **Issue**: Marked CommandPalette as "deferred" when it was actually implemented
- **Solution**: Grep codebase to verify before marking incomplete
- **Rule**: Verify implementation reality, don't assume from git history

### Lesson 6: `bun run dev` ≠ Tauri for list chrome
- **Issue**: Switching `FileListRow` shook the file list in the desktop app, not in Chromium demo
- **Root cause**: WKWebView focus-scrolls a newly focused row by a subpixel, and composites a semi-transparent hover fade over the selected wash. Chromium no-ops both.
- **Fix**: Rows are not tab stops (the Files pane is). `pointerdown` `preventDefault` on the row itself (not inner controls; `mousedown` is too late in WKWebView). Lock 28px + `overflow-anchor: none`, paint the action fade with the same selected/hover token, `Math.round` virtualizer `offsetTop` and `translateY`.
- **Prevention**: Sign off file-list / selection chrome in `bun tauri:dev`. Demo passing is not enough. See [#52](https://github.com/noyobo/bayon/issues/52).

### Lesson 7: Adjacent Hints need `disableHoverableContent` + skip delay
- **Issue**: Hovering Create tag still showed the Stash tip; after closing grace area, adjacent icons waited a full 400ms again
- **Root cause**: Radix grace area kept the previous tip open sideways; `skipDelayDuration={0}` then blocked instant open of the *new* tip
- **Fix**: `disableHoverableContent` on `TooltipProvider` and `Hint`, plus `skipDelayDuration={300}` so the next tip opens immediately while the first hover still waits 400ms. Content stays `pointer-events-none`
- **Prevention**: Keep both settings together for icon rows. See [#81](https://github.com/noyobo/bayon/issues/81).

### Lesson 8: Tip Frame boot path — new components stay lazy
- **Issue**: Cold start paid parse for Diff, terminal, router, Tabster, Select, Logo veil, and a hand-maintained skeleton that drifted from real chrome
- **Root cause**: Static imports from `App` / workspace chrome pulled closed panes and design-system barrels into the first script tags; vendor `chunks: 'all'` made it worse
- **Fix**: Host `__BAYON_BOOT__` tip row; lazy panes; Select/focus as subpath aliases; vendor `chunks: 'initial'`; no Logo overlay on an already-visible tip; hide until `#boot-shell` then reveal (**直出** — do not mask the wait with a SplashScreen)
- **Prevention**: Before adding an import, ask whether Tip Frame needs it. Follow `.cursor/rules/boot-path-components.mdc` and `angkorgit-frontend` § Boot path. See [#116](https://github.com/noyobo/bayon/issues/116).

### Lesson 9: A dialog that triggers an async op is not a Confirm
- **Issue**: The push-rejected dialog shipped with no loading state (the button never spun), and Cancel threw an unhandled rejection into the dev error overlay
- **Root cause**: It was modelled on `confirm.tsx`, which resolves a choice and closes on click — so the async op ran *after* the dialog was gone (spinner had nowhere to live), and the `catch { toast.error; throw }` house style became an unhandled rejection under a fire-and-forget `void pushOperation()`
- **Fix**: The dialog owns the async work (`onForce` / `onRebase` handlers): the clicked button shows a `Spinner`, all buttons `disabled`, ESC / outside-click blocked while running, close on success, keep open + `toast.error` on failure. Cancel resolves quietly (never rethrows). The completion sound already rides the patched `toast` via `toastOutcome` → `withSound`
- **Prevention**: When a dialog/confirm kicks off a slow operation, the spec must state (1) does it stay open with per-button loading, (2) success / failure / cancel feedback (toast + sound + close-or-stay), (3) fire-and-forget callers must not rethrow on cancel/failure. Do not copy the close-on-click Confirm pattern for it. See [#151](https://github.com/noyobo/bayon/issues/151).

### Lesson 10: Paint modes are not capability locks (mode axes)
- **Issue**: Whole-file Diff hid EOF, disabled hunk checks, and collapsed after staging one hunk into a mixed working copy
- **Root cause**: `fullFileDiff` was treated as a feature island. Singleton tests proved expand/EOF in isolation and never crossed whole × mixed × stage. An N×M unit matrix would still miss the product rule.
- **Fix**: Whole fills context and keeps stage indexes; DiffPanel no longer gates hunk/line stage on whole. Ignore-whitespace may still disable stage — only with an explicit engine reason.
- **Prevention**: Run the **mode axes** gate in `angkorgit-workflow` before shipping any toggle/paint change. Name crossed outcomes, demo the cross, unit-lock the seam. Extend the product-axes table when a surface grows a new toggle.

### Lesson 11: Source text is opt-in; ⌘A must not follow object identity
- **Issue**: Clicking a commit message or a diff side and pressing ⌘A selected the whole window, or selected nothing once Whole file was on. The "text selected" banner drew with its glyphs cut in half.
- **Root cause**: `html` is `user-select: none`, so source data has to opt in, and a page-wide select grabs every opted-in node. Whole file rebuilds a new `FileDiff` during render; a reset effect keyed on that object cleared the side on the next paint. The banner is `absolute` inside a flex row, and the row's default `align-items: stretch` clipped the line box.
- **Fix**: `selectAllAction` follows the last pointer (a real field still wins). Diff sides are a logical selection, reset on `diffSelectKey`. The banner uses `self-start` and `w-max`. Plain metadata (author, time, summary, painted path) is `select-text`. Hash buttons, chips, toolbar, status bar, and list rows stay controls.
- **Prevention**: Do not key selection reset on `FileDiff` identity. Do not put `select-text` on a control that already copies or navigates. See `angkorgit-frontend` § Visual.

---

## 🎯 Summary: The Perfect PR

A perfect PR:
1. ✅ Designed with accessibility from the start
2. ✅ Mode axes named when the surface has toggles (paint ≠ capability)
3. ✅ Has unit tests for logic and structure (seam invariants, not cartesian matrices)
4. ✅ Has E2E tests for critical user flows only
5. ✅ Passes all local CI checks before pushing
6. ✅ Pre-commit hook fixed formatting and imports
7. ✅ Documentation and test counts are accurate
8. ✅ Screenshots included for UI changes
9. ✅ PR checklist fully completed

**Time investment**: +30 minutes upfront → -2 hours debugging later
