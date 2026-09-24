import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../apps/desktop/src');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('Working Copy — group by change', () => {
  const wc = read('features/commit/WorkingCopyPanel.tsx');

  it('uses the same Boxes toggle the Inspector does', () => {
    const details = read('features/inspector/CommitDetails.tsx');
    // One control shape across both file lists: a Boxes icon ToggleButton on the
    // shared fileGroup state, same label.
    for (const src of [wc, details]) {
      expect(src).toContain('aria-label="Group files by change"');
      expect(src).toContain('pressed={fileGroup}');
      expect(src).toContain('<Boxes');
      expect(src).toContain('setFileGroup');
    }
  });

  it('renders grouped sections off the shared status source', () => {
    expect(wc).toContain('groupFilesByStatus(changedSides, sideBucket)');
    expect(wc).toContain('<FileStatusGroups');
    expect(wc).toContain('filesInOpenGroups(changedSides, sideBucket, collapsed)');
    const groups = read('components/FileStatusGroups.tsx');
    expect(groups).toContain('<StickyListHeader level="group"');
    expect(groups).toContain('FILE_STATUS_META[group.status].label');
    expect(groups).toContain('aria-expanded={!closed}');
    expect(groups).toContain("if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();");
    // A folded section keeps the row's selection plate and the selected path.
    expect(groups).toContain('bg-list-selected');
    expect(groups).toContain('<FilePathLabel');
    expect(wc).toContain('matchesSelection={(side) => sameWorkingCopySide(selectedFile, side)}');
    const details = read('features/inspector/CommitDetails.tsx');
    expect(details).toContain('matchesSelection={(diff) =>');
    // Only when the flat list is showing — the tree owns its own ordering.
    expect(wc).toContain('const grouped = fileGroup && !fileTree;');
  });

  it('keeps the Inspector arrangement control in one slot after the summary', () => {
    // Group (flat) and Fold (tree) both live in a fixed slot after ChangeSummary,
    // so switching tree/list never flips the control across the summary.
    const details = read('features/inspector/CommitDetails.tsx');
    const summary = details.indexOf('<ChangeSummary files={diffs} />');
    const slot = details.indexOf('w-7 items-center justify-center');
    const fold = details.indexOf('<FileTreeFoldButton');
    const group = details.indexOf('aria-label="Group files by change"');
    expect(summary).toBeGreaterThanOrEqual(0);
    expect(slot).toBeGreaterThan(summary);
    expect(fold).toBeGreaterThan(slot);
    expect(group).toBeGreaterThan(slot);
  });

  it('keeps the persistent buttons put when the mode toggles', () => {
    // Group (flat) and Fold (tree) share one fixed-width slot between the file
    // tools and Discard, so switching mode never nudges the stable buttons.
    const tools = wc.indexOf('<InspectorFileListTools');
    const slot = wc.indexOf('w-7 items-center justify-center');
    const fold = wc.indexOf('<FileTreeFoldButton');
    const group = wc.indexOf('aria-label="Group files by change"');
    const discard = wc.indexOf('aria-label="Discard all changes"');
    expect(tools).toBeGreaterThanOrEqual(0);
    expect(slot).toBeGreaterThan(tools);
    // Both mode controls live inside that one slot, ahead of Discard.
    expect(fold).toBeGreaterThan(slot);
    expect(group).toBeGreaterThan(slot);
    expect(discard).toBeGreaterThan(fold);
    expect(discard).toBeGreaterThan(group);
  });

  it('folds every working-copy kind into a bucket so none vanish when grouped', () => {
    // groupFilesByStatus only knows modified/new/deleted/renamed; untracked and
    // conflicted files would drop out of the list without this mapping.
    expect(wc).toContain("untracked: 'new'");
    expect(wc).toContain("conflicted: 'modified'");
  });

  it('filters the list for paint only; Discard all still targets the full status', () => {
    // Mode axes: path filter is paint, not a discard subset.
    expect(wc).toContain('filterFiles(files, fileStatusPath, fileQuery)');
    expect(wc).toContain('confirmDiscardAllChanges(path)');
    const ops = read('features/repository/operations.ts');
    expect(ops).toContain('const files = useRepo.getState().status?.files ?? [];');
    expect(ops).toContain('const count = useRepo.getState().status?.files.length ?? 0');
    expect(ops).not.toContain('filterFiles');
  });

  it('Enter on a folder toggles inclusion of the files inside it', () => {
    expect(wc).toContain('onFolderPrimary={toggleFolder}');
    expect(wc).toContain('file.path.startsWith(`${folderPath}/`)');
    const tree = read('components/FileTree.tsx');
    expect(tree).toContain(
      "return { op: 'primary', path: row.path, expanded: row.expanded, toggleOnly: key === ' ' }",
    );
    expect(tree).toContain('s.onFolderPrimary(path)');
  });

  it('keeps openConflict on conflicted rows under tree and flat', () => {
    expect(wc).toContain('openConflict(file.path)');
    expect(wc).toContain('openConflict(entry.path)');
    expect(wc).toContain('kind="conflicted"');
    expect(wc).toContain('<FileTree');
  });
});
