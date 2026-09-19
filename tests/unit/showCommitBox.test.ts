import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

describe('showCommitBox setting', () => {
  it('persists in settings and gates the Working Copy commit panel', () => {
    const store = read('apps/desktop/src/features/settings/store.ts');
    expect(store).toContain('showCommitBox: boolean');
    expect(store).toContain('showCommitBox: true');
    expect(store).toContain('setShowCommitBox: (showCommitBox) => set({ showCommitBox })');

    const settings = read('apps/desktop/src/features/settings/SettingsDialog.tsx');
    expect(settings).toContain('title="Commit box"');
    expect(settings).toContain('checked={settings.showCommitBox}');
    expect(settings).toContain('onCheckedChange={settings.setShowCommitBox}');

    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain('const showCommitBox = useSettings((s) => s.showCommitBox)');
    expect(working).toContain('showCommitBox ||');
    expect(working).toContain('amend ||');
    expect(working).toContain('allowEmpty ||');
    expect(working).toContain("repo?.state === 'merge'");
  });
});
