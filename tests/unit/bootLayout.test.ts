import { afterEach, describe, expect, it } from 'bun:test';
import {
  BOOT_LAYOUT_KEY,
  collectBootLayout,
  rememberBootLayout,
} from '../../apps/desktop/src/app/bootLayout';

describe('boot layout stamp', () => {
  afterEach(() => {
    localStorage.removeItem(BOOT_LAYOUT_KEY);
    localStorage.removeItem('react-resizable-panels:angkorgit-standard-cols-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-cols-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-left-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-desktop-cols-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-desktop-history-right-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-desktop-changes-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-desktop-history-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-v3');
  });

  it('uses defaults when panel storage is empty', () => {
    const stamp = collectBootLayout('standard', false);
    expect(stamp.mode).toBe('standard');
    expect(stamp.standard).toEqual({ graph: 28, inspector: 24, diff: 48 });
    expect(stamp.terminal?.open).toBe(false);
  });

  it('collects desktop left/right proportions for cold start', () => {
    localStorage.setItem(
      'react-resizable-panels:angkorgit-desktop-cols-v1',
      JSON.stringify({ left: 40, right: 60 }),
    );
    const stamp = collectBootLayout('desktop', false);
    expect(stamp.mode).toBe('desktop');
    expect(stamp.desktop?.left).toBe(40);
    expect(stamp.desktop?.right).toBe(60);
  });

  it('reads saved panel percentages', () => {
    localStorage.setItem(
      'react-resizable-panels:angkorgit-standard-cols-v1',
      JSON.stringify({ graph: 40, inspector: 20, diff: 40 }),
    );
    localStorage.setItem(
      'react-resizable-panels:angkorgit-preview-v3',
      JSON.stringify({ main: 60, terminal: 40 }),
    );
    const stamp = collectBootLayout('standard', true);
    expect(stamp.standard).toEqual({ graph: 40, inspector: 20, diff: 40 });
    expect(stamp.terminal).toEqual({ open: true, main: 60, terminal: 40 });
  });

  it('persists the stamp for the next cold start', () => {
    rememberBootLayout(collectBootLayout('preview', false));
    const raw = localStorage.getItem(BOOT_LAYOUT_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).mode).toBe('preview');
  });
});
