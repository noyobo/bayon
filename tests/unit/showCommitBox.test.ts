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
    expect(settings).toContain('onCheckedChange={(v) => settings.setShowCommitBox(v === true)}');
    expect(settings.indexOf('title="Reduce motion"')).toBeLessThan(
      settings.indexOf('title="Commit box"'),
    );
    expect(settings.indexOf('title="Commit box"')).toBeLessThan(
      settings.indexOf("section === 'git'"),
    );

    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain('const showCommitBox = useSettings((s) => s.showCommitBox)');
    expect(working).toContain('showCommitBox || amend || allowEmpty ? (');
    expect(working).not.toContain(
      "showCommitBox || amend || allowEmpty || repo?.state === 'merge'",
    );
    expect(working).toContain("openDialog('commitBox')");
  });

  it('opens a commit box dialog from the command palette', () => {
    const ui = read('apps/desktop/src/features/ui/store.ts');
    expect(ui).toContain("| 'commitBox'");

    const dialog = read('apps/desktop/src/features/commit/CommitBoxDialog.tsx');
    expect(dialog).toContain("dialog === 'commitBox'");
    expect(dialog).toContain('aria-label="Commit summary"');
    expect(dialog).toContain('aria-label="Commit description"');

    const overlays = read('apps/desktop/src/features/repository/RepoOverlays.tsx');
    expect(overlays).toContain("from '@/features/commit/CommitBoxDialog'");
    expect(overlays).toContain('<CommitBoxDialog />');

    const palette = read('apps/desktop/src/components/CommandPalette.tsx');
    expect(palette).toContain('label="Commit box…"');
    expect(palette).toContain("openDialog('commitBox')");
    expect(palette).toContain('focusOrOpenCommitBox');
  });

  it('opens the dialog from WIP / ⌘G when the inline box is hidden', () => {
    const helper = read('apps/desktop/src/features/commit/openCommitBox.ts');
    expect(helper).toContain('showCommitBox');
    expect(helper).toContain("openDialog('commitBox')");
    expect(helper).toContain('focusCommitSummary');

    const wip = read('apps/desktop/src/features/graph/WipRow.tsx');
    expect(wip).toContain('focusOrOpenCommitBox');

    const page = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    expect(page).toContain('focusOrOpenCommitBox()');
  });
});
