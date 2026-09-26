import { type GraphScope, normalizeGraphScope } from '@bayon/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

/** Default Graph walk: current branch + upstream + base. */
export const AUTO_SCOPE: GraphScope = { kind: 'auto' };

interface GraphScopeState {
  scopes: Record<string, GraphScope>;
  /** Per repository. Missing means the old global checkbox has not been copied yet. */
  incoming: Record<string, boolean>;
  setScope: (path: string, scope: GraphScope) => void;
  setIncoming: (path: string, incoming: boolean) => void;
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
      incoming: {},
      setScope: (path, scope) => set((s) => ({ scopes: { ...s.scopes, [path]: scope } })),
      setIncoming: (path, incoming) =>
        set((s) => ({ incoming: { ...s.incoming, [path]: incoming } })),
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
          incoming: saved.incoming ?? {},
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

/** First read of a repository copies the old global checkbox once. */
export function incomingFor(path: string): boolean {
  const saved = useGraphScopes.getState().incoming[path];
  if (typeof saved === 'boolean') return saved;
  const copied = useUi.getState().showIncomingChanges;
  useGraphScopes.getState().setIncoming(path, copied);
  return copied;
}

export function persistIncoming(path: string, incoming: boolean): void {
  useGraphScopes.getState().setIncoming(path, incoming);
}

/** Chip and empty-state text. Current branch uses the checked-out name. */
export function graphScopeLabel(scope: GraphScope, headBranch: string | null): string {
  if (scope.kind === 'all') return 'All branches';
  if (scope.kind === 'refs') {
    return scope.names.length === 1 ? scope.names[0]! : `${scope.names.length} branches`;
  }
  return headBranch ?? 'HEAD';
}

/** Menu title. Current branch stays "Current branch" even when HEAD has a name. */
export function graphScopeModeLabel(scope: GraphScope, headBranch: string | null): string {
  if (scope.kind === 'auto') return 'Current branch';
  return graphScopeLabel(scope, headBranch);
}

export function graphScopeState(path: string): {
  scope: GraphScope;
  incoming: boolean;
  label: string;
} {
  const scope = scopeFor(path);
  const head = useRepo.getState().repo?.headBranch ?? null;
  return {
    scope,
    incoming: incomingFor(path),
    label: graphScopeModeLabel(scope, head),
  };
}

/** Checking the last picked branch returns to Current branch. */
export function nextPickedScope(scope: GraphScope, name: string, checked: boolean): GraphScope {
  const picked = scope.kind === 'refs' ? scope.names : [];
  const names = checked
    ? picked.includes(name)
      ? picked
      : [...picked, name]
    : picked.filter((item) => item !== name);
  return names.length === 0 ? AUTO_SCOPE : { kind: 'refs', names };
}

/** Incoming changes the Current branch walk only. */
export function scopeUsesIncoming(scope: GraphScope): boolean {
  return scope.kind === 'auto';
}
