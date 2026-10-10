import { expect, it, spyOn } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';
import * as ipc from '../../apps/desktop/src/core/ipc';
import { runsFor } from '../../apps/desktop/src/shared/highlight';
import { useDesktopHighlight } from '../../apps/desktop/src/shared/rustHighlight';

it('paints the current generation when an obsolete listener finishes registering late', async () => {
  const desktop = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
  Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
  let releaseListener!: () => void;
  const stop = spyOn({ stop() {} }, 'stop');
  let registrations = 0;
  const listen = spyOn(ipc, 'listen').mockImplementation(async () => {
    if (++registrations === 1)
      await new Promise<void>((resolve) => {
        releaseListener = resolve;
      });
    return stop;
  });
  // Rust supersedes work by arrival order. Hold parsing until both registrations settle.
  let latestJob = 0;
  const finish: Array<() => void> = [];
  const classify = spyOn(ipc, 'highlightLines').mockImplementation((_token, _generation, lines) => {
    const job = ++latestJob;
    return new Promise((resolve) => {
      finish.push(() =>
        resolve(
          job !== latestJob
            ? { cancelled: true, lines: [] }
            : {
                cancelled: false,
                lines: lines.map(() => [{ start: 0, end: 5, className: 'hljs-keyword' }]),
              },
        ),
      );
    });
  });
  const key = {};
  const lines = [
    { key, text: 'const value = 1;', language: 'typescript', kind: 'context', fresh: true },
  ];
  try {
    const hook = renderHook(({ lines }) => useDesktopHighlight(lines, { from: 0, to: 240 }, [0]), {
      initialProps: { lines: [{ ...lines[0]!, key: {} }] },
    });
    hook.rerender({ lines });
    await act(async () => {});
    await act(async () => {
      releaseListener();
    });
    await act(async () => {
      finish.forEach((resolve) => resolve());
    });
    expect(runsFor(key)?.[0]?.className).toBe('hljs-keyword');
    expect(hook.result.current).toBeGreaterThan(0);
    expect(classify).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
    listen.mockRestore();
    classify.mockRestore();
    if (desktop) Object.defineProperty(window, '__TAURI_INTERNALS__', desktop);
    else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
  }
});
