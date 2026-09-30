import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  escapeClearTarget,
  onEscapeClearsField,
} from '../../apps/desktop/src/shared/escapeClearsField';

const root = join(import.meta.dir, '../..');

function pressEscape(el: HTMLElement) {
  el.focus();
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  onEscapeClearsField(event);
  return event;
}

describe('escape clears a focused text field', () => {
  it('clears a typed input and leaves an empty one alone', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.value = 'zoom';
    const filled = pressEscape(input);
    expect(filled.defaultPrevented).toBe(true);
    expect(input.value).toBe('');

    const empty = pressEscape(input);
    expect(empty.defaultPrevented).toBe(false);
    input.remove();
  });

  it('skips textareas, checks, and fields that handle Escape themselves', () => {
    const area = document.createElement('textarea');
    const box = document.createElement('input');
    box.type = 'checkbox';
    const custom = document.createElement('input');
    custom.dataset.escapeClear = 'off';
    custom.value = 'ada';
    document.body.append(area, box, custom);
    area.value = 'message';
    expect(pressEscape(area).defaultPrevented).toBe(false);
    expect(area.value).toBe('message');
    expect(pressEscape(box).defaultPrevented).toBe(false);
    expect(pressEscape(custom).defaultPrevented).toBe(false);
    expect(custom.value).toBe('ada');
    expect(escapeClearTarget(custom)).toBeNull();
    area.remove();
    box.remove();
    custom.remove();
  });

  it('is installed for every text field, including cmdk', () => {
    const app = readFileSync(join(root, 'apps/desktop/src/app/App.tsx'), 'utf8');
    const find = readFileSync(
      join(root, 'apps/desktop/src/features/graph/GraphFindBar.tsx'),
      'utf8',
    );
    expect(app).toContain('installEscapeClearsField()');
    expect(find).toContain('data-escape-clear="off"');
  });
});
