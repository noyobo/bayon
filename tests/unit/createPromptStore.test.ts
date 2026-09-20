import { describe, expect, it } from 'bun:test';
import {
  createPromptStore,
  usePromptHost,
} from '../../apps/desktop/src/components/createPromptStore';

describe('createPromptStore', () => {
  it('asks, settles, and supersedes an in-flight request', async () => {
    const store = createPromptStore<{ id: number }, string | null>(null);
    const first = store.getState().ask({ id: 1 });
    const second = store.getState().ask({ id: 2 });
    expect(await first).toBeNull();
    store.getState().settle('ok');
    expect(await second).toBe('ok');
    expect(store.getState().request).toBeNull();
  });

  it('exports usePromptHost for Host dismiss wiring', () => {
    expect(typeof usePromptHost).toBe('function');
  });
});
