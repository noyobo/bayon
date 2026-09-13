import type { AiConfig } from './types';

export type AiReachability = 'unknown' | 'ok' | 'fail';

export function isAiConfigured(ai: AiConfig): boolean {
  if (ai.provider === 'cli') return !!ai.cliAgent;
  if (ai.provider === 'ollama' || ai.provider === 'lmstudio') return !!ai.model;
  return !!ai.apiKey && !!ai.model;
}

export function aiReady(configured: boolean, reachable: AiReachability): boolean {
  return configured && reachable === 'ok';
}

export function aiConfigFingerprint(ai: AiConfig): string {
  return [
    ai.provider,
    ai.apiKey,
    ai.baseUrl ?? '',
    ai.model,
    ai.cliAgent ?? '',
    ai.cliPath ?? '',
  ].join('\0');
}

export function seedAiLastUsedAt(
  reachable: AiReachability,
  lastUsedAt: number | null,
  now: number,
): number | null {
  if (reachable === 'ok' && lastUsedAt == null) return now;
  return lastUsedAt;
}
