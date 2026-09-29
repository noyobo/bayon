import { describe, expect, it } from 'bun:test';
import { reconnectForm } from '../../apps/desktop/src/features/settings/accounts';

describe('reconnectForm', () => {
  it('locks provider, host, and a known username when reconnecting', () => {
    const form = reconnectForm({ username: 'ada', host: 'code.example.com' }, 2);
    expect(form.title).toBe('Reconnect ada @ code.example.com');
    expect(form.lockIdentity).toBe(true);
    expect(form.lockUsername).toBe(true);
    expect(form.submit).toBe('Reconnect');
    expect(form.connected).toBe('Reconnected');
  });

  it('leaves username editable when the account has none yet', () => {
    const form = reconnectForm({ username: '  ', host: 'github.com' }, 1);
    expect(form.lockIdentity).toBe(true);
    expect(form.lockUsername).toBe(false);
  });

  it('keeps add-account fields open', () => {
    expect(reconnectForm(null, 0).title).toBe('Connect your first account');
    expect(reconnectForm(null, 2)).toMatchObject({
      title: 'Add account',
      lockIdentity: false,
      lockUsername: false,
      submit: 'Connect',
      connected: 'Connected',
    });
  });
});
