import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  TabStripItem,
  TabStripProps,
} from '../../packages/design-system/src/components/TabStrip';

const tabStripSrc = readFileSync(
  join(import.meta.dir, '../../packages/design-system/src/components/TabStrip.tsx'),
  'utf8',
);
const tabShoulderSrc = readFileSync(
  join(import.meta.dir, '../../packages/design-system/src/components/TabShoulder.tsx'),
  'utf8',
);
const titleBarSrc = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/TitleBarOverlay.tsx'),
  'utf8',
);
const toolbarSrc = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/Toolbar.tsx'),
  'utf8',
);

describe('TabStrip types', () => {
  it('TabStripItem has correct structure', () => {
    const item: TabStripItem = {
      id: 'test-id',
      label: 'Test Label',
    };

    expect(item.id).toBe('test-id');
    expect(item.label).toBe('Test Label');
  });

  it('TabStripItem supports optional fields', () => {
    const item: TabStripItem = {
      id: 'test-id',
      label: 'Test Label',
      title: 'Tooltip text',
      icon: null,
      pinned: true,
    };

    expect(item.title).toBe('Tooltip text');
    expect(item.pinned).toBe(true);
  });

  it('TabStripProps has correct required fields', () => {
    const props: TabStripProps = {
      items: [{ id: 'tab-1', label: 'Tab 1' }],
      activeId: 'tab-1',
      onSelect: () => {},
      onClose: () => {},
    };

    expect(props.items).toHaveLength(1);
    expect(props.activeId).toBe('tab-1');
    expect(typeof props.onSelect).toBe('function');
    expect(typeof props.onClose).toBe('function');
  });

  it('TabStripProps supports optional customization', () => {
    const props: TabStripProps = {
      items: [{ id: 'tab-1', label: 'Tab 1' }],
      activeId: 'tab-1',
      onSelect: () => {},
      onClose: () => {},
      showHints: true,
      hintContent: (index) => `Hint ${index}`,
      size: 'sm',
      variant: 'connected',
      draggable: true,
      className: 'custom-class',
    };

    expect(props.showHints).toBe(true);
    expect(props.size).toBe('sm');
    expect(props.variant).toBe('connected');
    expect(props.draggable).toBe(true);
    expect(props.className).toBe('custom-class');
    expect(props.hintContent?.(0)).toBe('Hint 0');
  });

  it('supports size variants', () => {
    const sizes: Array<TabStripProps['size']> = ['sm', 'md', undefined];
    expect(sizes).toContain('sm');
    expect(sizes).toContain('md');
  });

  it('hintContent function signature is correct', () => {
    const hintFn: NonNullable<TabStripProps['hintContent']> = (index: number) => {
      return `⌘ ${index + 1}`;
    };

    expect(hintFn(0)).toBe('⌘ 1');
    expect(hintFn(8)).toBe('⌘ 9');
  });

  it('drag-and-drop callbacks have correct signatures', () => {
    const onDragStart: TabStripProps['onDragStart'] = (id, _e) => {
      expect(typeof id).toBe('string');
    };
    const onDragOver: TabStripProps['onDragOver'] = (id, _e) => {
      expect(typeof id).toBe('string');
    };
    const onDrop: TabStripProps['onDrop'] = (id, _e) => {
      expect(typeof id).toBe('string');
    };

    expect(typeof onDragStart).toBe('function');
    expect(typeof onDragOver).toBe('function');
    expect(typeof onDrop).toBe('function');
  });

  it('supports generic string types', () => {
    type CustomId = `tab-${number}`;
    const items: TabStripItem<CustomId>[] = [
      { id: 'tab-1' as CustomId, label: 'Tab 1' },
      { id: 'tab-2' as CustomId, label: 'Tab 2' },
    ];

    expect(items[0].id).toBe('tab-1');
    expect(items[1].id).toBe('tab-2');
  });

  it('activeId can be null', () => {
    const props: TabStripProps = {
      items: [{ id: 'tab-1', label: 'Tab 1' }],
      activeId: null,
      onSelect: () => {},
      onClose: () => {},
    };

    expect(props.activeId).toBeNull();
  });

  it('supports custom onWheel handler', () => {
    let wheelCalled = false;
    const props: TabStripProps = {
      items: [{ id: 'tab-1', label: 'Tab 1' }],
      activeId: 'tab-1',
      onSelect: () => {},
      onClose: () => {},
      onWheel: () => {
        wheelCalled = true;
      },
    };

    props.onWheel?.({} as any);
    expect(wheelCalled).toBe(true);
  });

  it('supports renderExtraContent callback', () => {
    const props: TabStripProps = {
      items: [{ id: 'tab-1', label: 'Tab 1' }],
      activeId: 'tab-1',
      onSelect: () => {},
      onClose: () => {},
      renderExtraContent: (item, index) => {
        expect(item.id).toBe('tab-1');
        expect(index).toBe(0);
        return null;
      },
    };

    props.renderExtraContent?.(props.items[0], 0);
  });
});

describe('TabStrip layout contract', () => {
  it('active tab uses the theme color as background and bolder ink', () => {
    expect(tabStripSrc).toContain('bg-tab-active text-tab-active-fg');
    expect(tabStripSrc).toContain("active && 'font-semibold'");
  });

  it('lets title-bar tabs connect to the toolbar without changing the default plate', () => {
    expect(tabStripSrc).toContain("variant?: 'plate' | 'connected'");
    expect(tabStripSrc).toContain("variant = 'plate'");
    expect(tabStripSrc).toContain('rounded-t-island rounded-b-none bg-island text-foreground');
    expect(tabStripSrc).toContain('<TabShoulder side="left" />');
    expect(tabStripSrc).toContain('<TabShoulder side="right" />');
    expect(tabShoulderSrc).toContain('M10 0V10H0C5.523 10 10 5.523 10 0Z');
    expect(tabShoulderSrc).toContain('size-[var(--island-radius)] fill-island');
    expect(tabShoulderSrc).toContain("'translate(10 0) scale(-1 1)'");
    expect(tabStripSrc).toContain(
      "variant === 'connected' && '-mx-[var(--island-radius)] px-[var(--island-radius)]'",
    );
    expect(titleBarSrc).toContain('variant="connected"');
    expect(titleBarSrc).toContain('h-titlebar');
    expect(titleBarSrc).toContain('px-island pt-titlebar-top');
    expect(titleBarSrc).toContain('gap-titlebar-gap');
    expect(titleBarSrc).toContain('pr-titlebar-x');
    expect(titleBarSrc).not.toContain('bg-canvas');
    expect(toolbarSrc).toContain('rounded-b-island bg-island');
    expect(toolbarSrc).toContain('p-toolbar');
    expect(toolbarSrc).toContain('gap-toolbar-gap');
    expect(toolbarSrc).toContain('border-b-[length:var(--toolbar-border-width)]');
    const lineChrome = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/tokens/themes/line.css'),
      'utf8',
    );
    expect(lineChrome).not.toContain('--titlebar-inset-top');
    expect(lineChrome).not.toContain('--titlebar-height');
  });

  it('repo tabs sit in the gutter of the toolbar plate, not on the window canvas', () => {
    // Band and toolbar share `mx-island`, and only the band rounds its top corners.
    expect(titleBarSrc).toContain('rounded-t-island bg-island');
    expect(titleBarSrc).toContain('absolute inset-0 -z-10 rounded-t-island bg-tab-gutter');
    expect(toolbarSrc).toContain('mx-island');
    expect(toolbarSrc).not.toContain('rounded-island');
    // The traffic-light inset is gutter, so the first tab keeps both shoulders.
    expect(titleBarSrc).not.toContain('flushStart');
  });

  it('a strip flush against the island edge drops the first tab outer shoulder', () => {
    expect(tabStripSrc).toContain('flushStart = false');
    expect(tabStripSrc).toContain('const flushLeft = flushStart && index === 0;');
    expect(tabStripSrc).toContain("flushLeft && 'rounded-tl-none'");
    expect(tabStripSrc).toContain('{connected && !flushLeft && <TabShoulder side="left" />}');
    expect(tabStripSrc).toContain('{connected && <TabShoulder side="right" />}');
  });

  it('fills parent height so title-bar tabs are not content-sized', () => {
    expect(tabStripSrc).toContain('flex h-full min-w-0 items-stretch');
    expect(tabStripSrc).toContain('data-tab-id={item.id}');
    expect(tabStripSrc).toContain('no-drag');
  });

  it('offsets shortcut hints to the outer tab edge', () => {
    expect(tabStripSrc).toContain("size === 'sm' ? '-left-2' : '-left-2.5'");
    expect(tabStripSrc).toContain('hintOffset');
  });

  it('uses a circular Tabster mover without cross-panel handoff', () => {
    expect(tabStripSrc).toContain('useArrowFocusGroup');
    expect(tabStripSrc).toContain("axis: 'horizontal'");
    expect(tabStripSrc).toContain('circular: true');
    expect(tabStripSrc).not.toContain('requestIslandNavigation');
  });

  it('title bar keeps the + next to tabs; remaining space is the drag region', () => {
    expect(titleBarSrc).toContain('ref={stripRef} className="h-full min-w-0"');
    expect(titleBarSrc).not.toMatch(/ref=\{stripRef\} className="[^"]*flex-1/);
    expect(titleBarSrc).toContain('flex h-full min-w-0 flex-1 items-stretch gap-titlebar-gap');
    expect(titleBarSrc).toContain('data-tauri-drag-region');
  });

  it('paints a repo color mark and can pin a tab to icon-only', () => {
    expect(titleBarSrc).toContain('<RepoMark name={name} size={20}');
    expect(titleBarSrc).toContain('const pinned = pinnedTabs.includes(path)');
    expect(titleBarSrc).toContain('<Pin /> Pin tab');
    expect(titleBarSrc).toContain('Close other tabs');
    expect(titleBarSrc).toContain('Close tabs to the right');
    expect(titleBarSrc).toContain('Copy path');
    expect(titleBarSrc).toContain('Reveal in Finder');
    expect(tabStripSrc).toContain('data-pinned={pinned || undefined}');
    expect(tabStripSrc).toContain('{!pinned && (');
    expect(tabStripSrc).toContain('onPointerEnter');
    expect(tabStripSrc).toContain('onPointerLeave');
  });
});

describe('repository tab change chrome', () => {
  it('keeps change descriptions accessible and uses one hover hint instead of duplicate native titles', () => {
    expect(tabStripSrc).toContain('aria-description={item.description}');
    expect(tabStripSrc).toContain('label={item.title ?? item.label}');
    expect(tabStripSrc).not.toContain('title={item.title}');
    expect(titleBarSrc).toContain('repoTabChangeDescription(count)');
    expect(titleBarSrc).toContain('pinned && count != null && count > 0');
    expect(titleBarSrc).toContain('renderExtraContent=');
    expect(titleBarSrc).toContain('data-repo-changes');
  });

  it('mutes only inactive marks through family tokens and defers background monitoring', () => {
    const tokens = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/tokens/tab.css'),
      'utf8',
    );
    const theme = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/theme.css'),
      'utf8',
    );
    expect(titleBarSrc).toContain('path === activePath');
    expect(titleBarSrc).toContain('repo-tab-mark-muted group-hover:repo-tab-mark-hover');
    expect(tokens).toContain('--tab-mark-muted-filter: saturate(0.18) brightness(0.72)');
    expect(tokens).toContain('--tab-mark-muted-filter: saturate(0.22) brightness(1.1)');
    expect(theme).toContain('filter: var(--tab-mark-muted-filter)');
    expect(titleBarSrc).toContain("? 'repo-tab-mark-active'");
    expect(tokens).toContain('--tab-mark-active-filter: saturate(1.5)');
    expect(tokens).toContain('--tab-mark-active-filter: saturate(1.15)');
    expect(theme).toContain('filter: var(--tab-mark-active-filter)');
    expect(titleBarSrc).toContain("import('@/features/repository/startRepoTabStatus')");
    expect(titleBarSrc).not.toMatch(/^import .*startRepoTabStatus/m);
  });
});
