import { afterEach, describe, expect, it } from 'bun:test';
import {
  BOOT_LAYOUT_KEY,
  collectBootLayout,
  readBootLayout,
  rememberBootLayout,
} from '../../apps/desktop/src/app/bootLayout';

describe('boot layout stamp', () => {
  afterEach(() => {
    localStorage.removeItem(BOOT_LAYOUT_KEY);
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-cols-v2');
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-history-right-v1');
    localStorage.removeItem('react-resizable-panels:angkorgit-preview-v3');
  });

  it('uses Changes defaults when panel storage is empty', () => {
    const stamp = collectBootLayout(false);
    expect(stamp.mode).toBe('preview');
    expect(stamp.preview).toEqual({
      left: 32,
      right: 68,
      historyInspector: 32,
      historyDiff: 68,
    });
    expect(stamp.terminal?.open).toBe(false);
    expect(stamp).not.toHaveProperty('standard');
  });

  it('collects left/right proportions for cold start', () => {
    localStorage.setItem(
      'react-resizable-panels:angkorgit-preview-cols-v2',
      JSON.stringify({ left: 40, right: 60 }),
    );
    const stamp = collectBootLayout(false);
    expect(stamp.mode).toBe('preview');
    expect(stamp.preview?.left).toBe(40);
    expect(stamp.preview?.right).toBe(60);
  });

  it('reads saved terminal percentages', () => {
    localStorage.setItem(
      'react-resizable-panels:angkorgit-preview-v3',
      JSON.stringify({ main: 60, terminal: 40 }),
    );
    const stamp = collectBootLayout(true);
    expect(stamp.terminal).toEqual({ open: true, main: 60, terminal: 40 });
  });

  it('persists the stamp for the next cold start', () => {
    rememberBootLayout(collectBootLayout(false));
    const raw = localStorage.getItem(BOOT_LAYOUT_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).mode).toBe('preview');
  });

  it('reads an older standard stamp as preview', () => {
    localStorage.setItem(
      BOOT_LAYOUT_KEY,
      JSON.stringify({
        mode: 'standard',
        standard: { graph: 28, inspector: 24, diff: 48 },
        preview: { left: 40, right: 60, historyInspector: 32, historyDiff: 68 },
      }),
    );
    const stamp = readBootLayout();
    expect(stamp?.mode).toBe('preview');
    expect(stamp?.preview?.left).toBe(40);
  });
});
