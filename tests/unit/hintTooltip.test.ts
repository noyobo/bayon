import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Hint tooltip precision', () => {
  it('closes on leave so adjacent toolbar icons do not keep the previous tip', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    const app = readFileSync(join(root, 'apps/desktop/src/app/App.tsx'), 'utf8');

    expect(tooltip).toContain('disableHoverableContent');
    expect(tooltip).toContain('pointer-events-none');
    expect(app).toContain('disableHoverableContent');
    // First hover waits 400ms; within 300ms of leaving a tip, the next opens instantly.
    expect(app).toContain('delayDuration={400}');
    expect(app).toContain('skipDelayDuration={300}');
    expect(app).toContain('suspendHints={hintsSuspended}');
    expect(tooltip).toContain('HintsSuspendedContext');
    expect(tooltip).toContain('suspendHints');
  });

  it('wraps the trigger in a span so disabled buttons still receive hover', () => {
    const tooltip = readFileSync(
      join(root, 'packages/design-system/src/components/Tooltip.tsx'),
      'utf8',
    );
    expect(tooltip).toContain('inline-flex max-w-full');
    expect(tooltip).toContain('triggerClassName');
  });
});
