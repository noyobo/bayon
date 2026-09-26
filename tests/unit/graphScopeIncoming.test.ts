import { describe, expect, it } from 'bun:test';
import {
  graphScopeLabel,
  graphScopeModeLabel,
  graphScopeState,
  incomingFor,
  nextPickedScope,
  persistScope,
  scopeFor,
  scopeUsesIncoming,
  useGraphScopes,
} from '../../apps/desktop/src/features/graph/graphScopes';
import { useUi } from '../../apps/desktop/src/features/ui/store';

describe('Graph scope incoming', () => {
  it('copies the old global once per repository and keeps it across All and Current', () => {
    useGraphScopes.setState({ scopes: {}, incoming: {} });
    useUi.getState().setShowIncomingChanges(false);
    expect(incomingFor('/repo-a')).toBe(false);
    useUi.getState().setShowIncomingChanges(true);
    expect(incomingFor('/repo-a')).toBe(false);
    expect(incomingFor('/repo-b')).toBe(true);

    persistScope('/repo-a', { kind: 'all' });
    persistScope('/repo-a', { kind: 'auto' });
    expect(scopeFor('/repo-a')).toEqual({ kind: 'auto' });
    expect(useGraphScopes.getState().incoming['/repo-a']).toBe(false);
    expect(graphScopeState('/repo-a').incoming).toBe(false);
    expect(graphScopeState('/repo-a').label).toBe('Current branch');
  });

  it('returns to Current branch when the last picked ref is cleared', () => {
    expect(nextPickedScope({ kind: 'refs', names: ['topic'] }, 'topic', false)).toEqual({
      kind: 'auto',
    });
    expect(nextPickedScope({ kind: 'all' }, 'topic', true)).toEqual({
      kind: 'refs',
      names: ['topic'],
    });
  });

  it('reloads incoming only for the Current branch walk', () => {
    expect(scopeUsesIncoming({ kind: 'auto' })).toBe(true);
    expect(scopeUsesIncoming({ kind: 'all' })).toBe(false);
    expect(scopeUsesIncoming({ kind: 'refs', names: ['topic'] })).toBe(false);
  });

  it('names All branches, the checked-out branch, and a single picked ref', () => {
    expect(graphScopeLabel({ kind: 'auto' }, 'main')).toBe('main');
    expect(graphScopeModeLabel({ kind: 'auto' }, 'main')).toBe('Current branch');
    expect(graphScopeLabel({ kind: 'all' }, 'main')).toBe('All branches');
    expect(graphScopeLabel({ kind: 'refs', names: ['topic'] }, 'main')).toBe('topic');
    expect(graphScopeLabel({ kind: 'refs', names: ['topic', 'other'] }, 'main')).toBe('2 branches');
  });
});
