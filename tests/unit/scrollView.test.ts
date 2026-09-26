import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scrollInsetClass } from '../../apps/desktop/src/components/ScrollView';
import { expectOrder } from '../sourceOrder';

describe('scrollInsetClass', () => {
  it('breathes on both edges by default', () => {
    expect(scrollInsetClass()).toBe('pt-2 pb-2 scroll-pt-2 scroll-pb-2');
    expect(scrollInsetClass(false)).toBe('pt-2 pb-2 scroll-pt-2 scroll-pb-2');
  });

  it('drops the top inset when a header already fills the top edge', () => {
    // No pt/scroll-pt: a sticky header (or external bar) owns the top.
    expect(scrollInsetClass(true)).toBe('pb-2 scroll-pb-2');
  });
});

describe('ScrollView edge fade', () => {
  const src = readFileSync(
    join(__dirname, '../../apps/desktop/src/components/ScrollView.tsx'),
    'utf8',
  );

  it('masks the top/bottom edges, on by default', () => {
    expect(src).toContain('fade = true');
    expect(src).toContain('el.style.maskImage = mask');
    expect(src).toContain('el.style.webkitMaskImage = mask');
    expect(src).toContain('linear-gradient(to bottom,');
    expect(src).toContain('var(--scroll-fade)');
  });

  it('lets each edge go crisp once you reach it', () => {
    expect(src).toContain('const atTop = el.scrollTop <= 0');
    expect(src).toContain('el.scrollTop + el.clientHeight >= el.scrollHeight - 1');
    expect(src).toContain('rgba(0,0,0,${atTop ? 1 : 0}) 0');
    expect(src).toContain('rgba(0,0,0,${atBottom ? 1 : 0}) 100%');
  });

  it('recomputes without re-rendering the virtualized list', () => {
    // DOM-written mask (no setState) + scroll + resize triggers.
    expect(src).toContain("addEventListener('scroll', paint");
    expect(src).toContain('new ResizeObserver(paint)');
    expect(src).not.toContain('useState');
  });

  it('clears the mask when fade is off', () => {
    expect(src).toContain("el.style.maskImage = ''");
  });
});

describe('scroll lists route through ScrollView', () => {
  const read = (rel: string) =>
    readFileSync(join(__dirname, '../../apps/desktop/src', rel), 'utf8');

  it('CommitDetails file list: ScrollView, topFlush only when grouped, no local overflow on the list', () => {
    const src = read('features/inspector/CommitDetails.tsx');
    expect(src).toContain('<ScrollView');
    expect(src).toContain('topFlush={grouped}');
    // The list div no longer sets its own scroll/inset — ScrollView owns it.
    expect(src).not.toContain("'h-full overflow-y-auto rounded-md px-2 pb-2 outline-none'");
  });

  it('WorkingCopyPanel: Changes bar sits before the list tab stop', () => {
    const src = read('features/commit/WorkingCopyPanel.tsx');
    expect(src).toContain('<ScrollView');
    expect(src).toContain('topFlush={grouped}');
    expectOrder(src, '<StickyListHeader', 'aria-label="Changed files"');
    expect(src).not.toContain('stickyListScrollPt(grouped)');
    expect(src).not.toContain("'min-h-0 flex-1 overflow-y-auto px-2 pb-2 outline-none'");
    const open = src.slice(
      src.indexOf('<ScrollView'),
      src.indexOf('>', src.indexOf('<ScrollView')) + 1,
    );
    expect(open).toContain('tabIndex={-1}');
    expect(open).not.toContain('aria-label="Changed files"');
    const banner = src.slice(src.lastIndexOf('<WorkingCopyOpBanner'));
    expect(banner.indexOf('aria-label="Changed files"')).toBeGreaterThan(0);
    const shell = banner.slice(
      banner.indexOf('aria-label="Changed files"') - 80,
      banner.indexOf('aria-label="Changed files"'),
    );
    expect(shell).toContain('tabIndex={-1}');
  });

  it('branch, repo, and author pickers scroll through ScrollView', () => {
    for (const rel of ['components/SwitchBranchPanel.tsx', 'components/SwitchRepositoryMenu.tsx']) {
      const src = read(rel);
      expect(src).toContain('<ScrollView topFlush className="max-h-72">');
      expect(src).not.toContain('overflow-y-auto p-[var(--menu-pad)]');
    }
    const author = read('features/graph/GraphFindBar.tsx');
    expect(author).toContain('<ScrollView className="max-h-72">');
    expect(author).not.toContain('max-h-72 overflow-y-auto');
  });

  it('CommitGraph: ScrollView topFlush (external column-header bar), keeps scroll-pt-9', () => {
    const src = read('features/graph/CommitGraph.tsx');
    expect(src).toContain('<ScrollView');
    expect(src).toContain('topFlush');
    expect(src).toContain('scroll-pt-9 outline-none');
    expect(src).toContain('graph-scroll');
    expect(src).not.toContain('relative min-h-0 flex-1 overflow-y-auto scroll-pt-9 outline-none');
  });
});

describe('scrollbars follow the accent', () => {
  it('tints the thumb with --primary, not the neutral --border', () => {
    const css = readFileSync(join(__dirname, '../../apps/desktop/src/app/globals.css'), 'utf8');
    expect(css).toContain('scrollbar-color: hsl(var(--primary) / 0.4) transparent');
    expect(css).toContain('background: hsl(var(--primary) / 0.4)');
    expect(css).toContain('background: hsl(var(--primary) / 0.65)');
    expect(css).not.toContain('background: hsl(var(--border));');
  });
});
