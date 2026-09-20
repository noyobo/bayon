import { describe, expect, it } from 'bun:test';
import { isStaleEditor, showOpenInEditorControl } from '../../apps/desktop/src/shared/openInEditor';
import { terminalMark, terminalMarkIds } from '../../apps/desktop/src/shared/terminalIcon';

describe('terminalMark', () => {
  it('returns a baked Simple Icons path for iTerm2', () => {
    const mark = terminalMark('iterm2');
    expect(mark?.slug).toBe('iterm2');
    expect(mark?.hex).toBe('000000');
    expect(mark?.path.startsWith('M')).toBe(true);
  });

  it('covers the terminals Simple Icons still ships', () => {
    expect(terminalMarkIds()).toContain('iterm2');
    expect(terminalMarkIds()).toContain('warp');
    expect(terminalMarkIds()).toContain('ghostty');
    expect(terminalMarkIds()).toContain('alacritty');
  });

  it('has no mark for Terminal.app or None', () => {
    expect(terminalMark('terminal')).toBeNull();
    expect(terminalMark('cmd')).toBeNull();
    expect(terminalMark('none')).toBeNull();
  });
});

describe('open-in-terminal visibility', () => {
  const found = [{ id: 'iterm2', label: 'iTerm2', path: '/Applications/iTerm.app', launch: 'app' }];

  it('hides the control when nothing is installed and Settings is None', () => {
    expect(showOpenInEditorControl([], 'none', false)).toBe(false);
  });

  it('shows a stale default when the saved terminal is gone', () => {
    expect(showOpenInEditorControl([], 'terminal', false)).toBe(true);
    expect(isStaleEditor([], 'terminal')).toBe(true);
    expect(isStaleEditor(found, 'iterm2')).toBe(false);
  });

  it('shows the control when terminals are installed even if Settings is None', () => {
    expect(showOpenInEditorControl(found, 'none', false)).toBe(true);
  });
});

describe('open-in-terminal wiring', () => {
  it('Repository menu launches the external terminal, not the in-app panel', () => {
    const source = require('fs').readFileSync(
      require('path').join(import.meta.dir, '../../apps/desktop/src/features/menu/menuHandler.ts'),
      'utf8',
    );
    const idx = source.indexOf("case 'open-in-terminal':");
    expect(idx).toBeGreaterThan(-1);
    const arm = source.slice(idx, source.indexOf('break;', idx) + 6);
    expect(arm).toContain('openInChosenTerminal');
    expect(arm).not.toContain('toggleTerminal');
  });
});
