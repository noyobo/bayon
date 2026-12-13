import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { truncateFilename, truncateMiddle } from '@bayon/core';

const desktop = join(import.meta.dir, '../../apps/desktop/src');

describe('truncateMiddle', () => {
  it('leaves short strings alone and middle-ellipses long ones', () => {
    expect(truncateMiddle('abcdef', 10)).toBe('abcdef');
    expect(truncateMiddle('abcdefghij', 7)).toBe('ab...ij');
    expect(truncateMiddle('apps/desktop/src/components/', 16)).toBe('apps/de...nents/');
  });

  it('handles tiny budgets without throwing', () => {
    expect(truncateMiddle('abcdef', 0)).toBe('');
    expect(truncateMiddle('abcdef', 3)).toBe('abc');
  });
});

describe('truncateFilename (#87)', () => {
  it('keeps the extension at the end while ellipsizing the stem', () => {
    expect(truncateFilename('VeryLongComponentName.tsx', 18)).toBe('VeryLongComp...tsx');
    expect(truncateFilename('short.ts', 20)).toBe('short.ts');
    expect(truncateFilename('archive.tar.gz', 12)).toBe('archive...gz');
  });

  it('falls back to middle-ellipsis without a usable extension', () => {
    expect(truncateFilename('LICENSE', 5)).toBe('L...E');
    expect(truncateFilename('.gitignore', 8)).toBe('.gi...re');
  });

  it('handles tiny budgets without throwing', () => {
    expect(truncateFilename('file.tsx', 0)).toBe('');
    expect(truncateFilename('file.tsx', 4)).toBe('.tsx');
    expect(truncateFilename('file.tsx', 6)).toBe('...tsx');
    expect(truncateFilename('file.tsx', 7)).toBe('f...tsx');
  });
});

describe('FilePathLabel (#80)', () => {
  it('exposes the full path to AT and hides the truncated visual', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('truncateMiddle');
    expect(label).toContain('truncateFilename');
    expect(label).toContain('text-faint');
    expect(label).toContain('dirname(path)');
    expect(label).toContain('forwardRef');
    expect(label).toContain('sr-only');
    expect(label).toContain('aria-hidden');
    expect(label).not.toContain('title={path}');

    const row = readFileSync(join(desktop, 'components/FileListRow.tsx'), 'utf8');
    expect(row).toContain('aria-label={path}');
    expect(row).toContain('FilePathLabel');

    const menu = readFileSync(join(desktop, 'components/FileMenuLabel.tsx'), 'utf8');
    expect(menu).toContain('export function FileLabel');
    expect(menu).toContain('FilePathLabel');
    expect(menu).not.toContain('scrollLeft');

    for (const rel of [
      'features/file-view/FileViewIdentity.tsx',
      'features/blame/BlamePanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
    ]) {
      const src = readFileSync(join(desktop, rel), 'utf8');
      expect(
        src.includes('<FileLabel') ||
          src.includes('<FileViewIdentity') ||
          src.includes('<FileViewHeader'),
      ).toBe(true);
      expect(src).toContain('Hint');
    }
    expect(readFileSync(join(desktop, 'features/repository/RepoDialogs.tsx'), 'utf8')).toContain(
      'FilePathLabel',
    );
  });

  it('keeps basename visible when the directory must shrink (#86)', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    // Directory flex item must accept shrink; otherwise overflow clips the name.
    expect(label).toMatch(/min-w-0 overflow-hidden text-faint/);
    expect(label).toContain('shrink-0 text-foreground');
    // WebKit often returns "" for the font shorthand — measure with faces.
    expect(label).toContain('probe.style.fontFamily');
    expect(label).not.toContain('probe.style.font =');

    // PathTip defaults w-full/min-w-0 so FilePathLabel can ellipsize (#86).
    const tip = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(tip).toContain('export function PathTip');
    expect(tip).toContain("triggerClassName = 'min-w-0 w-full'");
    expect(tip).toContain("side = 'right'");

    const wc = readFileSync(join(desktop, 'features/commit/WorkingCopyPanel.tsx'), 'utf8');
    expect(wc).toContain('<PathTip path={file.path} kind={file.unstaged ?? file.staged}>');

    const row = readFileSync(join(desktop, 'components/FileListRow.tsx'), 'utf8');
    expect(row).toMatch(/w-full min-w-0/);
  });

  it('ellipsizes overlong basenames while keeping the extension (#87)', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('truncateFilename');
    expect(label).toContain('fitName');
    expect(label).toContain('Basename alone overflows');
  });

  it('path Hint tips never wrap mid-filename', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('export function PathTipLabel');
    expect(label).toContain('export function PathTip');
    expect(label).toContain('export const pathTipClassName');
    expect(label).toContain('FileTypeIcon');
    expect(label).toContain('StatusBadge');
    expect(label).toContain('flex flex-col gap-0.5');
    expect(label).toContain('text-faint');
    expect(label).toContain('whitespace-nowrap');
    expect(label).toContain('\\u200B');
    expect(label).toContain('max-w-[min(36rem,calc(100vw-16px))]');

    const wc = readFileSync(join(desktop, 'features/commit/WorkingCopyPanel.tsx'), 'utf8');
    expect(wc).toContain('kind={file.unstaged ?? file.staged}');
    expect(wc).toContain('kind="conflicted"');

    for (const rel of [
      'features/commit/WorkingCopyPanel.tsx',
      'features/file-view/FileViewHeader.tsx',
      'features/diff/RangeDiffPanel.tsx',
      'features/blame/BlamePanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
      'features/history/FileHistoryPanel.tsx',
      'features/inspector/CommitDetails.tsx',
      'features/repository/RepoDialogs.tsx',
    ]) {
      const src = readFileSync(join(desktop, rel), 'utf8');
      expect(
        src.includes('PathTip') ||
          src.includes('<FileViewIdentity') ||
          src.includes('<FileViewHeader'),
      ).toBe(true);
      // Leading space, so a legitimate `aria-label={file.path}` is not read as a Hint label.
      expect(src).not.toMatch(/\slabel=\{(?:file|target|diff)\.path\}/);
      expect(src).not.toMatch(/\slabel=\{file\}/);
    }
    expect(readFileSync(join(desktop, 'features/diff/RangeDiffPanel.tsx'), 'utf8')).not.toContain(
      'title={diff.path}',
    );
  });

  it('Range Diff sorts by path like other file lists', () => {
    expect(readFileSync(join(desktop, 'features/diff/RangeDiffPanel.tsx'), 'utf8')).toContain(
      'sortFilesByPath',
    );
  });
});
