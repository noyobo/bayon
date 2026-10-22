import { describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { demoTerminalInput } from '../../apps/desktop/src/core/demo';
import { editCommandForTarget } from '../../apps/desktop/src/features/diff/interaction/selectAllKey';
import { type Shortcut, useShortcuts } from '../../apps/desktop/src/shared/useShortcuts';

function Shortcuts({ shortcuts }: { shortcuts: Shortcut[] }) {
  useShortcuts(shortcuts);
  return (
    <>
      <div className="xterm">
        <textarea aria-label="Terminal input" />
      </div>
      <input aria-label="Ordinary input" />
    </>
  );
}

describe('terminal keyboard ownership', () => {
  it('leaves Escape and repository Control shortcuts unclaimed while allowing the explicit terminal toggle', () => {
    const close = mock(() => {});
    const push = mock(() => {});
    const toggle = mock(() => {});
    try {
      const view = render(
        <Shortcuts
          shortcuts={[
            { combo: 'escape', handler: close },
            { combo: 'ctrl+p', handler: push },
            { combo: 'ctrl+`', handler: toggle, allowInTerminal: true },
          ]}
        />,
      );
      const input = view.getByLabelText('Terminal input');
      expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(true);
      expect(fireEvent.keyDown(input, { key: 'p', ctrlKey: true })).toBe(true);
      fireEvent.keyDown(input, { key: '`', ctrlKey: true });
      expect(close).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
      expect(toggle).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(view.getByLabelText('Ordinary input'), { key: 'p', ctrlKey: true });
      expect(push).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
    }
  });

  it('routes Control edit letters to xterm while preserving native Command editing and ordinary field copy', () => {
    try {
      const view = render(<Shortcuts shortcuts={[]} />);
      const input = view.getByLabelText('Terminal input');
      const ctrl = { key: 'c', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
      for (const key of ['c', 'a', 'z', 'x', 'v']) {
        expect(editCommandForTarget({ ...ctrl, key }, input)).toBeNull();
      }
      expect(editCommandForTarget({ ...ctrl, ctrlKey: false, metaKey: true }, input)).toBe('copy');
      expect(editCommandForTarget(ctrl, view.getByLabelText('Ordinary input'))).toBe('copy');
    } finally {
      cleanup();
    }
  });

  it('does not dismiss the workspace behind an application overlay', () => {
    const closeWorkspace = mock(() => {});
    try {
      const view = render(<Shortcuts shortcuts={[{ combo: 'escape', handler: closeWorkspace }]} />);
      const overlay = document.createElement('div');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('data-state', 'open');
      view.container.append(overlay);
      fireEvent.keyDown(overlay, { key: 'Escape' });
      expect(closeWorkspace).not.toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });

  it('keeps the demo agent alive after Escape and returns to the shell after Ctrl+C', () => {
    const started = demoTerminalInput({ line: 'agent-demo', agent: false }, '\r');
    expect(started.state.agent).toBe(true);
    const cancelled = demoTerminalInput(started.state, '\x1b');
    expect(cancelled.state.agent).toBe(true);
    expect(cancelled.output).toContain('request cancelled');
    const stopped = demoTerminalInput(cancelled.state, '\x03');
    expect(stopped.state).toEqual({ line: '', agent: false });
    expect(stopped.output).toBe('^C\r\n$ ');
  });
});
