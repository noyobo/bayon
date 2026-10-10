import { expect, it, spyOn } from 'bun:test';
import * as ipc from '../../apps/desktop/src/core/ipc';
import {
  type HighlightChunk,
  startHighlightJob,
} from '../../apps/desktop/src/shared/highlightClient';

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

it('shares one listener, routes by token/generation and releases it after all views finish', async () => {
  let receive!: (payload: unknown) => void;
  const stop = spyOn({ stop() {} }, 'stop');
  const listen = spyOn(ipc, 'listen').mockImplementation(async (_event, callback) => {
    receive = callback;
    return stop;
  });
  const complete: Array<(value: ipc.HighlightResult) => void> = [];
  const classify = spyOn(ipc, 'highlightLines').mockImplementation(
    () => new Promise((resolve) => complete.push(resolve)),
  );
  const chunks: number[] = [];
  const results: number[] = [];
  const cancels = [1, 2].map((token) =>
    startHighlightJob({
      token,
      generation: 2,
      lines: [],
      onChunk(chunk: HighlightChunk) {
        chunks.push(chunk.token);
      },
      onComplete() {
        results.push(token);
      },
    }),
  );
  try {
    await flush();
    expect(listen).toHaveBeenCalledTimes(1);
    receive({ token: 1, generation: 1, from: 0, lines: [] });
    receive({ token: 2, generation: 2, from: 0, lines: [] });
    expect(chunks).toEqual([2]);
    complete[0]!({ cancelled: false, lines: [] });
    await flush();
    expect(stop).not.toHaveBeenCalled();
    cancels[1]!();
    receive({ token: 2, generation: 2, from: 0, lines: [] });
    complete[1]!({ cancelled: false, lines: [] });
    await flush();
    expect(results).toEqual([1]);
    expect(chunks).toEqual([2]);
    expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    cancels.forEach((cancel) => cancel());
    listen.mockRestore();
    classify.mockRestore();
  }
});

it('uses the final result if native event registration fails and ignores cancelled batches', async () => {
  const listen = spyOn(ipc, 'listen').mockRejectedValue(new Error('unavailable'));
  const classify = spyOn(ipc, 'highlightLines')
    .mockResolvedValueOnce({ cancelled: false, lines: [] })
    .mockResolvedValueOnce({ cancelled: true, lines: [] });
  let completed = 0;
  const first = startHighlightJob({
    token: 3,
    generation: 1,
    lines: [],
    onChunk() {},
    onComplete() {
      completed++;
    },
  });
  try {
    await flush();
    expect(completed).toBe(1);
    const second = startHighlightJob({
      token: 3,
      generation: 2,
      lines: [],
      onComplete() {
        completed++;
      },
    });
    await flush();
    expect(completed).toBe(1);
    second();
  } finally {
    first();
    listen.mockRestore();
    classify.mockRestore();
  }
});
