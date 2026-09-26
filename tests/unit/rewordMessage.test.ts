import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('edit commit message via Commit box (#144)', () => {
  it('exposes commit_reword through the engine and IPC', () => {
    expect(read('apps/desktop/src-tauri/src/core/commit.rs')).toContain('pub fn reword(');
    expect(read('apps/desktop/src-tauri/src/commands.rs')).toContain('pub async fn commit_reword');
    expect(read('apps/desktop/src/core/ipc.ts')).toContain("invoke('commit_reword'");
    expect(read('apps/desktop/src/core/demo.ts')).toContain('export function demoReword');
  });

  it('opens the Commit box dialog for reword from Inspector and Graph', () => {
    expect(read('apps/desktop/src/features/commit/openCommitBox.ts')).toContain(
      'export function openRewordCommitBox',
    );
    expect(read('apps/desktop/src/features/commit/store.ts')).toContain('reword: RewordSession');
    const box = read('apps/desktop/src/features/commit/CommitBoxDialog.tsx');
    expect(box).toContain("DialogTitle>{reword ? 'Edit message'");
    expect(box).toContain('ipc.reword(path, reword.oid, message)');
    expect(box).toContain('Save message');

    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    expect(details).toContain('openRewordCommitBox');
    expect(details).not.toContain('data-message-editor');
    expect(details).toContain('onClick={openReword}');
    expect(details).not.toContain('onDoubleClick={openReword}');

    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    expect(graph).toContain('Edit commit message…');
    expect(graph).toContain('openRewordCommitBox(');
  });

  it('does not record reword on an app undo stack', () => {
    const box = read('apps/desktop/src/features/commit/CommitBoxDialog.tsx');
    expect(box).toContain('ipc.reword(path, reword.oid, message)');
    expect(box).not.toContain('useUndo');
  });

  it('closes the Commit box before awaiting refresh after a successful reword', () => {
    const box = read('apps/desktop/src/features/commit/CommitBoxDialog.tsx');
    const toastAt = box.indexOf("toast.success('Commit message updated')");
    expect(toastAt).toBeGreaterThan(-1);
    const closeAt = box.indexOf('closeDialog()', toastAt);
    const refreshAt = box.indexOf('await refresh()', toastAt);
    expect(closeAt).toBeGreaterThan(toastAt);
    expect(refreshAt).toBeGreaterThan(closeAt);
  });
});
