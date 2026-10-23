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
      "visibleSection === 'general'",
      'title="Commit box"',
      "visibleSection === 'git'",
    );

    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain('const showCommitBox = useSettings((s) => s.showCommitBox)');
    expect(working).toContain("from './HeadCommitStrip'");
    expect(working).toContain('undoParent && headCommit?.isHead && !amend');
    expect(working).toContain('mode="last"');
    expect(working).toContain('mode="amending"');
    expect(working).toContain('p-panel');
    expect(working).toContain('gap-panel-gap');
    expect(working).toContain('<WorkingCopyOpBanner path={path} />');

    const tokens = read('packages/design-system/src/tokens/layout.css');
    expect(tokens).toContain('--panel-pad: 0.5rem');
    expect(tokens).toContain('--panel-gap:');
    expect(tokens).toContain('--dialog-gap:');
    expect(tokens).toContain('--dialog-inset:');
    expect(tokens).toContain('--dialog-inset: 0.75rem');
    expect(tokens).toContain('--dialog-gap: 0.375rem');
    expect(tokens).toContain('--dialog-radius:');
    expect(tokens).toContain('--dialog-scrim-a:');
    expect(tokens).toContain('--dialog-w-sm:');
    expect(tokens).toContain('--dialog-w-3xl:');
    const preset = read('packages/design-system/src/theme.css');
    expect(preset).toContain('--spacing-panel: var(--panel-pad)');
    expect(preset).toContain('--spacing-panel-gap: var(--panel-gap)');
    expect(preset).toContain('--spacing-dialog-gap: var(--dialog-gap)');
    expect(preset).toContain('--spacing-dialog-inset: var(--dialog-inset)');
    expect(preset).toContain('--max-width-dialog-sm: var(--dialog-w-sm)');
    expect(preset).toContain('--max-width-dialog: var(--dialog-w-md)');
    expect(preset).toContain('--color-dialog-scrim:');
    expect(preset).toContain('--backdrop-blur-dialog: var(--dialog-blur)');
    const dialog = read('packages/design-system/src/components/Dialog.tsx');
    expect(dialog).toContain('gap-dialog-gap');
    expect(dialog).toContain('p-dialog-inset');
    expect(dialog).toContain('max-w-dialog');
    expect(dialog).toContain('bg-dialog-scrim');
    expect(dialog).toContain('backdrop-blur-dialog');
    expect(dialog).toContain("chrome = 'form'");
    expect(dialog).toContain("chrome === 'custom'");
    expect(dialog).toContain('right-dialog-inset');
    expect(dialog).toContain('top-dialog-inset');
    expect(dialog).toContain('DialogBody');
    expect(dialog).toContain('showClose = false');
    expect(dialog).toContain('Title and close on one row');
    expect(dialog).not.toContain('p-[length:var(--dialog-inset)]');
    expect(dialog).not.toContain('[--dialog-inset:1.5rem]');
    expect(dialog).toContain('Cancel/alternate = tertiary');
    expect(dialog).not.toContain('Cancel / alternate = `ghost`');

    expect(read('apps/desktop/src/components/createPromptStore.ts')).toContain(
      'export function createPromptStore',
    );
    expect(read('apps/desktop/src/components/confirm.tsx')).toContain('createPromptStore');
    expect(read('apps/desktop/src/features/settings/SettingsDialog.tsx')).toContain(
      'chrome="custom"',
    );

    expect(read('apps/desktop/src/features/forge/CreatePrDialog.tsx')).toMatch(
      /DialogFooter[\s\S]*?variant="ghost"[\s\S]*?Cancel/,
    );
    expect(read('apps/desktop/src/features/ai/AiResultDialog.tsx')).not.toContain(
      'variant="outline"',
    );
    expect(read('apps/desktop/src/features/repository/RepoDialogs.tsx')).not.toMatch(
      /variant="secondary" onClick=\{closeDialog\}/,
    );

    const checkbox = read('packages/design-system/src/components/misc.tsx');
    expect(checkbox).toContain('className="checkbox"');

    for (const rel of [
      'apps/desktop/src/components/confirm.tsx',
      'apps/desktop/src/features/repository/CloneDialog.tsx',
      'apps/desktop/src/features/repository/RepoDialogs.tsx',
      'apps/desktop/src/features/forge/CreatePrDialog.tsx',
      'apps/desktop/src/features/commit/CommitBoxDialog.tsx',
    ]) {
      expect(read(rel)).toContain('DialogBody');
    }
    expect(read('apps/desktop/src/features/commit/CommitBoxDialog.tsx')).not.toContain(
      '[--dialog-inset:',
    );

    const strip = read('apps/desktop/src/features/commit/HeadCommitStrip.tsx');
    expect(strip).toContain('Last commit');
    expect(strip).toContain('Amending');
    expect(strip).toContain('aria-label="Undo commit"');
    expect(working).toContain('status === null ? null : showCommitBox ? (');
    // Undo stays painted on a merge/rebase tip but must stay capability-locked.
    expect(working).toContain('undoDisabled={');
    expect(working).toContain("repo?.state === 'merge'");
    expect(working).toContain("repo?.state === 'rebase'");
    const openBox = read('apps/desktop/src/features/commit/openCommitBox.ts');
    expect(openBox).toContain('Undoing a merge commit will apply the changes from the merge');
    expect(openBox).toContain('You have changes in progress. Undoing the merge commit');
    expect(working).not.toContain('Amend…');
    expect(working).not.toContain('Empty commit…');
    expect(working).not.toContain('Abort merge');
    expect(working).toContain('openCommitBox()');
    expect(working).toContain('!showCommitBox && (');
    expect(working).toContain('aria-label="Open commit box"');
    expect(working).toContain('<MessageCirclePlus className="size-3" /> Empty');
    expect(working).toContain('hasConflicts: conflicts.length > 0');
    // Conflicted tree: open box / inline Commit / ⌘Enter must stay capability-locked.
    expect(working).toContain('disabled={conflicts.length > 0}');
    expect(working).toContain('disabled={commitBlocked !== null}');
    expect(working).toContain('commitBlockReason(commitOptions)');
    expect(working).toContain('if (conflicts.length > 0) return;');
  });

  it('opens a commit box dialog from the command palette', () => {
    const ui = read('apps/desktop/src/features/ui/store.ts');
    expect(ui).toContain("| 'commitBox'");

    const dialog = read('apps/desktop/src/features/commit/CommitBoxDialog.tsx');
    expect(dialog).toContain("dialog === 'commitBox'");
    expect(dialog).toContain('aria-label="Commit summary"');
    expect(dialog).toContain('aria-label="Commit description"');
    expect(dialog).toContain('mode="amending"');
    expect(dialog).not.toContain('mode="last"');
    expect(dialog).not.toContain('showUndo');
    expect(dialog).not.toContain('undoLastLocalCommit');
    // Dialog submit shares the conflict lock with the Working Copy strip.
    expect(dialog).toContain('conflicts.length === 0');
    expect(dialog).not.toContain("event.key === 'Enter' && canSubmit");
    expect(dialog).toContain("if ((event.metaKey || event.ctrlKey) && event.key === 'Enter')");

    const overlays = read('apps/desktop/src/features/repository/RepoOverlays.tsx');
    expect(overlays).toContain("from '@/features/commit/CommitBoxDialog'");
    expect(overlays).toContain('<CommitBoxDialog />');

    const palette = read('apps/desktop/src/components/CommandPalette.tsx');
    expect(palette).toContain('label="Commit box…"');
    expect(palette).toContain('focusOrOpenCommitBox');
  });

  it('explains missing choices before changing a draft or submitting from either commit box', () => {
    for (const name of ['WorkingCopyPanel', 'CommitBoxDialog']) {
      const source = read(`apps/desktop/src/features/commit/${name}.tsx`);
      const submit = source.slice(source.indexOf('const commit = async () =>'));
      expectOrder(
        submit,
        'if (conflicts.length > 0) return;',
        'if (commitNeedsSelection(',
        "toast.info('Select some changes first');",
        'if (!summary.trim() && !amend) return;',
      );
      expect(submit).toMatch(/toast\.info\('Select some changes first'\);\s+return;/);
    }
    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain('commitShortcut.current = () => void commit();');
    expectOrder(
      working,
      'const selectionFiles = commitSelectionFiles(choices, files, missing);',
      'const allStaged = files.filter(',
      'const stagedFiles = sortFilesByPath(allStaged, fileStatusPath);',
      'stagedCount: stagedFiles.length',
      'filterFiles(files, fileStatusPath, fileQuery)',
    );
  });

  it('opens the dialog from WIP / ⌘G when the inline box is hidden', () => {
    const helper = read('apps/desktop/src/features/commit/openCommitBox.ts');
    expect(helper).toContain('showCommitBox');
    expect(helper).toContain("openDialog('commitBox')");
    expect(helper).toContain('focusCommitSummary');
    expect(helper).toContain('undoLastLocalCommit');
    expect(helper).toContain('confirmDialog');
    expect(helper).toContain('You have changes in progress');
    expect(helper).toContain("confirmLabel: 'Continue'");
    expect(helper).toContain('setDraft');
    expect(helper).not.toContain('show || amend');

    const page = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    expect(page).toContain('focusOrOpenCommitBox()');
  });
});
