import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectOrder } from '../sourceOrder';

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
    expectOrder(
      settings,
      'title="Reduce motion"',
      'title="Commit box"',
      "visibleSection === 'git'",
    );

    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain('const showCommitBox = useSettings((s) => s.showCommitBox)');
    expect(working).toContain('undoParent && headCommit?.isHead && !amend');
    expect(working).toContain('Last commit');
    expect(working).toContain('amend && headCommit?.isHead');
    expect(working).toContain('Amending');
    expect(working).toContain('aria-label="Undo commit"');
    expect(working).toContain('<WorkingCopyOpBanner path={path} />');
    expect(working).toContain('status === null ? null : showCommitBox ? (');
    expect(working).not.toContain('Amend…');
    expect(working).not.toContain('Empty commit…');
    expect(working).not.toContain('Abort merge');
    expect(working).toContain('openCommitBox()');
    expect(working).toContain('!showCommitBox && (');
    expect(working).toContain('aria-label="Open commit box"');
    expect(working).toContain('<MessageCirclePlus className="size-3" /> Empty');
    expect(working).toContain('hasConflicts: conflicts.length > 0');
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
    expect(helper).toContain('undoLastLocalCommit');
    expect(helper).toContain('setDraft');
    expect(helper).not.toContain('show || amend');

    const wip = read('apps/desktop/src/features/graph/WipRow.tsx');
    expect(wip).toContain('focusOrOpenCommitBox');

    const page = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    expect(page).toContain('focusOrOpenCommitBox()');
  });
});
