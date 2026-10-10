import { expect, it } from 'bun:test';
import { applyAccent, applyTheme } from '../../packages/design-system/src/themeDom';
import { diffSelectionInk } from '../../packages/design-system/src/themeRegistry';

it('preserves accent hue and shares ink across line and hunk checks', () => {
  const ink = diffSelectionInk('60 100% 50%', '0 0% 10%', '0 0% 92%');
  expect(ink?.['--diff-change-bar-check-on']).toStartWith('60 100%');
  expect(ink?.['--diff-line-check']).toBe(ink?.['--diff-change-bar-check-on']);
});

it('keeps a readable accent unchanged and rejects invalid colors', () => {
  const ink = diffSelectionInk('240 100% 50%', '0 0% 99%', '0 0% 14%');
  expect(ink?.['--diff-line-check']).toBe('240 100% 50%');
  expect(diffSelectionInk('invalid', '0 0% 99%', '0 0% 14%')).toBeNull();
});

it('refreshes diff ink when switching theme or custom accent', () => {
  const root = document.createElement('html');
  applyTheme(root, 'dark');
  applyAccent(root, 'custom', '#ffff00');
  const darkLine = root.style.getPropertyValue('--diff-line-check');
  expect(root.style.getPropertyValue('--diff-change-bar-check-on')).toBe(darkLine);
  applyTheme(root, 'light');
  expect(root.style.getPropertyValue('--diff-line-check')).not.toBe(darkLine);
  applyAccent(root, 'custom', '#0000ff');
  expect(root.style.getPropertyValue('--diff-change-bar-check-on')).not.toBe('');
});
