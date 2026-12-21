import { describe, expect, it, mock } from 'bun:test';
import { createUpdateSession } from '../../apps/desktop/src/features/updater/session';
import type { UpdateState } from '../../apps/desktop/src/features/updater/state';

function fixture() {
  const states: UpdateState[] = [];
  const session = createUpdateSession((state) => states.push(state));
  const update = {
    version: '27.105.908',
    rawJson: { displayVersion: '27.0105.0908(1234ddff)' },
    download: mock(async () => {}),
    install: mock(async () => {}),
    close: mock(async () => {}),
  };
  const check = mock(async () => update);
  const relaunch = mock(async () => {});
  return { session, states, update, check, relaunch };
}

describe('background updates', () => {
  it('keeps one verified download until an explicit restart', async () => {
    const { session, states, update, check, relaunch } = fixture();
    await Promise.all([session.prepare(check), session.prepare(check), session.restart(relaunch)]);
    await session.prepare(check);
    expect(check).toHaveBeenCalledTimes(1);
    expect(update.download).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toEqual({ phase: 'ready', version: update.rawJson.displayVersion });
    expect(update.install).not.toHaveBeenCalled();
    expect(update.close).not.toHaveBeenCalled();
    expect(relaunch).not.toHaveBeenCalled();
    await Promise.all([session.restart(relaunch), session.restart(relaunch)]);
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(update.close).toHaveBeenCalledTimes(1);
    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  it('never offers a failed download and allows a retry', async () => {
    const { session, states, update, check, relaunch } = fixture();
    update.download.mockRejectedValueOnce(new Error('Invalid signature'));
    await expect(session.prepare(check)).rejects.toThrow('Invalid signature');
    expect(states.map((state) => state.phase)).toEqual(['checking', 'downloading', 'idle']);
    expect(update.close).toHaveBeenCalledTimes(1);
    await session.restart(relaunch);
    expect(update.install).not.toHaveBeenCalled();
    await session.prepare(check);
    expect(states.at(-1)?.phase).toBe('ready');
  });

  it('does not restart after a failed install', async () => {
    const { session, states, update, check, relaunch } = fixture();
    await session.prepare(check);
    update.install.mockRejectedValueOnce(new Error('Cancelled'));
    await expect(session.restart(relaunch)).rejects.toThrow('Cancelled');
    expect(update.close).toHaveBeenCalledTimes(1);
    expect(relaunch).not.toHaveBeenCalled();
    expect(states.at(-1)?.phase).toBe('idle');
  });

  it('retries a failed restart without reinstalling', async () => {
    const { session, states, update, check, relaunch } = fixture();
    await session.prepare(check);
    relaunch.mockRejectedValueOnce(new Error('Restart failed'));
    await expect(session.restart(relaunch)).rejects.toThrow('Restart failed');
    expect(states.at(-1)?.phase).toBe('installed');
    await session.restart(relaunch);
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(relaunch).toHaveBeenCalledTimes(2);
  });
});
