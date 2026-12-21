import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Hint tooltip precision', () => {
  it('keeps Provider delays for Radix tips and suspends all Hints from the shell', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    const app = readFileSync(join(root, 'apps/desktop/src/app/App.tsx'), 'utf8');

    expect(tooltip).toContain('HintsSuspendedContext');
    expect(tooltip).toContain('suspendHints');
    expect(app).toContain('disableHoverableContent');
    expect(app).toContain('delayDuration={400}');
    expect(app).toContain('skipDelayDuration={300}');
    expect(app).toContain('suspendHints={hintsSuspended}');
  });

  it('wraps the trigger in a span so disabled buttons still receive hover', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('inline-flex max-w-full');
    expect(tooltip).toContain('triggerClassName');
    expect(tooltip).toContain('onPointerEnter');
  });

  it('dismisses on press so a click-opened menu is not covered by the hover tip', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('onPointerDown={() => hideHint(api, triggerRef.current)}');
    expect(tooltip).toContain('onClick={() => hideHint(api, triggerRef.current)}');
    expect(tooltip).toContain('triggerHasOpenPopup');
    expect(tooltip).toContain('[aria-expanded="true"]');
    expect(tooltip).toContain('if (!disabled && !suspended) return');
  });

  it('exposes align for wide path triggers and places them start-aware', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('align?: HintAlign');
    expect(tooltip).toContain('align ===');
  });

  it('uses drop-shadow on tip+arrow (no CSS border seam)', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('fill-surface-overlay');
    expect(tooltip).toContain('TooltipPrimitive.Arrow');
    expect(tooltip).toContain('tipSurfaceClass');
    expect(tooltip).toContain('drop-shadow');
    expect(tooltip).toContain('Stock Radix arrow');
    expect(tooltip).toContain("TIP_Z = 'z-[10000]'");
    expect(tooltip).toContain('Axis-aligned polygons');
    expect(tooltip).not.toContain('stroke-border');
    expect(tooltip).not.toContain('border border-border bg-surface-overlay');
    expect(tooltip).not.toContain('rotate(-90deg)');
  });

  it('hosts a singleton HintOverlay that slides between anchors', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('HintOverlay');
    expect(tooltip).toContain('HintControllerRoot');
    expect(tooltip).toContain('transition-[top,left,opacity]');
    expect(tooltip).toContain('SHOW_DELAY_MS = 400');
    expect(tooltip).toContain('SKIP_DELAY_MS = 300');
    expect(tooltip).toContain('createPortal');
  });

  it('subscribes to both hint targets in a fresh frame and cancels on retarget', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    const overlay = tooltip.slice(tooltip.indexOf('function HintOverlay('));
    const frame = overlay.indexOf('const frame = requestAnimationFrame(');
    expect(overlay.slice(0, frame)).toContain('    measure();');
    const subscribe = overlay.slice(frame, overlay.indexOf('    });', frame));
    expect(subscribe).toContain('ro.observe(tip)');
    expect(subscribe).toContain('ro.observe(active.anchor)');
    expect(overlay).toContain('cancelAnimationFrame(frame)');
    expect(overlay).toContain('ro.disconnect()');
  });

  it('clears the singleton when the trigger unmounts or the anchor disconnects', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('onAnchorGone');
    expect(tooltip).toContain('if (!active.anchor.isConnected)');
    expect(tooltip).toContain('api.hide(node, true)');
  });

  it('dismisses the singleton tip on arrow / Esc / bracket keys until pointer moves', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('HINT_DISMISS_KEYS');
    expect(tooltip).toContain('HINT_DISMISS_EVENT');
    expect(tooltip).toContain('dismissHints');
    expect(tooltip).toContain('suppressUntilPointerMove');
    expect(tooltip).toContain("addEventListener('keydown', onKeyDown, true)");
    expect(tooltip).toContain("addEventListener('pointermove'");
    expect(tooltip).toContain("'ArrowUp'");
    expect(tooltip).toContain("'Tab'");
    expect(tooltip).toContain("'Escape'");
    expect(tooltip).toContain("'['");
    expect(tooltip).toContain('if (suspended) return');
    expect(tooltip).toContain('if (!fromFocus && suppressUntilPointerMove.current) return');
    expect(tooltip).toContain("querySelector(':focus-visible')");
    expect(tooltip).toContain('onFocus=');
    const working = readFileSync(
      join(root, 'apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    expect(working).toContain('dismissHints()');
  });

  it('keeps CommitHoverCard overflow on an inner shell so the arrow is not clipped', () => {
    const hover = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitHoverCard.tsx'),
      'utf8',
    );
    expect(hover).toContain('overflow-hidden rounded-shape-lg');
    expect(hover).not.toMatch(/TooltipContent[\s\S]*?overflow-hidden rounded-lg p-0/);
    expect(hover).toContain('<TooltipArrow />');
  });

  it('places DiffPanel path tips left/start so they do not cover the toolbar above', () => {
    const tip = readFileSync(join(root, 'apps/desktop/src/components/FilePathLabel.tsx'), 'utf8');
    expect(tip).toContain("align = 'start'");
    const diffPanel = readFileSync(
      join(root, 'apps/desktop/src/features/file-view/FileViewIdentity.tsx'),
      'utf8',
    );
    expect(diffPanel).toMatch(/<PathTip\s+path=\{path\}\s+side="left"/);
  });

  it('places inspector file-list path tips right/start so they do not fall back over sibling rows', () => {
    const tip = readFileSync(join(root, 'apps/desktop/src/components/FilePathLabel.tsx'), 'utf8');
    expect(tip).toContain("side = 'right'");
    expect(tip).toContain("align = 'start'");
    const working = readFileSync(
      join(root, 'apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    const details = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expect(working).toContain('<PathTip path={file.path} kind={file.unstaged ?? file.staged}>');
    expect(details).toContain('<PathTip key={diff.path} path={diff.path} kind={diff.status}>');
  });
});
