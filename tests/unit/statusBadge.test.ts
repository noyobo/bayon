import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusBadge } from '../../apps/desktop/src/components/StatusBadge';

describe('StatusBadge', () => {
  it('is a fixed-size bare mark for A M D R !', () => {
    const badges = ['new', 'modified', 'deleted', 'renamed', 'conflicted'].map((kind) =>
      renderToStaticMarkup(createElement(StatusBadge, { kind })),
    );
    expect(badges.every((badge) => badge.includes('size-3.5') && badge.includes('font-mono'))).toBe(
      true,
    );
    // Desktop / GitLab / Cursor all draw the letter alone — no pill plate behind it.
    expect(badges.some((badge) => badge.includes('rounded-pill') || badge.includes('border'))).toBe(
      false,
    );
    expect(badges.map((badge) => badge.match(/>([^<>])<\//)?.[1])).toEqual([
      'A',
      'M',
      'D',
      'R',
      '!',
    ]);
  });

  it('colors marks by status, never with the accent (text-primary)', () => {
    // A / M / D / R / T / ! are state, not brand — swapping the accent must
    // not repaint them. Status tokens stay fixed; they do not follow --accent.
    const kinds = ['new', 'modified', 'deleted', 'renamed', 'typechange', 'conflicted'];
    for (const kind of kinds) {
      expect(renderToStaticMarkup(createElement(StatusBadge, { kind }))).not.toContain(
        'text-primary',
      );
    }
    // Modified is the one that used to ride the accent — pin it to the fixed amber.
    expect(renderToStaticMarkup(createElement(StatusBadge, { kind: 'modified' }))).toContain(
      'text-warning',
    );
  });

  it('marks every FileStatusKind the engine can report', () => {
    const types = readFileSync(
      join(import.meta.dir, '../../packages/core/src/git/types.ts'),
      'utf8',
    );
    const kinds = (types.match(/export type FileStatusKind =([^;]+);/)?.[1] ?? '').match(
      /'([a-z]+)'/g,
    );
    expect(kinds?.length).toBeGreaterThan(6);
    const unmarked = (kinds ?? [])
      .map((quoted) => quoted.slice(1, -1))
      .filter((kind) => renderToStaticMarkup(createElement(StatusBadge, { kind })) === '');
    expect(unmarked).toEqual([]);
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
    // The mark rides the right edge, after the path and the +/- counts.
    expect(row.indexOf('<FilePathLabel')).toBeLessThan(row.indexOf('<StatusBadge'));
    expect(row.indexOf('{trailing}')).toBeLessThan(row.indexOf('<StatusBadge'));
    expect(row).toContain('FILE_ROW_HEIGHT = 28');
    expect(row).toContain('FILE_ROW_STRIDE = FILE_ROW_HEIGHT');
    expect(row).toContain('h-[var(--list-height)]');
    expect(row).not.toContain('mt-[2px]');
    expect(row).toContain('fileRowActionClass');
    expect(row).toContain('compactDangerActionClass');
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
    expect(working).toContain('action={<span className={fileRowActionClass}>Resolve</span>}');
    expect(working).toContain('<PathTipLabel path={file.path} kind="conflicted" />');
    expect(working).toContain('<span>Resolve</span>');
    expect(working).not.toContain('onDiscard=');
    expect(working).toContain('Discard changes…');
    expect(working).toContain('Discard ${menuTargets.length} files…');
    expect(working).not.toContain('Delete file');
    expect(working).not.toContain('<Trash2 className="size-3 text-danger" />');
    expect(row).toContain('bg-gradient-to-l');
    expect(row).toContain('from-surface');
    expect(row).toContain('from-[40%]');
    expect(row).toContain('-left-12');
    expect(row).not.toContain('suppressRowFocusScroll');
    expect(row).not.toContain('FileRowChevron');
    expect(row).not.toContain('event.preventDefault()');
    expect(row).toContain("Tag === 'button'");
    expect(row).toContain('group-data-[selected-file-row]:from-surface');
    expect(row).toContain('group-data-[selected-file-row]:opacity-100');
    expect(row).toContain('items-center');
    expect(row).toContain('outline-none');
    expect(row).toContain('actionHint');
    const css = readFileSync(join(root, 'app/globals.css'), 'utf8');
    expect(css).not.toContain('file-row-chevron');
    expect(css).not.toContain('rotate(90deg)');
  });
});
