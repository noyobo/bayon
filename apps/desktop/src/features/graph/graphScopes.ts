import { type GraphScope, normalizeGraphScope } from '@bayon/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Default Graph walk: current branch + upstream + base. */
export const AUTO_SCOPE: GraphScope = { kind: 'auto' };

interface GraphScopeState {
  scopes: Record<string, GraphScope>;
  setScope: (path: string, scope: GraphScope) => void;
}

function migrateFromUiPersist(): Record<string, GraphScope> {
  try {
    const raw = localStorage.getItem('angkorgit-ui');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { state?: { graphScopes?: Record<string, GraphScope> } };
    const scopes = parsed.state?.graphScopes;
    return scopes && typeof scopes === 'object' ? scopes : {};
  } catch {
    return {};
  }
}

/**
 * Graph scope is one fact (ADR path per repository). Persist lives behind this
 * module — callers must not read `useUi.graphScopes`.
 */
export const useGraphScopes = create<GraphScopeState>()(
  persist(
    (set) => ({
      scopes: {},
      setScope: (path, scope) => set((s) => ({ scopes: { ...s.scopes, [path]: scope } })),
    }),
    {
      name: 'bayon-graph-scopes',
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<GraphScopeState>;
        const scopes =
          saved.scopes && Object.keys(saved.scopes).length > 0
            ? saved.scopes
            : migrateFromUiPersist();
        return {
          ...current,
          ...saved,
          scopes,
        };
      },
    },
  ),
);

export function scopeFor(path: string): GraphScope {
  return normalizeGraphScope(useGraphScopes.getState().scopes[path] ?? AUTO_SCOPE);
}

export function persistScope(path: string, scope: GraphScope): void {
  useGraphScopes.getState().setScope(path, scope);
}
