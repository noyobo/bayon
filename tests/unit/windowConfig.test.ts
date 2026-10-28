import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const TAURI_DIR = join(root, 'apps/desktop/src-tauri');

function read(rel: string) {
  return readFileSync(rel, 'utf8');
}

type WindowConfig = {
  label?: string;
  minWidth?: number;
  minHeight?: number;
  dragDropEnabled?: boolean;
  titleBarStyle?: string;
  hiddenTitle?: boolean;
  trafficLightPosition?: { x: number; y: number };
  create?: boolean;
  visible?: boolean;
};

const conf = JSON.parse(read(join(TAURI_DIR, 'tauri.conf.json'))) as {
  app: { windows: WindowConfig[] };
};
const mainWindow = conf.app.windows.find((w) => w.label === 'main');
if (!mainWindow) throw new Error('tauri.conf.json must define the main window');

const layout = read(join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'));
const panels = [...layout.matchAll(/<Panel\b[^>]*>/g)].map((m) => m[0]);
const byId = (id: string) => panels.filter((tag) => tag.includes(`id="${id}"`));

/** `px-island` is `--island-gap` (0.375rem) on both sides of the workspace. */
const ISLAND_PADDING_PX = 12;
/** `<ResizeSeparator className="w-seam" />` (`--seam-size`, 6px), one between each pair of columns. */
const SEPARATOR_PX = 6;

describe('window config and workspace columns (#133)', () => {
  // Tauri merges platform config with JSON Merge Patch (RFC 7396), which replaces
  // arrays wholesale. A platform file that declares app.windows silently drops
  // minWidth, minHeight, and dragDropEnabled from the base config.
  it('declares app.windows in exactly one config file', () => {
    const platform = readdirSync(TAURI_DIR).filter((name) => /^tauri\..+\.conf\.json$/.test(name));
    for (const name of platform) {
      const parsed = JSON.parse(read(join(TAURI_DIR, name))) as {
        app?: { windows?: unknown };
      };
      expect(parsed.app?.windows).toBeUndefined();
    }
  });

  it('carries every window key the macOS build needs', () => {
    expect(mainWindow.minWidth).toBe(960);
    expect(mainWindow.minHeight).toBe(600);
    // Native drag-drop swallows the HTML5 tab reorder in TitleBarOverlay.
    expect(mainWindow.dragDropEnabled).toBe(false);
    expect(mainWindow.titleBarStyle).toBe('Overlay');
    expect(mainWindow.hiddenTitle).toBe(true);
    // AppKit bottom-insets the buttons inside a container tao sizes to
    // (diameter + y), so on macOS 26 the button center is (y - 2). 22.5 lands
    // the 14pt circles on the tab row's 20.5px center.
    expect(mainWindow.trafficLightPosition).toEqual({ x: 16, y: 22.5 });
    // window_boot builds and reveals the window itself.
    expect(mainWindow.create).toBe(false);
    expect(mainWindow.visible).toBe(false);
  });

  it('leaves the dock room at the narrowest window', () => {
    const min = Number(layout.match(/COLUMN_MIN_PX = (\d+)/)?.[1]);
    expect(min).toBe(300);
    // History lays out left | inspector | dock. Two columns keep a pixel floor.
    const floors = min * 2 + SEPARATOR_PX * 2 + ISLAND_PADDING_PX;
    expect(mainWindow.minWidth).toBeGreaterThan(floors);
  });

  it('pins every column but the dock to its pixel width', () => {
    const columns = [...byId('left'), ...byId('inspector')];
    // Changes/History left sidebar, and History inspector.
    expect(columns).toHaveLength(2);
    for (const tag of columns) {
      expect(tag).toContain('groupResizeBehavior="preserve-pixel-size"');
      expect(tag).toContain('minSize={COLUMN_MIN_PX}');
      // A percentage cap re-compresses a pinned width at narrow windows.
      expect(tag).not.toMatch(/maxSize="\d+%"/);
    }
  });

  it('lets the dock absorb the window with no floor of its own', () => {
    const docks = byId('diff');
    expect(docks).toHaveLength(1);
    for (const tag of docks) {
      // preserve-relative-size is the default; every Group needs one panel with it.
      expect(tag).not.toContain('groupResizeBehavior');
      expect(tag).not.toContain('minSize');
    }
    const [right] = byId('right');
    expect(right).not.toContain('groupResizeBehavior');
    // Under History this shell wraps the Inspector column, so it carries that floor.
    expect(right).toContain('PREVIEW_RIGHT_HISTORY_MIN_PX');
  });
});
