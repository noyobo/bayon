import { describe, expect, it } from 'bun:test';
import {
  type AiConfig,
  aiConfigFingerprint,
  aiReady,
  isAiConfigured,
  seedAiLastUsedAt,
} from '@angkorgit/core';

const base = (over: Partial<AiConfig> = {}): AiConfig => ({
  provider: 'openai',
  apiKey: 'sk-test',
  model: 'gpt-4o',
  ...over,
});

describe('isAiConfigured', () => {
  it('needs a CLI agent for cli', () => {
    expect(
      isAiConfigured(base({ provider: 'cli', apiKey: '', model: '', cliAgent: undefined })),
    ).toBe(false);
    expect(
      isAiConfigured(base({ provider: 'cli', apiKey: '', model: '', cliAgent: 'claude' })),
    ).toBe(true);
  });

  it('needs a model for local servers', () => {
    expect(isAiConfigured(base({ provider: 'ollama', apiKey: '', model: '' }))).toBe(false);
    expect(isAiConfigured(base({ provider: 'ollama', apiKey: '', model: 'llama3.1' }))).toBe(true);
    expect(isAiConfigured(base({ provider: 'lmstudio', apiKey: '', model: 'local' }))).toBe(true);
  });

  it('needs key and model for hosted providers', () => {
    expect(isAiConfigured(base({ apiKey: '', model: 'gpt-4o' }))).toBe(false);
    expect(isAiConfigured(base({ apiKey: 'sk', model: '' }))).toBe(false);
    expect(isAiConfigured(base())).toBe(true);
  });
});

describe('aiReady', () => {
  it('is true only when configured and last test was ok', () => {
    expect(aiReady(true, 'ok')).toBe(true);
    expect(aiReady(true, 'fail')).toBe(false);
    expect(aiReady(true, 'unknown')).toBe(false);
    expect(aiReady(false, 'ok')).toBe(false);
  });
});

describe('aiConfigFingerprint', () => {
  it('changes when provider, key, url, model or CLI identity changes', () => {
    const start = aiConfigFingerprint(base());
    expect(aiConfigFingerprint(base({ provider: 'anthropic' }))).not.toBe(start);
    expect(aiConfigFingerprint(base({ apiKey: 'other' }))).not.toBe(start);
    expect(aiConfigFingerprint(base({ baseUrl: 'https://example' }))).not.toBe(start);
    expect(aiConfigFingerprint(base({ model: 'gpt-4.1' }))).not.toBe(start);
    expect(aiConfigFingerprint(base({ provider: 'cli', cliAgent: 'claude' }))).not.toBe(start);
    expect(
      aiConfigFingerprint(
        base({ provider: 'cli', cliAgent: 'claude', cliPath: '/usr/bin/claude' }),
      ),
    ).not.toBe(aiConfigFingerprint(base({ provider: 'cli', cliAgent: 'claude' })));
  });

  it('is stable for the same config', () => {
    expect(aiConfigFingerprint(base())).toBe(aiConfigFingerprint(base()));
  });
});

describe('seedAiLastUsedAt', () => {
  it('writes now on the first ok, leaves an existing stamp alone', () => {
    expect(seedAiLastUsedAt('ok', null, 100)).toBe(100);
    expect(seedAiLastUsedAt('ok', 50, 100)).toBe(50);
    expect(seedAiLastUsedAt('fail', null, 100)).toBeNull();
    expect(seedAiLastUsedAt('unknown', 50, 100)).toBe(50);
  });
});
