import { type AiProvider, aiReady, createAiProvider, isAiConfigured } from '@angkorgit/core';
import { ipc } from '@/core/ipc';
import { useSettings } from '@/features/settings/store';

export function getAiProvider(): AiProvider {
  const { ai } = useSettings.getState();
  return createAiProvider(
    {
      ...ai,
      baseUrl: ai.baseUrl || undefined,
    },
    (request) => ipc.httpRequest(request),
    (request) => ipc.aiCliRun(request),
  );
}

export function useAiReady(): boolean {
  return useSettings((s) => aiReady(isAiConfigured(s.ai), s.aiReachable));
}
