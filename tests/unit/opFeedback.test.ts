import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SETTING_SEARCH_ITEMS } from '../../apps/desktop/src/features/settings/settingsSearch';
import { toastSoundKind } from '../../apps/desktop/src/shared/opFeedback';

const root = join(import.meta.dir, '../..');

describe('toastSoundKind (#145)', () => {
  it('maps toast kinds to FreeDesktop-style names', () => {
    expect(toastSoundKind('success')).toBe('complete');
    expect(toastSoundKind('warning')).toBe('dialog-warning');
    expect(toastSoundKind('error')).toBe('dialog-error');
    expect(toastSoundKind('info')).toBeNull();
  });
});

describe('soundFeedback setting (#145)', () => {
  it('indexes Sound feedback under Appearance', () => {
    const hit = SETTING_SEARCH_ITEMS.find((row) => row.id === 'sound-feedback');
    expect(hit?.section).toBe('appearance');
    expect(hit?.title).toBe('Sound feedback');
  });

  it('defaults soundFeedback on in the settings store', () => {
    const src = readFileSync(join(root, 'apps/desktop/src/features/settings/store.ts'), 'utf8');
    expect(src).toContain('soundFeedback: true');
  });
});

describe('play_system_sound (#145)', () => {
  it('whitelists FreeDesktop-style names in Rust', () => {
    const src = readFileSync(join(root, 'apps/desktop/src-tauri/src/core/sound.rs'), 'utf8');
    for (const name of [
      'complete',
      'dialog-warning',
      'dialog-error',
      'edit-copy',
      'item-deleted',
    ]) {
      expect(src).toContain(`"${name}"`);
    }
    expect(src).toContain('afplay');
    expect(src).toContain('canberra-gtk-play');
    expect(src).toContain('MessageBeep');
  });
});
