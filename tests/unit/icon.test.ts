import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stageIconName } from '@bayon/design-system';

const iconSrc = readFileSync(
  join(import.meta.dir, '../../packages/design-system/src/components/Icon.tsx'),
  'utf8',
);
const stageButtonSrc = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/StageButton.tsx'),
  'utf8',
);

describe('stageIconName', () => {
  it('maps file stage / unstage / all to clip-corner names', () => {
    expect(stageIconName({ staged: false })).toBe('stage-file');
    expect(stageIconName({ staged: true })).toBe('unstage-file');
    expect(stageIconName({ all: true })).toBe('stage-all');
    expect(stageIconName({ staged: true, all: true })).toBe('stage-all');
  });
});

describe('Icon', () => {
  it('is decorative, unique-masks each instance, and badges the cut corner', () => {
    expect(iconSrc).toContain('aria-hidden');
    expect(iconSrc).toContain('useId()');
    expect(iconSrc).toContain('cx="18.5" cy="18.5"');
    expect(iconSrc).toContain('M18.5 16.1v4.8M16.1 18.5h4.8');
    expect(iconSrc).toContain('M16.1 18.5h4.8');
    expect(iconSrc).toContain('M16.3 16.3l4.4 4.4M20.7 16.3l-4.4 4.4');
  });
});

describe('StageIcon', () => {
  it('picks the design-system glyph by staged/all, not a local map', () => {
    expect(stageButtonSrc).toMatch(/stageIconName\(\{\s*staged,\s*all:/);
  });

  it('keeps Stage as an icon; the name stays on the button and the tip', () => {
    expect(stageButtonSrc).toContain('size="icon-sm"');
    expect(stageButtonSrc).toContain('aria-label={label}');
    expect(stageButtonSrc).toContain('<Hint label={label} side="left">');
    expect(stageButtonSrc).not.toContain('> {label}');
  });
});
