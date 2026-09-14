import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('StatusBadge', () => {
  it('is a fixed-size circle for A M D R !', () => {
    const src = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/components/StatusBadge.tsx'),
      'utf8',
    );
    expect(src).toContain('size-3.5');
    expect(src).toContain('p-0');
    expect(src).toContain("mark: 'A'");
    expect(src).toContain("mark: 'M'");
    expect(src).toContain("mark: 'D'");
    expect(src).toContain("mark: 'R'");
    expect(src).toContain("mark: '!'");
  });

  it('is what file rows use instead of a free-sized Badge', () => {
    const root = join(import.meta.dir, '../../apps/desktop/src');
    for (const file of [
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
      'features/diff/RangeDiffPanel.tsx',
    ]) {
      const src = readFileSync(join(root, file), 'utf8');
      expect(src).toContain('<FileListRow');
    }
    const row = readFileSync(join(root, 'components/FileListRow.tsx'), 'utf8');
    expect(row).toContain('FILE_ROW_HEIGHT = 28');
    expect(row).toContain('FILE_ROW_STRIDE = FILE_ROW_HEIGHT');
    expect(row).toContain('h-7');
    expect(row).not.toContain('mt-[2px]');
    expect(row).toContain('fileRowActionClass');
    const working = readFileSync(join(root, 'features/commit/WorkingCopyPanel.tsx'), 'utf8');
    expect(working).not.toContain('max-w-[34rem]');
    expect(readFileSync(join(root, 'features/inspector/CommitDetails.tsx'), 'utf8')).not.toContain(
      'max-w-[34rem]',
    );
    expect(
      readFileSync(
        join(import.meta.dir, '../../packages/design-system/src/components/Tooltip.tsx'),
        'utf8',
      ),
    ).toContain('max-w-[min(20rem,calc(100vw-16px))]');
    expect(working).toContain('fileRowActionClass');
    expect(working).toContain('aria-label={`Delete ${file.path}`}');
    expect(working).toContain('action={<span className={fileRowActionClass}>Resolve</span>}');
    expect(working).toContain('actionHint={onDiscard ? `Delete ${file.path}` : undefined}');
    expect(working).toContain('actionHint={`Resolve ${file}`}');
    expect(working).not.toContain('<Trash2 className="size-3 text-danger" />');
    expect(row).toContain('bg-gradient-to-l');
    expect(row).toContain('from-surface');
    expect(row).toContain('bg-surface');
    expect(row).toContain('[overflow-anchor:none]');
    expect(row).toContain('onPointerDown');
    expect(row).toContain('suppressRowFocusScroll');
    expect(row).toContain('control !== event.currentTarget');
    expect(row).not.toContain("Tag === 'button'");
    expect(row).toContain('group-data-[selected-file-row]:bg-surface');
    expect(row).toContain('group-data-[selected-file-row]:opacity-100');
    expect(row).toContain('items-center');
    expect(row).toContain('outline-none');
    expect(row).toContain('right-full');
    expect(row).toContain('actionHint');
    expect(row).toContain('file-row-chevron');
    expect(row).toContain('is-open');
    const css = readFileSync(join(root, 'app/globals.css'), 'utf8');
    expect(css).toMatch(/\.file-row-chevron \{[^}]*overflow: hidden/);
    expect(css).toContain('.file-row-chevron.is-open::before');
    expect(css).toContain('rotate(90deg)');
  });
});
