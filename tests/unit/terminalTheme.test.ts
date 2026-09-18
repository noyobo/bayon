import { describe, expect, it } from 'bun:test';
import {
  colorFgBg,
  TERMINAL_MINIMUM_CONTRAST_RATIO,
} from '../../apps/desktop/src/features/terminal/theme';

describe('terminal theme helpers', () => {
  it('uses the Cursor / VS Code WCAG AA contrast floor', () => {
    expect(TERMINAL_MINIMUM_CONTRAST_RATIO).toBe(4.5);
  });

  it('maps dark and light panels to COLORFGBG', () => {
    expect(colorFgBg(true)).toBe('15;0');
    expect(colorFgBg(false)).toBe('0;15');
  });
});
