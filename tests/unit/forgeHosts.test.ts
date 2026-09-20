import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectOrder } from '../sourceOrder';

const root = join(import.meta.dir, '../..');

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

describe('forge host mapping setting', () => {
  it('persists the map and hands it to the core parser', () => {
    const store = read('apps/desktop/src/features/settings/store.ts');
    expect(store).toContain('forgeHosts: Record<string, ForgeKind>');
    expect(store).toContain("unknownForgeKind: 'gitlab'");
    expect(store).toContain('configureForgeHosts(forgeHosts, unknownForgeKind)');
    // Every writer goes through applyForgeHosts, so core never sees a stale map.
    expect(store).toContain('setForgeHost: (host, kind)');
    expect(store).toContain('removeForgeHost: (host)');
    expect(store).toContain('setUnknownForgeKind: (kind) => set(applyForgeHosts(');
    expect(store).toContain(
      "applyForgeHosts(state?.forgeHosts ?? {}, state?.unknownForgeKind ?? 'gitlab')",
    );
  });

  it('edits the map from Settings → Authentication, next to Accounts', () => {
    const settings = read('apps/desktop/src/features/settings/SettingsDialog.tsx');
    expect(settings).toContain('title="Forge hosts"');
    expect(settings).toContain('useForge.getState().load(true)');
    expect(settings).toContain('aria-label="Host to map"');
    expect(settings).toContain('label="Host"');
    expect(settings).toContain('label="Forge"');
    expect(settings).toContain('aria-label="Add host"');
    expect(settings).toContain('title="Unrecognized hosts"');
    expect(settings).toContain('label="Forge for unrecognized hosts"');
    expect(settings).toContain('label={`Forge for ${mapped}`}');
    expect(settings).toContain('aria-label={`Remove ${mapped}`}');
    expect(settings).toContain('accountKinds.get(mapped) !== mappedKind');
    expectOrder(settings, "visibleSection === 'accounts'", '<AccountsTab />', '<ForgeHostsCard />');
  });
});
