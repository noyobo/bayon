import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The revision policy itself is unit-tested in `previewRev.test.ts`. What that
 * cannot see is the wiring: which revision reaches the image protocol, where a
 * deletion is marked, and how an empty pane explains itself. The suite here is
 * deliberately smoke-only, so these are source asserts rather than a new spec.
 */
const read = (rel: string) => readFileSync(join(import.meta.dir, '../..', rel), 'utf8');

const MARKDOWN = 'apps/desktop/src/features/file-view/MarkdownPreview.tsx';
const HTML = 'apps/desktop/src/features/file-view/HtmlPreview.tsx';

describe('preview wiring', () => {
  it('points the image protocol at the revision the document came from', () => {
    expect(read(MARKDOWN)).toContain('ipc.htmlPreviewSetTarget(repoPath, file, next.deletedRev)');
    expect(read(HTML)).toContain('previous ?? previewReadRev(target)');
  });

  it('marks a deleted document in both panes', () => {
    for (const rel of [MARKDOWN, HTML]) {
      expect(read(rel)).toContain('{deletedRev ? <DeletedMark /> : null}');
    }
  });

  it('names why a document is empty instead of painting a blank pane', () => {
    const markdown = read(MARKDOWN);
    expect(markdown).toContain('emptyCopy(reason');
    expect(markdown).toContain("title: 'Not in the working copy'");
    expect(markdown).toContain("title: 'Too large to render'");
    expect(markdown).toContain("title: 'Binary file'");
    expect(markdown).toContain("text.trim() === ''");
  });

  it('reads a range preview at the range end', () => {
    expect(read('apps/desktop/src/features/diff/DiffPanel.tsx')).toContain(
      'oid={target.oid ?? target.toOid}',
    );
  });

  it('keeps the preview out of the boot graph', () => {
    // Both panes stay behind the dock's lazy boundary (ADR-0021).
    const layout = read('apps/desktop/src/features/ui/WorkspaceLayout.tsx');
    expect(layout).toContain("import('@/features/file-view/MarkdownPreview')");
    expect(layout).toContain("import('@/features/file-view/HtmlPreview')");
  });
});
