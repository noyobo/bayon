import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The preview renderers are heavy (react-markdown pulls its own parser), and the
 * workspace layout is on the boot path. Both stay behind a lazy import so the
 * tip frame never parses them. Structure test, not a render test: the rule is
 * about the import graph.
 */
const root = join(import.meta.dir, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

describe('file preview renderers', () => {
  const layout = read('apps/desktop/src/features/ui/WorkspaceLayout.tsx');

  it('loads each renderer lazily, keyed on the preview kind', () => {
    expect(layout).toContain("import('@/features/file-view/MarkdownPreview')");
    expect(layout).toContain("import('@/features/file-view/HtmlPreview')");
    expect(layout).toContain('previewKindFor(dockTarget.path)');
    // No static import of either renderer into the boot graph.
    expect(layout).not.toContain("from '@/features/file-view/MarkdownPreview'");
    expect(layout).not.toContain("from '@/features/file-view/HtmlPreview'");
  });

  it('keeps react-markdown inside the markdown pane', () => {
    const owners = sourceFiles(join(root, 'apps/desktop/src')).filter((path) =>
      readFileSync(path, 'utf8').includes("from 'react-markdown'"),
    );
    expect(owners.map((path) => path.slice(root.length + 1))).toEqual([
      'apps/desktop/src/features/file-view/MarkdownPreview.tsx',
    ]);
  });
});
