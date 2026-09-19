import { describe, expect, it } from 'bun:test';
import { bootCanvas } from '../../apps/desktop/src/app/bootTheme';

const pair = {
  background: '#111111',
  followSystem: true,
  light: '#eeeeee',
  dark: '#222222',
};

describe('bootCanvas', () => {
  it('follows the OS when follow system is on', () => {
    expect(bootCanvas(pair, false)).toBe('#eeeeee');
    expect(bootCanvas(pair, true)).toBe('#222222');
  });

  it('keeps the chosen canvas when follow system is off', () => {
    expect(bootCanvas({ ...pair, followSystem: false }, true)).toBe('#111111');
    expect(bootCanvas({ ...pair, followSystem: false }, false)).toBe('#111111');
  });

  it('keeps the saved canvas when the pair sides are missing', () => {
    expect(bootCanvas({ background: '#abcdef', followSystem: true }, true)).toBe('#abcdef');
  });
});
